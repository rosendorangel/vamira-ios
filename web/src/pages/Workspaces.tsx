import { useState } from 'react';
import { api } from '../api';
import { useApp } from '../state';

export default function Workspaces() {
  const { workspaces, ws, setWorkspace, refresh, toast } = useApp();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'personal' | 'business'>('business');
  async function create(e: React.FormEvent) {
    e.preventDefault();
    const r = await api.post('/api/workspaces', { name, kind });
    await refresh(); setWorkspace(r.id); setName(''); toast('Workspace created');
  }
  return (
    <div className="page" style={{ maxWidth: 760 }}>
      <div className="page-head"><div><h1>Workspaces</h1><div className="sub">Each workspace is sealed off: search, the assistant and filing rules never cross between them.</div></div></div>
      <div className="card list">
        {workspaces.map((w) => (
          <div key={w.id} className="list-row" style={{ gridTemplateColumns: '1fr auto' }}>
            <div><div className="row-title">{w.name}</div><div className="row-meta">{w.kind === 'personal' ? 'Personal' : 'Business'} · {w.role}{w.allow_external_ai ? '' : ' · external AI off'}</div></div>
            {ws?.id === w.id ? <span className="badge accent">Current</span> : <button className="btn sm" onClick={() => setWorkspace(w.id)}>Switch</button>}
          </div>
        ))}
      </div>
      <form className="card card-pad" style={{ marginTop: 20 }} onSubmit={create}>
        <h2 className="section-title">New workspace</h2>
        <div className="row"><input className="input" placeholder="e.g. Rental properties LLC" value={name} onChange={(e) => setName(e.target.value)} required />
          <select className="select" style={{ width: 150 }} value={kind} onChange={(e) => setKind(e.target.value as any)}><option value="business">Business</option><option value="personal">Personal</option></select>
          <button className="btn primary">Create</button></div>
        <div className="faint" style={{ fontSize: 12.5, marginTop: 8 }}>Shared workspaces with roles (owner, editor, viewer) are supported by the data model; inviting people is Phase 3.</div>
      </form>
    </div>
  );
}
