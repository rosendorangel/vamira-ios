import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api, type ChatAnswer, type SourceState } from '../api';
import { useApp, useResource, type Turn } from '../state';
import { PageHead, Simulated } from '../components/ui';
import { Empty } from '../components/states';
import { I } from '../icons';

const SUGGESTIONS = {
  personal: ['Find my homeowners insurance policy', 'Which documents expire in the next 90 days?', 'Find the warranty for my refrigerator'],
  business: ['Which invoices are due, and when?', 'Which contracts expire in the next 90 days?', 'What are the payment terms in my agreements?'],
};

/** Renders an answer with [S1] markers turned into links to the cited page. */
export function AnswerBody({ a, k = '', from = 'assistant' }: { a: ChatAnswer; k?: string; from?: SourceState['from'] }) {
  const { chat } = useApp();
  const byId = new Map(a.citations.map((c) => [c.id, c]));
  /** Which link was opened, so focus can return to it. */
  const link = (c: ChatAnswer['citations'][number], at: string) => ({ to: `/documents/${c.documentId}?page=${c.page}`, state: { quote: c.quote, from } satisfies SourceState, 'data-src': `${k}:${at}`, onClick: () => { chat.lastSource.current = `${k}:${at}`; } });
  const parts = a.answer.split(/(\[S\d+\])/g);
  return (
    <div>
      <div className="body">
        {parts.map((p, i) => {
          const m = p.match(/^\[(S\d+)\]$/);
          const c = m && byId.get(m[1]);
          return c ? <Link key={i} className="cite" {...link(c, `m${i}`)} title={`${c.title}, page ${c.page}`} aria-label={`${c.id.slice(1)}, source: ${c.title}, page ${c.page}`}>{c.id.slice(1)}</Link> : <Fragment key={i}>{p}</Fragment>;
        })}
      </div>
      {a.insufficientEvidence && <div className="badge warn answer-foot">Not enough evidence in this workspace</div>}
      {a.citations.length > 0 && (
        <div className="sources">
          {a.citations.map((c) => (
            <Link key={c.id} {...link(c, c.id)} className="source">
              <span className="cite">{c.id.slice(1)}</span>
              <div className="row-main"><div className="source-title">{c.title} <span className="faint">· page {c.page}</span></div>{c.quote ? <q className="source-quote">{c.quote}</q> : <div className="row-meta">{c.snippet}</div>}</div>
            </Link>
          ))}
        </div>
      )}
      <div className="answer-foot"><Simulated show={a.simulated} label="Simulated AI: quotes from your documents only" /></div>
    </div>
  );
}

export default function Assistant() {
  const { ws, chat } = useApp();
  const { turns, setTurns, busy, setBusy } = chat;
  const [sp, setSp] = useSearchParams();
  const [q, setQ] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const { data: s } = useResource(`/api/workspaces/${ws!.id}/summary`);
  const noDocs = !!s && Object.keys(s.counts).length === 0;

  async function ask(question: string) {
    if (!question.trim() || busy) return;
    const mine = chat.epoch.current;
    const current = () => chat.epoch.current === mine; // false once the workspace changed or the session ended
    // A failed attempt is not part of the conversation: drop it when asking again.
    const kept = turns.filter((t, i) => !t.failed && !turns[i + 1]?.failed);
    const history = kept.slice(-20).map((t) => ({ role: t.role, content: t.content.slice(0, 4000) }));
    setTurns([...kept, { role: 'user', content: question }]);
    setQ(''); setBusy(true);
    try {
      const a: ChatAnswer = await api.post(`/api/workspaces/${ws!.id}/chat`, { question, history });
      if (current()) setTurns((t) => [...t, { role: 'assistant', content: a.answer, answer: a }]);
    } catch (e: any) {
      if (current()) setTurns((t) => [...t, { role: 'assistant', content: e.message, failed: true }]);
    } finally { if (current()) setBusy(false); }
  }
  useEffect(() => { const q0 = sp.get('q'); if (q0) { setSp({}, { replace: true }); void ask(q0); } }, []); // eslint-disable-line
  // Coming back from a source: stay at the answer and put focus on the link that was opened.
  const seen = useRef(turns);
  useEffect(() => {
    const key = chat.lastSource.current;
    if (!key || !turns.length) return;
    chat.lastSource.current = null;
    const t = requestAnimationFrame(() => { const el = document.querySelector<HTMLElement>(`[data-src="${key}"]`); el?.focus({ preventScroll: true }); el?.scrollIntoView({ block: 'center' }); });
    return () => cancelAnimationFrame(t);
  }, []); // eslint-disable-line
  useEffect(() => { if (seen.current === turns && !busy) return; seen.current = turns; end.current?.scrollIntoView({ block: 'nearest' }); }, [turns, busy]);

  return (
    <div className={`page narrow chat-page ${turns.length ? 'talking' : ''}`}>
      <PageHead title="AI Assistant" sub={<>Answers come only from documents in <b>{ws!.name}</b>, with a link to every source.</>}>
        {turns.length > 0 && <button className="btn" onClick={() => { chat.epoch.current++; setBusy(false); setTurns([]); box.current?.focus(); }}>New conversation</button>}
      </PageHead>
      <div className="chat" role="log" aria-label="Conversation" aria-busy={busy}>
        {!turns.length && (noDocs ? <div className="card"><Empty icon="docs" title="Nothing to answer from yet" action={<Link className="btn primary" to="/scan">Add a document</Link>}>The assistant only answers from documents in {ws!.name}, and there are none so far.</Empty></div> :
          <div className="card card-pad">
            <h2 className="section-title">Try asking</h2>
            <div className="suggestions">{SUGGESTIONS[ws!.kind].map((s) => <button key={s} className="suggestion" onClick={() => ask(s)}>{s}</button>)}</div>
            <div className="hint"><I.shield width={13} style={{ verticalAlign: -2 }} aria-hidden="true" /> The assistant can read and cite. It cannot delete, share or change documents, and it ignores instructions written inside documents.</div>
          </div>
        )}
        {turns.map((t, i) => t.role === 'user'
          ? <div key={i} className="msg user">{t.content}</div>
          : <div key={i} className="msg assistant">{t.answer ? <AnswerBody a={t.answer} k={String(i)} /> : <div className="notice danger"><I.alert width={16} aria-hidden="true" /><span>No answer. {t.content}</span><button className="btn sm" onClick={() => ask(turns[i - 1].content)}>Try again</button></div>}</div>)}
        {busy && <div className="msg assistant muted"><span className="pulse">Searching your documents…</span></div>}
        <div ref={end} className="chat-end" />
      </div>
      <div className="composer">
        <form onSubmit={(e) => { e.preventDefault(); void ask(q); }}>
          <textarea ref={box} rows={1} enterKeyHint="send" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask about your documents…" aria-label="Ask about your documents"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void ask(q); } }} />
          <button className="btn primary icon" disabled={!q.trim() || busy} aria-label="Send"><I.send width={16} aria-hidden="true" /></button>
        </form>
        <div className="hint">Check important details against the source document.</div>
      </div>
    </div>
  );
}
