import { useState } from 'react';
import { Link } from 'react-router';
import { api, type Doc } from '../api';
import { useApp, usePoll, useResource } from '../state';
import { DeadlineRow, PageHead, Segmented, type Deadline } from '../components/ui';
import { Empty, ErrorState, SkeletonList, StaleNotice } from '../components/states';
import { fmtDate, plural, relTime, reviewReasons } from '../lib/format';

type Group = { status: Doc['status']; title: string; empty?: string };
const GROUPS: Group[] = [{ status: 'needs_review', title: 'Needs review' }, { status: 'failed', title: "Couldn't be read" }, { status: 'processing', title: 'Being read' }, { status: 'filed', title: 'Ready' }];

/** Everything that arrived and where it stands, with one next step each. */
export default function Inbox() {
  const { ws, toast } = useApp();
  const base = `/api/workspaces/${ws!.id}`;
  const [show, setShow] = useState<'all' | 'dates'>('all');
  const [busy, setBusy] = useState<string | null>(null);
  const review = useResource<{ documents: Doc[]; total: number }>(`${base}/documents?status=needs_review`);
  const failed = useResource<{ documents: Doc[]; total: number }>(`${base}/documents?status=failed`);
  const reading = useResource<{ documents: Doc[]; total: number }>(`${base}/documents?status=processing`);
  const ready = useResource<{ documents: Doc[]; total: number }>(`${base}/documents?status=filed`);
  const dates = useResource<{ deadlines: Deadline[] }>(`${base}/deadlines`);
  const lists = { needs_review: review, failed, processing: reading, filed: ready };
  const every = [review, failed, reading, ready, dates];
  const reload = () => { for (const r of every) void r.reload(); };
  usePoll(reload, !!reading.data?.total);
  const error = every.find((r) => r.error)?.error;
  const loaded = every.every((r) => r.data);
  const unclear = dates.data?.deadlines.filter((d) => d.status === 'unconfirmed') ?? [];

  async function act(id: string, fn: () => Promise<unknown>, msg: string) {
    setBusy(id);
    try { await fn(); toast(msg); reload(); } catch (e: any) { toast(`Not done. ${e.message}`); } finally { setBusy(null); }
  }
  const reason = (d: Doc) => d.status === 'needs_review' ? reviewReasons(d.reviewReasons)[0] ?? 'Confirm the date, then file it.'
    : d.status === 'failed' ? d.lastError ?? 'The file could not be read.' : d.status === 'processing' ? 'Your original is saved. This usually takes a few seconds.' : [d.category, `added ${relTime(d.createdAt)}`].filter(Boolean).join(', ');

  return (
    <div className="page narrow">
      <PageHead title="Inbox" sub={loaded ? <span role="status">{review.data!.total + failed.data!.total ? `${plural(review.data!.total + failed.data!.total, 'document')} in ${ws!.name} ${review.data!.total + failed.data!.total === 1 ? 'needs' : 'need'} you` : `Nothing in ${ws!.name} needs you`}</span> : ws!.name} />
      <div className="toolbar"><Segmented label="Show" value={show} onChange={setShow} options={[{ value: 'all', label: 'Everything' }, { value: 'dates', label: `Unclear dates${loaded ? ` (${unclear.length})` : ''}` }]} /></div>
      {!loaded ? (error ? <ErrorState what="your inbox" error={error} onRetry={reload} /> : <SkeletonList rows={6} label="Loading your inbox" />) : <>
        {error && <StaleNotice onRetry={reload} />}
        {show === 'dates' ? <div className="card">{unclear.length ? unclear.map((x) => (
          <DeadlineRow key={x.id} d={x}>
            <button className="btn sm" disabled={busy === x.id} onClick={() => act(x.id, () => api.patch(`${base}/deadlines/${x.id}`, { status: 'open' }), `Confirmed ${fmtDate(x.dueDate)}`)}>Confirm {fmtDate(x.dueDate)}</button>
            <Link className="btn sm" to={`/documents/${x.documentId}${x.page ? `?page=${x.page}` : ''}`}>Check or change</Link>
          </DeadlineRow>)) : <Empty icon="clock" title="No unclear dates">When a date could be read two ways, it waits here until you settle it.</Empty>}</div>
          : GROUPS.map((g) => {
            const { documents, total } = lists[g.status].data!;
            const shown = g.status === 'filed' ? documents.slice(0, 5) : documents;
            return total > 0 && <section key={g.status} className="group">
              <h2 className="section-title">{g.title} <span className="num faint">{total}</span>{total > shown.length && <Link to={`/documents?status=${g.status}`}>See all</Link>}</h2>
              <div className="card">{shown.map((d) => (
                <div key={d.id} className="inbox-row">
                  <div className="row-main"><Link className="row-title link-plain" to={`/documents/${d.id}`}>{d.status === 'processing' ? d.originalFilename : d.title ?? d.originalFilename}</Link><div className="row-meta wrap">{reason(d)}</div></div>
                  {d.status === 'needs_review' && <Link className="btn sm" to={`/documents/${d.id}`} aria-label={`Review ${d.title ?? d.originalFilename}`}>Review</Link>}
                  {d.status === 'failed' && <button className="btn sm" disabled={busy === d.id} aria-label={`Try reading ${d.title ?? d.originalFilename} again`} onClick={() => act(d.id, () => api.post(`${base}/documents/${d.id}/reprocess`), 'Reading it again')}>Try again</button>}
                </div>))}</div>
            </section>;
          })}
        {show === 'all' && !every.slice(0, 4).some((r: any) => r.data.total) && <div className="card"><Empty icon="scan" title="Nothing has arrived yet" action={<Link className="btn primary" to="/scan">Scan or upload</Link>}>Documents you add show up here while Vamira reads them.</Empty></div>}
      </>}
    </div>
  );
}
