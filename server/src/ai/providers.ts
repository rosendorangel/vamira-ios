import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import type { Config, AiProviderName } from '../config.js';
import { ClassificationSchema, AnswerSchema, classificationJsonSchema, answerJsonSchema, type Classification, type Answer } from './schema.js';
import { CLASSIFY_SYSTEM, ANSWER_SYSTEM, classifyUser, answerUser } from './prompts.js';
import { offlineClassify, offlineAnswer } from './offline.js';

export interface Usage { inputTokens: number; outputTokens: number; latencyMs: number; /** Model that actually answered, when a fallback was used. */ model?: string }
export interface ClassifyInput { text: string; categories: { slug: string; name: string }[]; hints: string[]; preferredCategory?: string }
export interface AnswerInput { question: string; sources: { id: string; title: string; page: number; text: string }[]; history: { role: string; content: string }[] }

export interface AiProvider {
  name: AiProviderName;
  model: string;
  external: boolean; // true when document text leaves this server
  classify(input: ClassifyInput): Promise<{ result: Classification; usage: Usage }>;
  answer(input: AnswerInput): Promise<{ result: Answer; usage: Usage }>;
}

export class AiRefusalError extends Error {}

/** USD per 1M tokens [input, output]. Used only for cost tracking; update as vendor prices change. */
const PRICES: Record<string, [number, number]> = {
  // gemini-3.8-flash: intro price through 2026-12-31; Google lists $1.50 / $7.50 from 2027-01-01.
  'gemini-3.8-flash': [0.75, 3.75], 'gemini-3.6-flash': [0.75, 3.75], 'gemini-3.5-flash-lite': [0.3, 2.5],
  'gemini-3.1-flash-lite': [0.25, 1.5], 'gemini-2.5-flash': [0.3, 2.5], 'gemini-2.5-flash-lite': [0.1, 0.4],
  'claude-opus-5-5': [4, 20], 'claude-sonnet-5-5': [2, 10], 'claude-haiku-5-5': [0.1, 0.5],
};
export function estimateCost(model: string, u: Usage) {
  const p = PRICES[model];
  return p ? (u.inputTokens * p[0] + u.outputTokens * p[1]) / 1e6 : 0;
}

const parseJson = <T>(schema: { parse(v: unknown): T }, raw: string): T => {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '');
  return schema.parse(JSON.parse(cleaned));
};

export const offlineProvider: AiProvider = {
  name: 'offline', model: 'vamira-rules-v1', external: false,
  async classify(i) { return { result: offlineClassify(i.text, i.categories, i.preferredCategory), usage: { inputTokens: 0, outputTokens: 0, latencyMs: 0 } }; },
  async answer(i) { return { result: offlineAnswer(i.question, i.sources), usage: { inputTokens: 0, outputTokens: 0, latencyMs: 0 } }; },
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** HTTP statuses worth retrying: rate limits and "model overloaded" spikes. */
const RETRYABLE = new Set([429, 500, 502, 503, 504]);

function geminiProvider(cfg: Config, fetchImpl: typeof fetch = fetch, retryDelaysMs = [2000, 6000]): AiProvider {
  const primary = cfg.geminiModel;
  const models = [...new Set([primary, cfg.geminiFallbackModel].filter(Boolean))];
  async function post(model: string, body: unknown) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    const headers = { 'content-type': 'application/json', 'x-goog-api-key': cfg.geminiApiKey! };
    return fetchImpl(url, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(90_000) });
  }
  async function attempt(model: string, system: string, user: string, schema: Record<string, unknown>) {
    const base = { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }] };
    // Low thinking keeps classification fast and cheap; thinking tokens bill at the output rate.
    const thinking = cfg.geminiThinkingLevel && cfg.geminiThinkingLevel !== 'default' ? { thinkingConfig: { thinkingLevel: cfg.geminiThinkingLevel } } : {};
    // Current structured-output shape first; fall back to the legacy responseMimeType/responseJsonSchema shape.
    let res = await post(model, { ...base, generationConfig: { ...thinking, responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema } } } });
    if (res.status === 400) res = await post(model, { ...base, generationConfig: { ...thinking, responseMimeType: 'application/json', responseJsonSchema: schema } });
    if (res.status === 400 && thinking.thinkingConfig) res = await post(model, { ...base, generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema } });
    return res;
  }
  async function call(system: string, user: string, schema: Record<string, unknown>) {
    const t0 = Date.now();
    let lastErr = '';
    for (const model of models) {
      for (let i = 0; i <= retryDelaysMs.length; i++) {
        let res: Response;
        try { res = await attempt(model, system, user, schema); }
        catch (e) { lastErr = `${model}: ${(e as Error).message}`; if (i < retryDelaysMs.length) { await sleep(retryDelaysMs[i]); continue; } break; }
        if (res.ok) {
          const j: any = await res.json();
          const cand = j.candidates?.[0];
          if (!cand || cand.finishReason === 'SAFETY' || j.promptFeedback?.blockReason) throw new AiRefusalError('Gemini declined to process this document');
          const text = (cand.content?.parts ?? []).filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join('');
          const um = j.usageMetadata ?? {};
          return { text, model, usage: { inputTokens: um.promptTokenCount ?? 0, outputTokens: (um.candidatesTokenCount ?? 0) + (um.thoughtsTokenCount ?? 0), latencyMs: Date.now() - t0 } };
        }
        lastErr = `${model}: ${res.status} ${(await res.text()).slice(0, 300)}`;
        if (!RETRYABLE.has(res.status)) throw new Error(`Gemini request failed: ${lastErr}`);
        if (i < retryDelaysMs.length) await sleep(retryDelaysMs[i]);
      }
      if (model !== models[models.length - 1]) console.warn(`[vamira] ${model} unavailable, trying ${models[models.indexOf(model) + 1]}`);
    }
    throw new Error(`Gemini request failed: ${lastErr}`);
  }
  return {
    name: 'gemini', model: primary, external: true,
    async classify(i) { const r = await call(CLASSIFY_SYSTEM, classifyUser(i.text, i.categories, i.hints), classificationJsonSchema); return { result: parseJson(ClassificationSchema, r.text), usage: { ...r.usage, model: r.model } }; },
    async answer(i) { const r = await call(ANSWER_SYSTEM, answerUser(i.question, i.sources, i.history), answerJsonSchema); return { result: parseJson(AnswerSchema, r.text), usage: { ...r.usage, model: r.model } }; },
  };
}
export { geminiProvider as _geminiProviderForTests };

