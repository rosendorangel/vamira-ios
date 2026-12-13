import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api, type Doc } from '../api';
import { useApp, usePoll } from '../state';
import { DocRow, Empty, DateChip, daysUntil, relTime, Simulated } from '../components/ui';
import { I } from '../icons';

const ACTION_LABEL: Record<string, string> = {
  'document.upload': 'Uploaded a document', 'document.update': 'Edited document details', 'document.approve': 'Approved a classification',
  'document.reprocess': 'Reprocessed a document', 'document.trash': 'Moved a document to Trash', 'assistant.query': 'Asked the assistant',
  'document.download': 'Downloaded a document', 'document.duplicate_upload': 'Uploaded a duplicate (merged)', 'workspace.export': 'Exported the library',
};

export default function Home() {
  const { ws, system } = useApp();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [s, setS] = useState<any>(null);
  const load = useCallback(() => { void api.get(`/api/workspaces/${ws!.id}/summary`).then(setS); }, [ws]);
  useEffect(load, [load]);
  usePoll(load, !!s?.recent?.some((d: Doc) => d.status === 'processing'));

  const ask = (e: React.FormEvent) => { e.preventDefault(); if (q.trim()) nav(`/assistant?q=${encodeURIComponent(q.trim())}`); };
  const c = s?.counts ?? {};
  const total = Object.values(c).reduce((a: number, b: any) => a + b, 0) as number;
  return (
    <div className="page">
      <div className="page-head">
        <div><h1>{greeting()}</h1><div className="sub">{ws!.name} workspace · {total} document{total === 1 ? '' : 's'}</div></div>
        <div className="actions"><Link to="/scan" className="btn primary"><I.camera width={16} />Scan</Link></div>
      </div>

      <form className="askbar" onSubmit={ask}>
        <I.spark className="faint" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask about your documents, e.g. “When does my car registration expire?”" aria-label="Ask or search" />
        <Simulated show={!!system?.ai?.simulated} label="Simulated" />
        <button className="btn primary sm" disabled={!q.trim()}>Ask</button>
      </form>

      <div className="stat-row">
        <div className="card stat"><div className="v num">{c.filed ?? 0}</div><div className="k">Filed automatically or approved</div></div>
        <div className="card stat"><div className="v num" style={{ color: c.needs_review ? 'var(--warn)' : undefined }}>{c.needs_review ?? 0}</div><div className="k">Waiting for your review</div></div>
        <div className="card stat"><div className="v num">{s?.deadlines?.length ?? 0}</div><div className="k">Upcoming deadlines</div></div>
        <div className="card stat"><div className="v num">{c.processing ?? 0}</div><div className="k">Processing now</div></div>
      </div>

      <div className="home-grid">
        <div className="stack">
          {(s?.review?.length ?? 0) > 0 && (
            <section>
              <h2 className="section-title">Needs your review <Link to="/documents?status=needs_review">See all</Link></h2>
              <div className="card list">{s.review.map((d: Doc) => <DocRow key={d.id} d={d} />)}</div>
            </section>
          )}
          <section>
            <h2 className="section-title">Recent documents <Link to="/documents">Library</Link></h2>
            <div className="card list">
              {s?.recent?.length ? s.recent.map((d: Doc) => <DocRow key={d.id} d={d} />)
                : <Empty icon="scan" title="Nothing here yet">Scan or upload your first document. <Link to="/scan" style={{ color: 'var(--accent)' }}>Start a scan</Link></Empty>}
            </div>
          </section>
        </div>
        <div className="stack">
          <section>
            <h2 className="section-title">Upcoming deadlines <Link to="/tasks">All tasks</Link></h2>
            <div className="card">
              {(s?.unconfirmedDeadlines ?? 0) > 0 && <Link to="/tasks" className="deadline" style={{ gridTemplateColumns: '28px minmax(0, 1fr)' }}>
                <I.alert width={18} style={{ color: 'var(--warn)' }} aria-hidden="true" />
                <div><div className="row-title">{s.unconfirmedDeadlines} date{s.unconfirmedDeadlines > 1 ? 's' : ''} to confirm</div><div className="row-meta">Unclear dates stay out of reminders until you check them</div></div>
              </Link>}
              {s?.deadlines?.length ? s.deadlines.map((d: any) => (
                <Link key={d.id} to={`/documents/${d.documentId}`} className="deadline">
                  <DateChip date={d.dueDate} />
                  <div style={{ minWidth: 0 }}>
                    <div className="row-title">{d.description}</div>
                    <div className="row-meta">{d.title} · {dueLabel(d.dueDate)}{d.source === 'inferred' ? ' · AI-inferred' : ''}</div>
                  </div>
                </Link>
              )) : <Empty icon="clock" title="No deadlines detected">Renewals, expirations and due dates appear here automatically.</Empty>}
            </div>
          </section>
          <section>
            <h2 className="section-title">Recent activity</h2>
            <div className="card card-pad" style={{ paddingTop: 10, paddingBottom: 10 }}>
              {s?.activity?.length ? s.activity.slice(0, 6).map((a: any, i: number) => (
                <div key={i} className="row" style={{ justifyContent: 'space-between', padding: '6px 0' }}>
                  <span>{ACTION_LABEL[a.action] ?? a.action}</span><span className="faint">{relTime(a.created_at)}</span>
                </div>)) : <div className="muted">No activity yet.</div>}
            </div>
          </section>
          <section>
            <h2 className="section-title">Storage & sync</h2>
            <div className="card card-pad" style={{ fontSize: 13 }}>
              <div className="row" style={{ justifyContent: 'space-between' }}><span className="muted">Storage</span><span>Vamira encrypted storage <span className="badge ok" style={{ marginLeft: 6 }}>Active</span></span></div>
              <div className="row" style={{ justifyContent: 'space-between', marginTop: 8 }}><span className="muted">Google Drive, OneDrive, Dropbox</span><span className="badge">Planned · Phase 2</span></div>
              <div className="row" style={{ justifyContent: 'space-between', marginTop: 8 }}><span className="muted">AI usage (30 days)</span><span className="num">{s?.aiUsage30d?.calls ?? 0} calls · ${Number(s?.aiUsage30d?.cost ?? 0).toFixed(3)}</span></div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function greeting() { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }
export function dueLabel(d: string) { const n = daysUntil(d); return n < 0 ? `${-n} days overdue` : n === 0 ? 'Due today' : n === 1 ? 'Tomorrow' : `In ${n} days`; }
