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
  const setStatus = async (id: string, status: string) => { await api.patch(`/api/workspaces/${ws!.id}/deadlines/${id}`, { status }); toast(status === 'done' ? 'Marked done' : status === 'open' ? 'Confirmed. It will appear in your reminders.' : 'Updated'); load(); };
  const open = items.filter((i) => i.status === 'open');
  const unconfirmed = items.filter((i) => i.status === 'unconfirmed');
  const closed = items.filter((i) => i.status === 'done' || i.status === 'dismissed');
  return (
    <div className="page" style={{ maxWidth: 860 }}>
      <div className="page-head"><div><h1>Tasks & Reminders</h1><div className="sub">Deadlines Vamira found in your documents.</div></div></div>
      {unconfirmed.length > 0 && <>
        <h2 className="section-title">Needs your confirmation <span className="badge warn">{unconfirmed.length}</span></h2>
        <div className="card" style={{ marginBottom: 22 }}>
          {unconfirmed.map((d) => (
            <div key={d.id} className="deadline with-actions">
              <DateChip date={d.dueDate} />
              <Link to={`/documents/${d.documentId}?page=${d.page ?? 1}`} style={{ minWidth: 0 }}>
                <div className="row-title">{d.description}</div>
                <div className="row-meta">{d.title} · {d.uncertainty ?? 'Check this date against the document.'}</div>
              </Link>
              <div className="row"><button className="btn sm primary" onClick={() => setStatus(d.id, 'open')}>Confirm</button><Link className="btn ghost sm" to={`/documents/${d.documentId}?page=${d.page ?? 1}`}>Check</Link></div>
            </div>
          ))}
        </div>
        <h2 className="section-title">Upcoming</h2>
      </>}
      <div className="card">
        {open.length ? open.map((d) => (
          <div key={d.id} className="deadline with-actions">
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
        <span className="muted">Confirmed dates can appear in your phone's calendar: turn on the private calendar feed in <Link to="/settings" style={{ color: 'var(--accent)' }}>Settings</Link>. Dates that need confirmation stay out of it.</span>
      </div>
    </div>
  );
}
