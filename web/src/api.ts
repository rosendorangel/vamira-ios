export class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { 'x-vamira-csrf': '1' };
  let payload: BodyInit | undefined;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) { headers['content-type'] = 'application/json'; payload = JSON.stringify(body); }
  const res = await fetch(url, { method, headers, body: payload, credentials: 'same-origin' });
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : null;
  // The session ended while the app was open: let the app return to sign-in instead of failing screen by screen.
  if (res.status === 401 && !url.startsWith('/api/auth/')) window.dispatchEvent(new Event('vamira:signed-out'));
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `Request failed (${res.status})`);
  return data as T;
}

export const api = {
  get: <T = any>(u: string) => request<T>('GET', u),
  post: <T = any>(u: string, b?: unknown) => request<T>('POST', u, b ?? {}),
  patch: <T = any>(u: string, b: unknown) => request<T>('PATCH', u, b),
  del: <T = any>(u: string, b?: unknown) => request<T>('DELETE', u, b),
};

export interface Workspace { id: string; name: string; kind: 'personal' | 'business'; naming_template: string; allow_external_ai: boolean; role: string }
export interface Doc {
  id: string; status: 'processing' | 'needs_review' | 'filed' | 'failed'; title: string | null; filename: string | null; originalFilename: string;
  mimeType: string; sizeBytes: number; pageCount: number; categoryId: string | null; category: string | null; categorySlug: string | null;
  docType: string | null; issuer: string | null; docDate: string | null; summary: string | null; confidence: number | null;
  reviewReasons: string[]; flags: { injection_suspected?: boolean; sensitive?: { ssn: number; card: number; bankAccount: number }; redacted_for_ai?: boolean };
  aiProvider: string | null; aiModel: string | null; lastError: string | null; createdAt: string; updatedAt: string; deletedAt: string | null; tags?: string[];
}
export interface Citation { id: string; documentId: string; title: string; page: number; snippet: string; /** The exact line on that page, copied from the document. */ quote?: string | null }
/** Carried with a citation link, so the document can point at the words and offer the way back. Never put in the address bar. */
export interface SourceState { quote?: string | null; from?: 'assistant' | 'document'; /** Vamira has no exact words for this value, so the original is shown without a highlight. */ check?: boolean }
export interface ChatAnswer { answer: string; citations: Citation[]; insufficientEvidence: boolean; provider: string; simulated: boolean }
