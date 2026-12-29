import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api, type Doc } from '../api';
import { usePoll, useResource } from '../state';
import { plural } from '../lib/format';
import { I } from '../icons';
import { FolderFace, tone } from './Shelf';
import { Proof } from './Proof';
import { StatusBadge } from './ui';
import { ErrorState } from './states';

export interface Sent { id: string; duplicate: boolean }
const nameOf = (d: Doc) => d.title ?? d.originalFilename;
const place = (d: Doc) => d.category ?? 'Not filed yet';

/** Uploading, reading, reviewing and filing are four different things. Each one is only marked done when the server says so. */
function Steps({ status }: { status: 'uploading' | Doc['status'] }) {
  const at = { uploading: 0, processing: 1, failed: 1, needs_review: 2, filed: 4 }[status];
  const note = ['Uploaded', status === 'failed' ? 'Not read' : 'Read', status === 'filed' ? 'Review not needed' : 'Review', 'Filed'];
  const now = ['Uploading', status === 'failed' ? 'Not read' : 'Reading', 'Needs your review', 'Filing'];
  return <ol className="steps">{note.map((n, i) => (
    <li key={i} className={i < at ? 'done' : i === at ? `now ${status === 'failed' ? 'bad' : ''}` : ''} aria-current={i === at ? 'step' : undefined}>
      <span className="step-mark" aria-hidden="true">{i < at ? <I.tick width={13} height={13} /> : null}</span>{i === at ? now[i] : n}
    </li>))}</ol>;
}

/** The paper waits above a plain folder. It only settles once the server has filed it, and then the folder takes its real name. */
function Art({ doc }: { doc?: Doc }) {
  const filed = doc?.status === 'filed';
  const [settled, setSettled] = useState(false);
  useEffect(() => { if (!filed) return setSettled(false); const t = requestAnimationFrame(() => setSettled(true)); return () => cancelAnimationFrame(t); }, [filed]);
  return <div className={`folder filing-art ${filed ? tone(doc!.categorySlug ?? '') : 'tone-none'} ${settled ? '' : 'is-open'}`} aria-hidden="true"><FolderFace name={filed ? place(doc!) : ''} paper /></div>;
}

/** Shown while files are on their way. The words and the size stay the same until the server answers. */
export function Uploading({ count }: { count: number }) {
  return <section className="card card-pad filing" aria-busy="true"><Art /><div className="filing-main"><h2 className="filing-title">Uploading {plural(count, 'file')}</h2><Steps status="uploading" /><p className="hint">Keep this page open until the upload finishes.</p></div></section>;
}

