import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { Doc } from '../api';
import { useApp, usePoll, useResource } from '../state';
import { DeadlineRow, DocRow, PageHead, Simulated, type Deadline } from '../components/ui';
import { Empty, ErrorState, SkeletonList, StaleNotice } from '../components/states';
import { I } from '../icons';
import { daysUntil, plural } from '../lib/format';

/** Home answers one question: does anything need me? Everything else is one tap away. */
export default function Home() {
  const { ws, system } = useApp();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const summary = useResource(`/api/workspaces/${ws!.id}/summary`);
  // The summary leaves out anything more than a week overdue and stops at six. Home says "nothing needs you", so it counts from the full list.
  const dates = useResource<{ deadlines: Deadline[] }>(`/api/workspaces/${ws!.id}/deadlines`);
  const s = dates.data ? summary.data : null;
  const error = summary.error || dates.error;
  const reload = async () => { await Promise.all([summary.reload(), dates.reload()]); };
  usePoll(reload, !!s?.recent?.some((d: Doc) => d.status === 'processing'));

  const ask = (e: React.FormEvent) => { e.preventDefault(); if (q.trim()) nav(`/assistant?q=${encodeURIComponent(q.trim())}`); };
  const total = s ? (Object.values(s.counts) as number[]).reduce((a, b) => a + b, 0) : null;
  const sub = <>{ws!.name} workspace{total !== null && <> · {plural(total, 'document')}</>}{s?.counts.processing > 0 && <> · <span role="status">reading {s.counts.processing} now</span></>}</>;

  return (
    <div className="page">
      <PageHead title={greeting()} sub={sub}>
        <Link to="/scan" className="btn primary desktop-only"><I.camera width={16} aria-hidden="true" />Scan</Link>
      </PageHead>

      <form className="askbar" onSubmit={ask} role="search">
        <I.spark className="faint" aria-hidden="true" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={window.innerWidth < 600 ? 'Ask a question' : 'When does my car registration expire?'} aria-label="Ask about your documents" />
        <Simulated show={!!system?.ai?.simulated} label="Simulated" />
        <button className="btn primary" disabled={!q.trim()}>Ask</button>
      </form>

      {!s ? <div className="section-gap">{error ? <ErrorState what="your overview" error={error} onRetry={reload} /> : <SkeletonList rows={5} label="Loading your overview" />}</div>
        : <>{error && <div className="section-gap"><StaleNotice onRetry={reload} /></div>}{total === 0 ? <FirstRun /> : <Overview s={s} deadlines={dates.data!.deadlines} />}</>}
    </div>
  );
}

function Overview({ s, deadlines }: { s: any; deadlines: Deadline[] }) {
  const review: Doc[] = s.review;
  const toReview = (s.counts.needs_review ?? 0) + (s.counts.failed ?? 0);
  const open = deadlines.filter((d) => d.status === 'open').sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const overdue = open.filter((d) => daysUntil(d.dueDate) < 0).length;
  const attention = [
    { n: overdue, one: 'overdue task', many: 'overdue tasks', to: '/tasks', cls: 'danger' },
    { n: toReview, one: 'document to review', many: 'documents to review', to: review.length === 1 ? `/documents/${review[0].id}` : `/documents${s.counts.needs_review ? '?status=needs_review' : '?status=failed'}`, cls: 'warn' },
    { n: s.unconfirmedDeadlines, one: 'date to confirm', many: 'dates to confirm', to: '/tasks', cls: 'warn' },
  ].filter((a) => a.n > 0);
  // A document waiting for review is listed once, not again under Recent.
  const shown = review.slice(0, 3);
  const recent = s.recent.filter((d: Doc) => !review.some((r) => r.id === d.id)).slice(0, 5);
  return (
    <>
      <section className="attention" aria-label="Needs you">
        {attention.length ? attention.map((a) => <Link key={a.one} to={a.to} className={`attention-item ${a.cls}`}><span className="v num">{a.n}</span><span className="k">{a.n === 1 ? a.one : a.many}</span><I.right width={16} aria-hidden="true" /></Link>)
          : <p className="attention-clear"><I.check aria-hidden="true" /><span>Nothing needs you right now.</span></p>}
      </section>
      <div className="home-grid">
        {shown.length > 0 && (
          <section className="area-review">
            <h2 className="section-title">Needs your review {toReview > shown.length && <Link to="/documents?status=needs_review">See all {toReview}</Link>}</h2>
            <div className="card list">{shown.map((d) => <DocRow key={d.id} d={d} />)}</div>
          </section>
        )}
        <section className="area-dates">
          <h2 className="section-title">Deadlines <Link to="/tasks">All tasks</Link></h2>
          <div className="card">
            {open.length ? open.slice(0, 5).map((d) => <DeadlineRow key={d.id} d={d} unreviewed={review.some((r) => r.id === d.documentId)} />)
              : <Empty icon="clock" title="No deadlines yet">Renewals, expirations and due dates appear here when Vamira finds them.</Empty>}
          </div>
        </section>
        <section className="area-recent">
          <h2 className="section-title">Recently added <Link to="/documents">All documents</Link></h2>
          {recent.length ? <div className="card list">{recent.map((d: Doc) => <DocRow key={d.id} d={d} />)}</div>
            : <div className="card card-pad muted">Everything you added recently is waiting for review.</div>}
        </section>
      </div>
    </>
  );
}

function FirstRun() {
  return (
    <div className="card section-gap">
      <Empty icon="scan" title="Add your first document" action={<Link to="/scan" className="btn primary"><I.camera width={16} aria-hidden="true" />Scan or upload</Link>}>
        A policy, a bill or a warranty is a good start. Vamira reads it, names it, files it and picks out the dates that matter.
      </Empty>
    </div>
  );
}

function greeting() { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }
