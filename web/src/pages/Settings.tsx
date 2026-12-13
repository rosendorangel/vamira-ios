import { useEffect, useState } from 'react';
import { api } from '../api';
import { useApp } from '../state';
import { I } from '../icons';

function CalendarFeed() {
  const { toast, ws } = useApp();
  const [enabled, setEnabled] = useState(false);
  const [legacy, setLegacy] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const feed = `/api/calendar/feed?workspace=${ws!.id}`;
  useEffect(() => { setUrl(null); void api.get(feed).then((r) => { setEnabled(r.enabled); setLegacy(r.legacyAllWorkspaces); }); }, [feed]);
  const create = async () => { const r = await api.post(feed); setUrl(r.url); setEnabled(true); };
  const off = async () => { await api.del(feed); setUrl(null); setEnabled(false); toast('Calendar link turned off'); };
  const offLegacy = async () => { await api.del(`${feed}&legacy=1`); setLegacy(false); toast('Old combined calendar link turned off'); };
  const webcal = url?.replace(/^https?:/, 'webcal:');
  const copy = async () => { await navigator.clipboard.writeText(url!); toast('Link copied'); };
  return (
    <section className="card card-pad">
      <h2 className="section-title">{ws!.name} deadlines in your calendar</h2>
      <div className="muted" style={{ marginBottom: 10 }}>Subscribe once and every confirmed expiry, renewal and payment in <b>{ws!.name}</b> shows up in your calendar, with reminders a week and a day before. Each workspace has its own link, so personal and business dates stay apart. Dates waiting for your confirmation are left out.</div>
      {legacy && <div className="review-banner" style={{ marginBottom: 10 }}><b>An older link shows every workspace in one calendar.</b> <span className="muted">Turn it off and subscribe to each workspace separately.</span> <button className="btn sm" style={{ marginLeft: 6 }} onClick={offLegacy}>Turn off old link</button></div>}
      {url ? (
        <div className="stack">
          <div className="mono" style={{ padding: 10, background: 'var(--surface-2)', borderRadius: 8, wordBreak: 'break-all', fontSize: 12.5 }}>{url}</div>
          <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
            <a className="btn primary" href={webcal}>Add to Apple Calendar</a>
            <button className="btn" onClick={copy}><I.link width={15} />Copy link</button>
            <button className="btn ghost" onClick={off}>Turn off</button>
          </div>
          <div className="faint" style={{ fontSize: 12.5 }}>Keep this link private: anyone with it can see your deadline titles. Your calendar app must be able to reach this server (for example over Tailscale). Shown once; make a new link if you lose it.</div>
        </div>
      ) : (
        <div className="row" style={{ gap: 8 }}>
          <button className="btn primary" onClick={create}>{enabled ? 'Make a new link' : 'Create calendar link'}</button>
          {enabled && <><span className="faint" style={{ fontSize: 12.5 }}>A link is active. A new one replaces it.</span><button className="btn ghost" onClick={off}>Turn off</button></>}
        </div>
      )}
    </section>
  );
}

