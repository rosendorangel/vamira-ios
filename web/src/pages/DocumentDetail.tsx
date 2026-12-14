import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { api, type ChatAnswer } from '../api';
import { useApp, usePoll } from '../state';
import { StatusBadge, Confidence, fmtDate, relTime, Simulated } from '../components/ui';
import { AnswerBody } from './Assistant';
import { I } from '../icons';

export default function DocumentDetail() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const page = Number(sp.get('page') ?? 0);
  const { ws, toast } = useApp();
  const nav = useNavigate();
  const [d, setD] = useState<any>(null);
  const [cats, setCats] = useState<any[]>([]);
  const [err, setErr] = useState('');
  const base = `/api/workspaces/${ws!.id}/documents/${id}`;
  const load = useCallback(() => { api.get(base).then(setD).catch((e) => setErr(e.message)); }, [base]);
  useEffect(load, [load]);
  useEffect(() => { void api.get(`/api/workspaces/${ws!.id}/categories`).then((r) => setCats(r.categories)); }, [ws]);
  usePoll(load, d?.document.status === 'processing', 1500);

  if (err) return <div className="page"><div className="card card-pad">{err}. <Link to="/documents" style={{ color: 'var(--accent)' }}>Back to documents</Link></div></div>;
  if (!d) return <div className="page" />;
  const doc = d.document;

  async function act(fn: () => Promise<unknown>, msg: string) { try { await fn(); toast(msg); load(); } catch (e: any) { toast(e.message); } }

  return (
    <div className="page" style={{ maxWidth: 1320 }}>
      <div className="row" style={{ marginBottom: 12 }}>
        <Link to="/documents" className="btn ghost sm"><I.left width={14} />Documents</Link>
      </div>
      <div className="detail">
        <Viewer d={d} base={base} page={page} />
        <div className="stack">
          <div>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <StatusBadge status={doc.status} />{doc.category && <span className="badge">{doc.category}</span>}
              {doc.status !== 'processing' && <Confidence value={doc.confidence} />}
              <Simulated show={doc.aiProvider === 'offline'} label="Classified by rule-based engine" />
            </div>
            <h1 style={{ fontSize: 22, letterSpacing: '-0.02em', margin: '10px 0 4px' }}>{doc.status === 'processing' ? doc.originalFilename : doc.title}</h1>
            {doc.filename && <div className="mono muted" style={{ wordBreak: 'break-all' }}>{doc.filename}</div>}
          </div>

          {doc.status === 'processing' && <div className="card card-pad"><span className="badge info"><span className="dot pulse" />Processing</span> <span className="muted">Enhancing pages, reading text, classifying and filing. This usually takes a few seconds.</span>{doc.lastError && <div className="error-text" style={{ marginTop: 6 }}>Retrying after an error: {doc.lastError}</div>}</div>}
          {doc.status === 'failed' && (
            <div className="danger-banner"><b>Processing failed.</b> <span className="muted">{doc.lastError}</span>
              <div style={{ marginTop: 8 }}><button className="btn sm" onClick={() => act(() => api.post(`${base}/reprocess`), 'Processing restarted')}><I.refresh width={14} />Try again</button></div></div>
          )}
          {doc.status === 'needs_review' && (
            <div className="review-banner">
              <b>Check this before it's filed</b>
              <ul>{doc.reviewReasons.map((r: string, i: number) => <li key={i}>{r}</li>)}</ul>
              <div className="row"><button className="btn primary sm" onClick={() => act(() => api.post(`${base}/approve`), 'Filed')}>Looks right, file it</button><span className="faint" style={{ fontSize: 12.5 }}>or correct the details below</span></div>
            </div>
          )}
          {doc.flags?.injection_suspected && <div className="danger-banner"><I.shield width={15} style={{ verticalAlign: -3 }} /> <b>Embedded instructions detected.</b> <span className="muted">Text in this document tries to instruct an AI. Vamira treats it as plain content and never acts on it.</span></div>}

          {doc.summary && <section className="card card-pad"><h2 className="section-title">Summary <span className="prov inferred" style={{ marginLeft: 'auto' }}>AI-written</span></h2><div>{doc.summary}</div>{(d.pages.some((p: any) => p.blurry) || d.deadlines.some((x: any) => x.status === 'unconfirmed')) && <div className="field-warn" style={{ marginTop: 8 }}><I.alert width={13} aria-hidden="true" /> This summary may repeat a misread number or an unconfirmed date. Trust the checks above and the original.</div>}</section>}

          {doc.status !== 'processing' && <DetailsForm d={d} cats={cats} base={base} onSaved={load} />}

          {d.fields.length > 0 && (
            <section className="card card-pad">
              <h2 className="section-title">Extracted information</h2>
              <div className="kv">
                {d.fields.map((f: any) => (
                  <FieldRow key={f.id} f={f} blurry={(f.value_type === 'amount' || f.value_type === 'date') && f.source !== 'user' && d.pages.some((p: any) => p.blurry && (p.page_no === f.page_no || (!f.page_no && d.pages.length === 1)))} onPage={(p) => nav(`?page=${p}`, { replace: true })} />
                ))}
              </div>
              <div className="faint" style={{ fontSize: 12, marginTop: 10 }}><span className="prov extracted">Extracted</span> read from the document · <span className="prov inferred">Inferred</span> AI interpretation, verify it · <span className="prov user">Edited</span> by you</div>
            </section>
          )}

          <DatesCard d={d} wsId={ws!.id} docId={doc.id} onPage={(p) => nav(`?page=${p}`, { replace: true })} onSaved={load} />

          <DocChat wsId={ws!.id} docId={doc.id} disabled={doc.status === 'processing'} />

          {(d.related.length > 0 || d.possibleDuplicates.length > 0) && (
            <section className="card card-pad">
              {d.possibleDuplicates.length > 0 && <><h2 className="section-title" style={{ color: 'var(--warn)' }}>Possible duplicates</h2>{d.possibleDuplicates.map((r: any) => <div key={r.id}><Link to={`/documents/${r.id}`} style={{ color: 'var(--accent)' }}>{r.title}</Link></div>)}<div style={{ height: 12 }} /></>}
              {d.related.length > 0 && <><h2 className="section-title">Related documents from {doc.issuer}</h2>{d.related.map((r: any) => <div key={r.id} className="row" style={{ justifyContent: 'space-between', padding: '3px 0' }}><Link to={`/documents/${r.id}`} style={{ color: 'var(--accent)' }}>{r.title}</Link><span className="faint">{fmtDate(r.doc_date)}</span></div>)}</>}
            </section>
          )}

          <section className="card card-pad">
            <h2 className="section-title">Classification history</h2>
            {d.history.map((h: any, i: number) => (
              <div key={i} style={{ padding: '5px 0', fontSize: 13 }}>
                <b>{h.actor === 'ai' ? `AI (${h.changes.provider === 'offline' ? 'rule-based' : h.changes.model})` : 'You'}</b> <span className="faint">· {relTime(h.created_at)}</span>
                <div className="muted">{h.actor === 'ai' ? `${h.changes.document_type} → ${h.changes.category} at ${Math.round(h.changes.confidence * 100)}%` : Object.keys(h.changes).join(', ') + ' changed'}</div>
              </div>
            ))}
            <div className="faint" style={{ fontSize: 12, marginTop: 6 }}>Added {relTime(doc.createdAt)} · {doc.pageCount} page{doc.pageCount > 1 ? 's' : ''} · {(doc.sizeBytes / 1024).toFixed(0)} KB original · Version history: Phase 2</div>
          </section>

          <div className="row" style={{ flexWrap: 'wrap' }}>
            <button className="btn" onClick={() => act(() => api.post(`${base}/reprocess`), 'Reprocessing')}><I.refresh width={15} />Reprocess</button>
            {doc.deletedAt
              ? <button className="btn" onClick={() => act(() => api.post(`${base}/restore`), 'Restored')}>Restore from Trash</button>
              : <button className="btn danger" onClick={() => { if (confirm('Move this document to Trash? You can restore it later.')) void act(async () => { await api.del(base); nav('/documents'); }, 'Moved to Trash'); }}><I.trash width={15} />Move to Trash</button>}
            {doc.deletedAt && <button className="btn danger" onClick={() => { if (prompt('This permanently deletes the original and all extracted data. Type DELETE to confirm.') === 'DELETE') void act(async () => { await api.del(`${base}?permanent=1`, { confirm: 'DELETE' }); nav('/documents?trash=1'); }, 'Permanently deleted'); }}>Delete permanently</button>}
          </div>
        </div>
      </div>
    </div>
  );
}