function anthropicProvider(cfg: Config): AiProvider {
  const client = new Anthropic({ apiKey: cfg.anthropicApiKey });
  const model = cfg.anthropicModel;
  async function call<T>(system: string, user: string, schema: any): Promise<{ result: T; usage: Usage }> {
    const t0 = Date.now();
    const msg = await client.messages.parse({
      model, max_tokens: 16000, system,
      messages: [{ role: 'user', content: user }],
      output_config: { effort: 'low', format: zodOutputFormat(schema) },
    } as any);
    if (msg.stop_reason === 'refusal') throw new AiRefusalError('Claude declined to process this document');
    if (!msg.parsed_output) throw new Error('Claude returned output that did not match the schema');
    return { result: msg.parsed_output as T, usage: { inputTokens: msg.usage.input_tokens, outputTokens: msg.usage.output_tokens, latencyMs: Date.now() - t0 } };
  }
  return {
    name: 'anthropic', model, external: true,
    classify: (i) => call<Classification>(CLASSIFY_SYSTEM, classifyUser(i.text, i.categories, i.hints), ClassificationSchema),
    answer: (i) => call<Answer>(ANSWER_SYSTEM, answerUser(i.question, i.sources, i.history), AnswerSchema),
  };
}

/** OpenAI Chat Completions or any OpenAI-compatible endpoint (e.g. a local Ollama / vLLM server). */
function openaiProvider(cfg: Config, name: 'openai' | 'openai-compatible'): AiProvider {
  const model = cfg.openaiModel;
  const external = name === 'openai' || !/localhost|127\.0\.0\.1|host\.docker\.internal/.test(cfg.openaiBaseUrl);
  async function call(system: string, user: string, schema: Record<string, unknown>, schemaName: string) {
    const t0 = Date.now();
    const res = await fetch(`${cfg.openaiBaseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(cfg.openaiApiKey ? { authorization: `Bearer ${cfg.openaiApiKey}` } : {}) },
      body: JSON.stringify({ model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], response_format: { type: 'json_schema', json_schema: { name: schemaName, schema } } }),
    });
    if (!res.ok) throw new Error(`${name} request failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
    const j: any = await res.json();
    if (j.choices?.[0]?.message?.refusal) throw new AiRefusalError('Model declined to process this document');
    return { text: j.choices[0].message.content as string, usage: { inputTokens: j.usage?.prompt_tokens ?? 0, outputTokens: j.usage?.completion_tokens ?? 0, latencyMs: Date.now() - t0 } };
  }
  return {
    name, model, external,
    async classify(i) { const r = await call(CLASSIFY_SYSTEM, classifyUser(i.text, i.categories, i.hints), classificationJsonSchema, 'classification'); return { result: parseJson(ClassificationSchema, r.text), usage: r.usage }; },
    async answer(i) { const r = await call(ANSWER_SYSTEM, answerUser(i.question, i.sources, i.history), answerJsonSchema, 'answer'); return { result: parseJson(AnswerSchema, r.text), usage: r.usage }; },
  };
}

export function makeProvider(cfg: Config): AiProvider {
  switch (cfg.aiProvider) {
    case 'gemini': if (cfg.geminiApiKey) return geminiProvider(cfg); break;
    case 'anthropic': if (cfg.anthropicApiKey) return anthropicProvider(cfg); break;
    case 'openai': if (cfg.openaiApiKey && cfg.openaiModel) return openaiProvider(cfg, 'openai'); break;
    case 'openai-compatible': if (cfg.openaiModel) return openaiProvider(cfg, 'openai-compatible'); break;
  }
  if (cfg.aiProvider !== 'offline') console.warn(`[vamira] AI_PROVIDER=${cfg.aiProvider} is missing its key or model; using the offline rule-based engine.`);
  return offlineProvider;
}
