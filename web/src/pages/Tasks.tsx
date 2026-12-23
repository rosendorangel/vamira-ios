import { useState } from 'react';
import { Link } from 'react-router';
import { api, type Doc } from '../api';
import { useApp, useResource } from '../state';
import { DeadlineRow, PageHead, type Deadline } from '../components/ui';
import { Empty, ErrorState, SkeletonList, StaleNotice } from '../components/states';
import { daysUntil, fmtDate } from '../lib/format';

export default function Tasks() {
  const { ws, toast } = useApp();
  const { data, error, reload } = useResource<{ deadlines: Deadline[] }>(`/api/workspaces/${ws!.id}/deadlines`);
  const waiting = useResource<{ documents: Doc[] }>(`/api/workspaces/${ws!.id}/documents?status=needs_review`).data?.documents;
  const [busy, setBusy] = useState<string | null>(null);

  async function setStatus(d: Deadline, status: 'open' | 'done' | 'dismissed', undo = true) {
    setBusy(d.id);
    try {
      await api.patch(`/api/workspaces/${ws!.id}/deadlines/${d.id}`, { status });
      const msg = status === 'done' ? 'Marked done' : status === 'dismissed' ? 'Dismissed' : d.status === 'unconfirmed' ? `Confirmed ${fmtDate(d.dueDate)}. It will appear in your reminders.` : 'Moved back to your tasks';
      toast(msg, undo && status !== 'open' && d.status === 'open' ? { label: 'Undo', run: () => void setStatus(d, 'open', false) } : undefined);
      await reload();
    } catch (e: any) { toast(`Not saved. ${e.message}`); } finally { setBusy(null); }
  }

  const items = data?.deadlines ?? [];
  const open = items.filter((i) => i.status === 'open').sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const unconfirmed = items.filter((i) => i.status === 'unconfirmed');
  const closed = items.filter((i) => i.status === 'done' || i.status === 'dismissed');
  const groups = [
    { title: 'Overdue', items: open.filter((d) => daysUntil(d.dueDate) < 0) },
    { title: 'Next 30 days', items: open.filter((d) => { const n = daysUntil(d.dueDate); return n >= 0 && n <= 30; }) },
    { title: 'Later', items: open.filter((d) => daysUntil(d.dueDate) > 30) },
  ].filter((g) => g.items.length);

  return (
    <div className="page narrow">
      <PageHead title="Tasks & Reminders" sub="Deadlines Vamira found in your documents." />
      {!data ? (error ? <ErrorState what="your deadlines" error={error} onRetry={reload} /> : <SkeletonList rows={4} label="Loading your deadlines" />) : <>
        {error && <StaleNotice onRetry={reload} />}
        {unconfirmed.length > 0 && (
          <section className="group">
            <h2 className="section-title">Needs your confirmation</h2>
            <p className="group-note">These dates were unclear. They stay out of reminders and your calendar until you confirm them.</p>
            <div className="card">
              {unconfirmed.map((d) => (
                <DeadlineRow key={d.id} d={d}>
                  <button className="btn primary" disabled={busy === d.id} onClick={() => setStatus(d, 'open')}>Confirm {fmtDate(d.dueDate)}</button>
                  <Link className="btn" to={`/documents/${d.documentId}?page=${d.page ?? 1}`} aria-label={`Check or change the date in ${d.title}`}>Check or change</Link>
                </DeadlineRow>
              ))}
            </div>
          </section>
        )}
        {groups.map((g) => (
          <section className="group" key={g.title}>
            <h2 className="section-title">{g.title}</h2>
            <div className="card">
              {g.items.map((d) => (
                <DeadlineRow key={d.id} d={d} unreviewed={waiting?.some((x) => x.id === d.documentId)}>
                  <button className="btn" disabled={busy === d.id} onClick={() => setStatus(d, 'done')} aria-label={`Done: ${d.title}`}>Done</button>
                  <button className="btn ghost" disabled={busy === d.id} onClick={() => setStatus(d, 'dismissed')} aria-label={`Dismiss: ${d.title}`}>Dismiss</button>
                </DeadlineRow>
              ))}
            </div>
          </section>
        ))}
        {!open.length && <div className="card">{items.length ? <Empty icon="check" title={unconfirmed.length ? 'No confirmed deadlines' : "You're all caught up"}>New due dates, renewals and expirations appear here as documents are read.</Empty>
          : <Empty icon="clock" title="No deadlines yet" action={<Link className="btn" to="/scan">Add a document</Link>}>When a document has a due date, renewal or expiration, it appears here.</Empty>}</div>}
        {closed.length > 0 && (
          <section className="group">
            <h2 className="section-title">Completed or dismissed</h2>
            <div className="card list">{closed.map((d) => (
              <div key={d.id} className="closed-row"><div className="row-main"><div className="muted">{d.title}</div><div className="row-meta">{d.status === 'done' ? 'Done' : 'Dismissed'} · {fmtDate(d.dueDate)}</div></div>
                <button className="btn ghost" disabled={busy === d.id} onClick={() => setStatus(d, 'open')} aria-label={`Reopen: ${d.title}`}>Reopen</button></div>))}</div>
          </section>
        )}
        <p className="footnote">Confirmed dates can also show in your phone's calendar. Turn on the private calendar link in <Link className="link" to="/settings">Settings</Link>.</p>
      </>}
    </div>
  );
}