function FieldRow({ f, blurry, onPage }: { f: any; blurry: boolean; onPage: (p: number) => void }) {
  return <>
    <div className="k">{f.key.replace(/_/g, ' ')}</div>
    <div title={f.evidence ?? ''}>{f.value}{f.page_no ? <button className="cite" style={{ border: 0, marginLeft: 6 }} onClick={() => onPage(f.page_no)} title="Show page">p.{f.page_no}</button> : null}
      {blurry && <div className="field-warn"><I.alert width={13} aria-hidden="true" /> Blurry photo, check the image</div>}</div>
    <span className={`prov ${f.source}`}>{f.source === 'user' ? 'edited' : f.source}</span>
  </>;
}

function Viewer({ d, base, page }: { d: any; base: string; page: number }) {
  const files = d.files as any[];
  const originals = files.filter((f) => f.kind === 'original' || f.kind === 'original_page');
  const derivative = files.find((f) => f.kind === 'derivative_pdf');
  const isImg = originals.every((f) => f.mime_type.startsWith('image/'));
  const isPdf = originals.length === 1 && originals[0].mime_type === 'application/pdf';
  const [tab, setTab] = useState<'original' | 'pdf' | 'text'>(isImg || isPdf ? 'original' : 'text');
  const refs = useRef<Record<number, HTMLElement | null>>({});
  useEffect(() => { if (page && tab !== 'pdf') refs.current[page]?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [page, tab, d]);
  const url = (f: any, dl = false) => `${base}/files/${f.id}${dl ? '?download=1' : ''}`;
  return (
    <div className="card viewer">
      <div className="viewer-bar">
        <div className="segmented">
          {(isImg || isPdf) && <button className={tab === 'original' ? 'on' : ''} onClick={() => setTab('original')}>Original</button>}
          {derivative && <button className={tab === 'pdf' ? 'on' : ''} onClick={() => setTab('pdf')}>Optimized PDF</button>}
          <button className={tab === 'text' ? 'on' : ''} onClick={() => setTab('text')}>Text</button>
        </div>
        <span style={{ marginLeft: 'auto' }} />
        {originals.length === 1 && <a className="btn sm" href={url(originals[0], true)}><I.download width={14} />Original</a>}
        {derivative && <a className="btn sm" href={url(derivative, true)}><I.download width={14} />PDF</a>}
      </div>
      <div className="viewer-body">
        {tab === 'original' && isImg && originals.map((f) => <img key={f.id} ref={(el) => { refs.current[f.page_no ?? 1] = el; }} className={`page-img ${page === (f.page_no ?? 1) ? 'hl' : ''}`} src={url(f)} alt={`Original page ${f.page_no ?? 1}`} />)}
        {tab === 'original' && isPdf && <iframe title="Original document" src={`${url(originals[0])}#page=${page || 1}`} />}
        {tab === 'pdf' && derivative && <iframe title="Optimized PDF" src={`${url(derivative)}#page=${page || 1}`} />}
        {tab === 'text' && (d.pages.length ? d.pages.map((p: any) => (
          <div key={p.page_no} ref={(el) => { refs.current[p.page_no] = el; }} className={`text-page ${page === p.page_no ? 'hl' : ''}`}>
            <div className="faint" style={{ fontFamily: 'var(--font-sans)', marginBottom: 8 }}>Page {p.page_no} · {p.ocr_engine}{p.ocr_confidence != null ? ` · OCR ${Math.round(p.ocr_confidence * 100)}%` : ''}{p.blurry ? ' · blurry photo, numbers may be misread' : ''}</div>{p.text || '(no text found)'}
          </div>)) : <div className="empty">Text appears here once processing finishes.</div>)}
      </div>
    </div>
  );
}

function DetailsForm({ d, cats, base, onSaved }: { d: any; cats: any[]; base: string; onSaved: () => void }) {
  const doc = d.document;
  const { toast } = useApp();
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState({ title: doc.title ?? '', categoryId: doc.categoryId ?? '', docType: doc.docType ?? '', issuer: doc.issuer ?? '', docDate: doc.docDate ?? '', filename: doc.filename ?? '', tags: (doc.tags ?? []).join(', ') });
  useEffect(() => setF({ title: doc.title ?? '', categoryId: doc.categoryId ?? '', docType: doc.docType ?? '', issuer: doc.issuer ?? '', docDate: doc.docDate ?? '', filename: doc.filename ?? '', tags: (doc.tags ?? []).join(', ') }), [doc.updatedAt]); // eslint-disable-line
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  async function save(regenerateFilename = false) {
    try {
      await api.patch(base, { title: f.title, categoryId: f.categoryId || null, docType: f.docType, issuer: f.issuer || null, docDate: f.docDate || null,
        filename: regenerateFilename ? undefined : f.filename, tags: f.tags.split(',').map((t: string) => t.trim()).filter(Boolean), regenerateFilename });
      toast(f.categoryId !== doc.categoryId && doc.issuer ? `Saved. Vamira will remember this for ${doc.issuer}.` : 'Saved');
      setEdit(false); onSaved();
    } catch (e: any) { toast(e.message); }
  }
  if (!edit) return (
    <section className="card card-pad">
      <h2 className="section-title">Details <button className="btn ghost sm" style={{ marginLeft: 'auto' }} onClick={() => setEdit(true)}>Edit</button></h2>
      <div className="kv" style={{ gridTemplateColumns: '120px 1fr' }}>
        <div className="k">Type</div><div>{doc.docType ?? '—'}</div>
        <div className="k">From</div><div>{doc.issuer ?? '—'}</div>
        <div className="k">Date</div><div>{fmtDate(doc.docDate)}</div>
        <div className="k">Category</div><div>{doc.category ?? '—'}</div>
        <div className="k">Tags</div><div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>{(doc.tags ?? []).map((t: string) => <span key={t} className="tag">{t}</span>)}{!doc.tags?.length && '—'}</div>
      </div>
    </section>
  );
  return (
    <section className="card card-pad">
      <h2 className="section-title">Edit details</h2>
      <div className="field"><label className="label">Title</label><input className="input" value={f.title} onChange={set('title')} /></div>
      <div className="grid2">
        <div className="field"><label className="label">Category</label><select className="select" aria-label="Category" value={f.categoryId} onChange={set('categoryId')}><option value="">Unfiled</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        <div className="field"><label className="label">Document date</label><input className="input" type="date" value={f.docDate} onChange={set('docDate')} /></div>
        <div className="field"><label className="label">Document type</label><input className="input" value={f.docType} onChange={set('docType')} /></div>
        <div className="field"><label className="label">Issuer</label><input className="input" value={f.issuer} onChange={set('issuer')} /></div>
      </div>
      <div className="field"><label className="label">File name</label><input className="input mono" value={f.filename} onChange={set('filename')} /></div>
      <div className="field"><label className="label">Tags (comma separated)</label><input className="input" value={f.tags} onChange={set('tags')} /></div>
      <div className="row"><button className="btn primary" onClick={() => save(false)}>Save</button><button className="btn" onClick={() => save(true)} title="Rebuild the file name from the workspace naming rule">Save & rename</button><button className="btn ghost" onClick={() => setEdit(false)}>Cancel</button></div>
    </section>
  );
}

function DocChat({ wsId, docId, disabled }: { wsId: string; docId: string; disabled: boolean }) {
  const [q, setQ] = useState('');
  const [a, setA] = useState<ChatAnswer | null>(null);
  const [busy, setBusy] = useState(false);
  async function ask(e: React.FormEvent) {
    e.preventDefault(); if (!q.trim()) return; setBusy(true);
    try { setA(await api.post(`/api/workspaces/${wsId}/chat`, { question: q, documentId: docId })); } finally { setBusy(false); }
  }
  return (
    <section className="card card-pad">
      <h2 className="section-title">Ask about this document</h2>
      <form className="row" onSubmit={ask}><input className="input" disabled={disabled} value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. What are the cancellation terms?" /><button className="btn primary" disabled={busy || disabled}>{busy ? '…' : 'Ask'}</button></form>
      {a && <div style={{ marginTop: 12 }}><AnswerBody a={a} /></div>}
    </section>
  );
}

const KINDS: [string, string][] = [['payment_due', 'Payment due'], ['renewal', 'Renewal'], ['expiration', 'Expires'], ['filing', 'Filing due'], ['appointment', 'Appointment'], ['other', 'Other']];
const kindLabel = (k: string) => KINDS.find(([v]) => v === k)?.[1] ?? k;

/** Important dates, with confirm and correct. An unconfirmed date never reaches reminders or the calendar until the user confirms it. */
function DatesCard({ d, wsId, docId, onPage, onSaved }: { d: any; wsId: string; docId: string; onPage: (p: number) => void; onSaved: () => void }) {
  const { toast } = useApp();
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState({ dueDate: '', kind: 'payment_due', description: '' });
  if (d.document.status === 'processing') return null;
  const startEdit = (x: any) => { setEditing(x?.id ?? 'new'); setForm(x ? { dueDate: x.due_date, kind: x.kind, description: x.description } : { dueDate: '', kind: 'payment_due', description: '' }); };
  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      if (editing === 'new') await api.post(`/api/workspaces/${wsId}/documents/${docId}/deadlines`, form);
      else await api.patch(`/api/workspaces/${wsId}/deadlines/${editing}`, { ...form, status: 'open' });
      toast('Date saved. It will appear in your reminders.'); setEditing(null); onSaved();
    } catch (err: any) { toast(err.message); }
  }
  async function confirmDate(x: any) {
    try { await api.patch(`/api/workspaces/${wsId}/deadlines/${x.id}`, { status: 'open' }); toast(`Confirmed ${fmtDate(x.due_date)}`); onSaved(); } catch (err: any) { toast(err.message); }
  }
  async function dismiss(x: any) {
    try { await api.patch(`/api/workspaces/${wsId}/deadlines/${x.id}`, { status: 'dismissed' }); toast('Dismissed'); onSaved(); } catch (err: any) { toast(err.message); }
  }
  const editor = (
    <form onSubmit={save} className="date-edit" aria-label="Edit date">
      <div className="grid2">
        <div className="field"><label className="label" htmlFor="dl-date">Date</label><input id="dl-date" className="input" type="date" required value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></div>
        <div className="field"><label className="label" htmlFor="dl-kind">What happens</label><select id="dl-kind" className="select" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
      </div>
      <div className="field"><label className="label" htmlFor="dl-desc">Note</label><input id="dl-desc" className="input" required maxLength={300} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="e.g. Pay the water bill" /></div>
      <div className="row"><button className="btn primary sm">Save date</button><button type="button" className="btn ghost sm" onClick={() => setEditing(null)}>Cancel</button></div>
    </form>
  );
  return (
    <section className="card card-pad">
      <h2 className="section-title">Important dates <button className="btn ghost sm" style={{ marginLeft: 'auto' }} onClick={() => startEdit(null)}>Add a date</button></h2>
      {d.deadlines.length === 0 && editing !== 'new' && <div className="muted" style={{ fontSize: 13 }}>No due, renewal or expiry date was found in this document.</div>}
      {d.deadlines.map((x: any) => (
        <div key={x.id} className={`date-row ${x.status === 'unconfirmed' ? 'unconfirmed' : ''} ${x.status === 'done' || x.status === 'dismissed' ? 'closed' : ''}`}>
          {editing === x.id ? editor : <>
            <div className="date-main">
              <div><b>{fmtDate(x.due_date)}</b> <span className="muted">· {kindLabel(x.kind)}</span>
                {x.page_no ? <button className="cite" style={{ border: 0, marginLeft: 6 }} onClick={() => onPage(x.page_no)} title="Show the page this date came from">p.{x.page_no}</button> : null}
                {x.status === 'done' && <span className="badge" style={{ marginLeft: 6 }}>Done</span>}
                {x.status === 'dismissed' && <span className="badge" style={{ marginLeft: 6 }}>Dismissed</span>}
              </div>
              <div className="muted" style={{ fontSize: 12.5 }}>{x.description}</div>
              {x.status === 'unconfirmed' && <div className="date-warn" role="note"><I.alert width={14} aria-hidden="true" /> <span><b>Not confirmed.</b> {x.uncertainty ?? 'Check this date against the document.'} It stays out of reminders and your calendar until you confirm it.</span></div>}
            </div>
            <div className="date-actions">
              {x.status === 'unconfirmed' && <button className="btn primary sm" onClick={() => confirmDate(x)}>Confirm {fmtDate(x.due_date)}</button>}
              <button className="btn sm" onClick={() => startEdit(x)}>{x.status === 'unconfirmed' ? 'Change date' : 'Edit'}</button>
              {x.status === 'unconfirmed' && <button className="btn ghost sm" onClick={() => dismiss(x)}>Not a deadline</button>}
              {x.status !== 'unconfirmed' && <span className={`prov ${x.source}`}>{x.source === 'user' ? 'confirmed by you' : x.source}</span>}
            </div>
          </>}
        </div>
      ))}
      {editing === 'new' && editor}
    </section>
  );
}
