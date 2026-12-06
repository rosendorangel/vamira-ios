import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router';
import { api } from '../api';
import { useApp } from '../state';
import { DateChip, Empty } from '../components/ui';
import { dueLabel } from './Home';

export default function Tasks() {
  const { ws, toast } = useApp();
  const [items, setItems] = useState<any[]>([]);
  const load = useCallback(() => { void api.get(`/api/workspaces/${ws!.id}/deadlines`).then((r) => setItems(r.deadlines)); }, [ws]);
  useEffect(load, [load]);
  const setStatus = async (id: string, status: string) => { await api.patch(`/api/workspaces/${ws!.id}/deadlines/${id}`, { status }); toast(status === 'done' ? 'Marked done' : 'Updated'); load(); };
  const open = items.filter((i) => i.status === 'open');
  const closed = items.filter((i) => i.status !== 'open');
  return (
    <div className="page" style={{ maxWidth: 860 }}>
      <div className="page-head"><div><h1>Tasks & Reminders</h1><div className="sub">Deadlines Vamira found in your documents.</div></div></div>
      <div className="card">
        {open.length ? open.map((d) => (
          <div key={d.id} className="deadline" style={{ gridTemplateColumns: '52px 1fr auto' }}>
            <DateChip date={d.dueDate} />
            <Link to={`/documents/${d.documentId}?page=${d.page ?? 1}`} style={{ minWidth: 0 }}>
              <div className="row-title">{d.description}</div>
              <div className="row-meta">{d.title} · {d.kind.replace('_', ' ')} · {dueLabel(d.dueDate)} · <span className={`prov ${d.source}`}>{d.source}</span></div>
            </Link>
            <div className="row"><button className="btn sm" onClick={() => setStatus(d.id, 'done')}>Done</button><button className="btn ghost sm" onClick={() => setStatus(d.id, 'dismissed')}>Dismiss</button></div>
          </div>
        )) : <Empty icon="clock" title="You're all caught up">Expirations, renewals and due dates appear here as documents are processed.</Empty>}
      </div>
      {closed.length > 0 && <><h2 className="section-title" style={{ marginTop: 24 }}>Completed or dismissed</h2>
        <div className="card list">{closed.map((d) => <div key={d.id} className="row" style={{ padding: '10px 14px', justifyContent: 'space-between', borderBottom: '1px solid var(--border)' }}><span className="muted" style={{ textDecoration: 'line-through' }}>{d.description}</span><button className="btn ghost sm" onClick={() => setStatus(d.id, 'open')}>Reopen</button></div>)}</div></>}
      <div className="card card-pad" style={{ marginTop: 22, fontSize: 13 }}>
        <span className="badge">Planned · Phase 2</span> <span className="muted">Email and push notifications, calendar sync, and reminder rules written in plain language (you approve each rule before it runs).</span>
      </div>
    </div>
  );
}