/** One document, from uploaded to filed. */
export function FilingOne({ wsId, sent, say, onMore }: { wsId: string; sent: Sent; say: (s: string) => void; onMore: () => void }) {
  const url = `/api/workspaces/${wsId}/documents/${sent.id}`;
  const { data, error, reload } = useResource<{ document: Doc }>(url);
  const d = data?.document;
  usePoll(reload, !d || d.status === 'processing', 1200);
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const status = d?.status, where = d ? place(d) : '';
  useEffect(() => {
    if (!status) return;
    say(status === 'processing' ? 'Uploaded. Vamira is reading it.' : status === 'filed' ? `${sent.duplicate ? 'You already have this document. It is' : 'Filed'} in ${where}.` : status === 'needs_review' ? 'Read. It needs your review before it is filed.' : 'Uploaded, but Vamira could not read it. Your original is safe.');
  }, [status, where, sent.duplicate, say]);
  async function again() {
    setBusy(true); setErr('');
    try { await api.post(`${url}/reprocess`); await reload(); } catch (e: any) { setErr(`Not started. ${e.message}`); } finally { setBusy(false); }
  }
  if (!d && error) return <section className="card card-pad"><ErrorState what="the progress. Your file is uploaded" error={error} onRetry={reload} /></section>;
  const open = <Link className="btn" to={`/documents/${sent.id}`}>Open document</Link>;
  const more = <button type="button" className="btn ghost" onClick={onMore}>Add another</button>;
  return <>
    <section className="card card-pad filing">
      <Art doc={d} />
      <div className="filing-main">
        <h2 className="filing-title">{d ? nameOf(d) : 'Your document'}</h2>
        {sent.duplicate && <p className="hint">You already have this document, so nothing was added twice.</p>}
        <Steps status={d?.status ?? 'processing'} />
        {(!d || d.status === 'processing') && <><p className="hint">You can leave this page. Vamira keeps reading.</p><div className="row wrap">{open}{more}</div></>}
        {d?.status === 'filed' && <div className="row wrap"><Link className="btn primary" to={d.categoryId ? `/documents?category=${d.categoryId}` : '/documents'}><I.tick width={16} aria-hidden="true" />{sent.duplicate ? 'Already in' : 'Filed in'} {where}</Link>{open}{more}</div>}
        {d?.status === 'needs_review' && <div className="row wrap">{more}</div>}
        {d?.status === 'failed' && <><p className="error-text">Vamira couldn't read this. Your original is safe, and trying again doesn't add a second copy.</p>{err && <p className="error-text" role="alert">{err}</p>}<div className="row wrap"><button type="button" className="btn primary" disabled={busy} onClick={again}>Try again</button>{open}{more}</div></>}
      </div>
    </section>
    {d?.status === 'needs_review' && <Proof wsId={wsId} id={sent.id} />}
  </>;
}

/** Several files: each keeps its own state. The result is announced once, when the last one is done. */
export function FilingMany({ wsId, sent, say, onMore }: { wsId: string; sent: Sent[]; say: (s: string) => void; onMore: () => void }) {
  const { data, error, reload } = useResource<{ documents: Doc[] }>(`/api/workspaces/${wsId}/documents?sort=created`);
  const rows = sent.map((s) => ({ ...s, d: data?.documents.find((x) => x.id === s.id) }));
  const reading = !data || rows.some((r) => r.d?.status === 'processing');
  usePoll(reload, reading, 1500);
  const n = (k: Doc['status']) => rows.filter((r) => r.d?.status === k).length;
  const known = sent.filter((s) => s.duplicate).length;
  const done = [n('filed') && `${n('filed')} filed`, n('needs_review') && `${n('needs_review')} to review`, n('failed') && `${n('failed')} not read`].filter(Boolean).join(', ');
  useEffect(() => { say(reading ? `${plural(sent.length, 'file')} uploaded. Vamira is reading them.` : `Done. ${done || 'All uploaded'}.`); }, [reading, done, sent.length, say]);
  return <section className="card filing-many">
    <div className="card-pad"><h2 className="filing-title">{reading ? `Reading ${plural(sent.length, 'file')}` : `${plural(sent.length, 'file')} read: ${done || 'uploaded'}`}</h2>
      {known > 0 && <p className="hint">You already had {known} of these, so {known === 1 ? 'it was' : 'they were'} not added twice.</p>}
      {error && !data && <ErrorState what="the progress. Your files are uploaded" error={error} onRetry={reload} />}</div>
    <ul className="list">{rows.map((r) => <li key={r.id} className="list-row"><Link className="row-main link" to={`/documents/${r.id}`}>{r.d ? nameOf(r.d) : 'Open document'}</Link>{r.d && <span className="row-side">{r.d.status === 'filed' ? <span className="filed-in"><I.tick width={14} aria-hidden="true" />Filed in {place(r.d)}</span> : <StatusBadge status={r.d.status} />}</span>}</li>)}</ul>
    <div className="card-pad row wrap">{!reading && n('needs_review') > 0 && <Link className="btn primary" to="/inbox">Review details</Link>}<Link className="btn" to="/documents">Go to Documents</Link><button type="button" className="btn ghost" onClick={onMore}>Add more</button></div>
  </section>;
}
