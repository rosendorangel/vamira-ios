import { useState } from 'react';
import { api } from '../api';
import { useApp } from '../state';
import { Field, PageHead } from '../components/ui';

export default function Workspaces() {
  const { workspaces, ws, setWorkspace, refresh, toast } = useApp();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'personal' | 'business'>('business');
  const [err, setErr] = useState('');
  async function create(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    try {
      const r = await api.post('/api/workspaces', { name: name.trim(), kind });
      await refresh(); setWorkspace(r.id); setName(''); toast(`${name.trim()} created. You are now in it.`);
    } catch (e: any) { setErr(`Not created. ${e.message}`); }
  }
  return (
    <div className="page narrow">
      <PageHead title="Workspaces" sub="Each workspace is sealed off: search, the assistant and filing rules never cross between them." />
      <div className="card list">
        {workspaces.map((w) => (
          <div key={w.id} className="ws-row"><span className={`ws-dot ${w.kind === 'business' ? 'business' : ''}`} aria-hidden="true" />
            <div className="row-main"><div className="row-title">{w.name}</div><div className="row-meta">{w.kind === 'personal' ? 'Personal' : 'Business'} · {w.role}{w.allow_external_ai ? '' : ' · external AI off'}</div></div>
            {ws?.id === w.id ? <span className="badge accent">Current</span> : <button className="btn" onClick={() => { setWorkspace(w.id); toast(`Switched to ${w.name}`); }} aria-label={`Switch to ${w.name}`}>Switch</button>}
          </div>
        ))}
      </div>
      <form className="card card-pad section-gap" onSubmit={create}>
        <h2 className="section-title">New workspace</h2>
        <div className="form-row">
          <Field label="Name">{(p) => <input {...p} className="input" placeholder="e.g. Rental properties LLC" value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} />}</Field>
          <Field label="Kind">{(p) => <select {...p} className="select" value={kind} onChange={(e) => setKind(e.target.value as any)}><option value="business">Business</option><option value="personal">Personal</option></select>}</Field>
          <button className="btn primary">Create</button>
        </div>
        {err && <p className="error-text" role="alert">{err}</p>}
      </form>
    </div>
  );
}