export default function Settings() {
  const { ws, user, system, refresh, toast } = useApp();
  const [prefs, setPrefs] = useState<any[]>([]);
  const [tmpl, setTmpl] = useState(ws!.naming_template);
  const [mfa, setMfa] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [code, setCode] = useState('');
  const [sessions, setSessions] = useState<any[]>([]);
  const isOwner = ws!.role === 'owner';
  const loadPrefs = () => api.get(`/api/workspaces/${ws!.id}/preferences`).then((r) => setPrefs(r.preferences));
  useEffect(() => { void loadPrefs(); void api.get('/api/auth/sessions').then((r) => setSessions(r.sessions)); }, [ws]); // eslint-disable-line

  const save = async (b: any, msg = 'Saved') => { try { await api.patch(`/api/workspaces/${ws!.id}`, b); await refresh(); toast(msg); } catch (e: any) { toast(e.message); } };
  const sample = tmpl.replace('{date}', '2026-04-01').replace('{issuer}', 'Harborlight-Mutual').replace('{type}', 'Insurance-policy').replace('{description}', 'Homeowners-declarations') + '.pdf';

  return (
    <div className="page" style={{ maxWidth: 820 }}>
      <div className="page-head"><div><h1>Settings</h1><div className="sub">{ws!.name} workspace and your account.</div></div></div>
      <div className="stack">
        <section className="card card-pad">
          <h2 className="section-title">AI processing & privacy</h2>
          <div className="kv" style={{ gridTemplateColumns: '170px 1fr' }}>
            <div className="k">Provider</div><div>{system?.ai.simulated ? <><b>Rule-based engine</b> <span className="sim">Simulated AI</span><div className="faint" style={{ fontSize: 12.5 }}>Set GEMINI_API_KEY on the server to enable Gemini.</div></> : <><b>{system?.ai.provider}</b> · <span className="mono">{system?.ai.model}</span></>}</div>
            <div className="k">OCR</div><div>{system?.ocr.engine} · document images never leave the server for OCR</div>
            <div className="k">Search embeddings</div><div className="mono">{system?.embeddings.model}</div>
            <div className="k">Redaction</div><div>{system?.redactBeforeExternalAi ? 'SSNs, card and account numbers are masked before text goes to an external AI' : 'Off'}</div>
            <div className="k">Model training</div><div>Your documents are not used to train models by Vamira. Check your AI provider's API data terms.</div>
          </div>
          <label className="row" style={{ marginTop: 14, gap: 10, cursor: isOwner ? 'pointer' : 'default' }}>
            <input type="checkbox" disabled={!isOwner} checked={ws!.allow_external_ai} onChange={(e) => save({ allowExternalAi: e.target.checked }, e.target.checked ? 'External AI allowed for this workspace' : 'This workspace now stays fully local')} />
            <span>Allow external AI for <b>{ws!.name}</b><div className="faint" style={{ fontSize: 12.5 }}>When off, this workspace uses only local OCR and the rule-based engine. Nothing is sent to an AI provider.</div></span>
          </label>
        </section>

        <section className="card card-pad">
          <h2 className="section-title">File naming</h2>
          <div className="row"><input className="input mono" value={tmpl} onChange={(e) => setTmpl(e.target.value)} disabled={!isOwner} /><button className="btn" disabled={!isOwner} onClick={() => save({ namingTemplate: tmpl })}>Save</button></div>
          <div className="faint" style={{ fontSize: 12.5, marginTop: 6 }}>Tokens: {'{date} {issuer} {type} {description}'} · Example: <span className="mono">{sample}</span></div>
        </section>

        <section className="card card-pad">
          <h2 className="section-title">What Vamira has learned</h2>
          {prefs.length ? prefs.map((p) => (
            <div key={p.id} className="row" style={{ justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
              <span>Documents from <b>{p.match_key}</b> go to <b>{p.value.category}</b> <span className="faint">· used {p.hits}×</span></span>
              <button className="btn ghost sm" onClick={async () => { await api.del(`/api/workspaces/${ws!.id}/preferences/${p.id}`); void loadPrefs(); toast('Forgotten'); }}>Forget</button>
            </div>
          )) : <div className="muted">When you correct a category, Vamira remembers it for that sender in this workspace. Those preferences appear here, and you can remove them.</div>}
        </section>

        <CalendarFeed />

        {navigator.userAgent.includes('VamiraApp') && (
          <section className="card card-pad">
            <h2 className="section-title">iPhone app</h2>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span className="muted">Connected to <span className="mono">{location.host}</span></span>
              <a className="btn" href="capacitor://localhost/?change=1">Switch server</a>
            </div>
          </section>
        )}

        <section className="card card-pad">
          <h2 className="section-title">Security</h2>
          {user!.mfaEnabled ? <div className="row"><I.shield width={16} /><span>Two-step verification is <b>on</b>.</span></div> : mfa ? (
            <div className="stack">
              <div>Add this key to your authenticator app (1Password, Google Authenticator, Authy…), then enter the 6-digit code.</div>
              <div className="mono" style={{ padding: 10, background: 'var(--surface-2)', borderRadius: 8, wordBreak: 'break-all' }}>{mfa.secret}</div>
              <a className="faint" style={{ fontSize: 12 }} href={mfa.otpauthUrl}>Open in authenticator app</a>
              <div className="row"><input className="input num" style={{ width: 140 }} inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" />
                <button className="btn primary" onClick={async () => { try { await api.post('/api/auth/mfa/confirm', { code }); await refresh(); setMfa(null); toast('Two-step verification enabled'); } catch (e: any) { toast(e.message); } }}>Verify</button></div>
            </div>
          ) : <button className="btn" onClick={async () => setMfa(await api.post('/api/auth/mfa/enroll'))}>Turn on two-step verification</button>}
          <div className="faint" style={{ fontSize: 12.5, marginTop: 10 }}>Biometric unlock (Face ID / fingerprint) comes with the native mobile apps.</div>
          <h2 className="section-title" style={{ marginTop: 18 }}>Active sessions</h2>
          {sessions.map((s, i) => <div key={i} className="row" style={{ justifyContent: 'space-between', fontSize: 13, padding: '3px 0' }}><span className="muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 480 }}>{s.user_agent || 'Unknown device'}</span><span>{s.current ? <span className="badge accent">This device</span> : new Date(s.last_seen_at).toLocaleDateString()}</span></div>)}
        </section>

        <section className="card card-pad">
          <h2 className="section-title">Your data</h2>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            {isOwner && <a className="btn" href={`/api/workspaces/${ws!.id}/export`}><I.download width={15} />Export metadata (JSON)</a>}
            <button className="btn" onClick={async () => { await api.post('/api/auth/logout'); location.href = '/'; }}>Sign out</button>
          </div>
          <div className="faint" style={{ fontSize: 12.5, marginTop: 8 }}>Original files can be downloaded from each document. A single-archive export with originals and folders is planned.</div>
        </section>
      </div>
    </div>
  );
}
