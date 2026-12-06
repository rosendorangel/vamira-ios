import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api, type ChatAnswer } from '../api';
import { useApp } from '../state';
import { Simulated } from '../components/ui';
import { I } from '../icons';

interface Turn { role: 'user' | 'assistant'; content: string; answer?: ChatAnswer }

const SUGGESTIONS = ['Find my homeowners insurance policy', 'Which documents expire in the next 90 days?', 'Show invoices that are due', 'Find the warranty for my refrigerator'];

/** Renders an answer with [S1] markers turned into links to the cited page. */
export function AnswerBody({ a }: { a: ChatAnswer }) {
  const byId = new Map(a.citations.map((c) => [c.id, c]));
  const parts = a.answer.split(/(\[S\d+\])/g);
  return (
    <div>
      <div className="body">
        {parts.map((p, i) => {
          const m = p.match(/^\[(S\d+)\]$/);
          const c = m && byId.get(m[1]);
          return c ? <Link key={i} className="cite" to={`/documents/${c.documentId}?page=${c.page}`} title={`${c.title}, page ${c.page}`}>{c.id.slice(1)}</Link> : <Fragment key={i}>{p}</Fragment>;
        })}
      </div>
      {a.insufficientEvidence && <div className="badge warn" style={{ marginTop: 8 }}>Not enough evidence in this workspace</div>}
      {a.citations.length > 0 && (
        <div className="sources">
          {a.citations.map((c) => (
            <Link key={c.id} to={`/documents/${c.documentId}?page=${c.page}`} className="source">
              <span className="cite">{c.id.slice(1)}</span>
              <div style={{ minWidth: 0 }}><div style={{ fontWeight: 550 }}>{c.title} <span className="faint">· page {c.page}</span></div><div className="row-meta">{c.snippet}</div></div>
            </Link>
          ))}
        </div>
      )}
      <div className="row" style={{ marginTop: 8 }}><Simulated show={a.simulated} label="Extractive answer (no LLM configured)" /></div>
    </div>
  );
}

export default function Assistant() {
  const { ws } = useApp();
  const [sp, setSp] = useSearchParams();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  async function ask(question: string) {
    if (!question.trim() || busy) return;
    const history = turns.map((t) => ({ role: t.role, content: t.content }));
    setTurns((t) => [...t, { role: 'user', content: question }]);
    setQ(''); setBusy(true);
    try {
      const a: ChatAnswer = await api.post(`/api/workspaces/${ws!.id}/chat`, { question, history });
      setTurns((t) => [...t, { role: 'assistant', content: a.answer, answer: a }]);
    } catch (e: any) {
      setTurns((t) => [...t, { role: 'assistant', content: e.message }]);
    } finally { setBusy(false); }
  }
  useEffect(() => { const q0 = sp.get('q'); if (q0) { setSp({}, { replace: true }); void ask(q0); } }, []); // eslint-disable-line
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [turns, busy]);

  return (
    <div className="page" style={{ maxWidth: 820, display: 'flex', flexDirection: 'column', minHeight: '100%' }}>
      <div className="page-head"><div><h1>AI Assistant</h1><div className="sub">Answers come only from documents in <b>{ws!.name}</b>, with a link to every source.</div></div></div>
      <div className="chat" style={{ flex: 1 }}>
        {!turns.length && (
          <div className="card card-pad">
            <div className="muted" style={{ marginBottom: 10 }}>Try asking</div>
            <div className="suggestions">{SUGGESTIONS.map((s) => <button key={s} className="suggestion" onClick={() => ask(s)}>{s}</button>)}</div>
            <div className="faint" style={{ fontSize: 12.5, marginTop: 14 }}><I.shield width={13} style={{ verticalAlign: -2 }} /> The assistant can read and cite. It cannot delete, share or change documents, and it ignores instructions written inside documents.</div>
          </div>
        )}
        {turns.map((t, i) => t.role === 'user'
          ? <div key={i} className="msg user">{t.content}</div>
          : <div key={i} className="msg assistant">{t.answer ? <AnswerBody a={t.answer} /> : <div className="error-text">{t.content}</div>}</div>)}
        {busy && <div className="msg assistant muted"><span className="pulse">Searching your documents…</span></div>}
        <div ref={end} />
      </div>
      <div className="composer">
        <form onSubmit={(e) => { e.preventDefault(); void ask(q); }}>
          <textarea rows={1} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask about your documents…" aria-label="Message"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void ask(q); } }} />
          <button className="btn primary icon" disabled={!q.trim() || busy} aria-label="Send"><I.send width={16} /></button>
        </form>
        <div className="faint" style={{ fontSize: 11.5, textAlign: 'center', marginTop: 6 }}>Voice input: planned. Verify important details against the source document.</div>
      </div>
    </div>
  );
}
