import { useEffect, useState } from 'react';
import { api } from '../api';
import { useApp } from '../state';
import { Field, PageHead } from '../components/ui';
import { deviceLabel, fmtDate } from '../lib/format';
import { CONNECT_SCREEN, inApp } from '../lib/shell';
import { I } from '../icons';
import { Dialog } from '../components/Dialog';
import { forgetCaptures } from '../lib/capture';

function CalendarFeed() {
  const { toast, ws } = useApp();
  const [enabled, setEnabled] = useState(false);
  const [legacy, setLegacy] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const feed = `/api/calendar/feed?workspace=${ws!.id}`;
  useEffect(() => { setUrl(null); api.get(feed).then((r) => { setEnabled(r.enabled); setLegacy(r.legacyAllWorkspaces); }).catch(() => toast("Couldn't check your calendar link.")); }, [feed]);
  const guard = (fn: () => Promise<void>) => async () => { try { await fn(); } catch (e: any) { toast(`Not done. ${e.message}`); } };
  const create = guard(async () => { const r = await api.post(feed); setUrl(r.url); setEnabled(true); });
  const off = guard(async () => { await api.del(feed); setUrl(null); setEnabled(false); toast('Calendar link turned off'); });
  const offLegacy = guard(async () => { await api.del(`${feed}&legacy=1`); setLegacy(false); toast('Old combined calendar link turned off'); });
  const other = inApp ? '_blank' : undefined; // the app hands only new-window links to other apps
  const webcal = url?.replace(/^https?:/, 'webcal:');
  const copy = guard(async () => { await navigator.clipboard.writeText(url!); toast('Link copied'); });
  return (
    <section className="card card-pad">
      <h2 className="section-title">{ws!.name} deadlines in your calendar</h2>
      <div className="muted lead">Subscribe once and every confirmed expiry, renewal and payment in <b>{ws!.name}</b> shows up in your calendar, with reminders a week and a day before. Each workspace has its own link, so personal and business dates stay apart. Dates waiting for your confirmation are left out.</div>
      {legacy && <div className="review-banner"><b>An older link shows every workspace in one calendar.</b> <span className="muted">Turn it off and subscribe to each workspace separately.</span> <button className="btn sm" onClick={offLegacy}>Turn off old link</button></div>}
      {url ? (
        <div className="stack">
          <div className="mono well">{url}</div>
          <div className="row wrap">
            <a className="btn primary" href={webcal} target={other}>Add to Apple Calendar</a>
            <button className="btn" onClick={copy}><I.link width={15} aria-hidden="true" />Copy link</button>
            <button className="btn ghost" onClick={off}>Turn off</button>
          </div>
          <div className="hint">Keep this link private: anyone with it can see your deadline titles. Your calendar app must be able to reach this server (for example over Tailscale). Shown once; make a new link if you lose it.</div>
        </div>
      ) : (
        <div className="row wrap">
          <button className="btn" onClick={create}>{enabled ? 'Make a new link' : 'Create calendar link'}</button>
          {enabled && <><span className="hint">A link is active. A new one replaces it.</span><button className="btn ghost" onClick={off}>Turn off</button></>}
        </div>
      )}
    </section>
  );
}

function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const close = () => { setOpen(false); setPassword(''); setTyped(''); setErr(''); };
  const submit = async () => {
    setBusy(true); setErr('');
    try { await api.del('/api/auth/account', { password, confirm: typed }); await forgetCaptures(); location.href = '/'; }
    catch (e: any) { setErr(`Nothing was deleted. ${e.message}`); setBusy(false); }
  };
  return (
    <section className="card card-pad">
      <h2 className="section-title">Delete account</h2>
      <div className="muted lead">Deletes your account and every document, reminder and setting in all your workspaces. Download any originals you want to keep first.</div>
      <button className="btn danger" onClick={() => setOpen(true)}>Delete my account</button>
      {open && <Dialog title="Delete your account?" onClose={close}>
        <form className="stack" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <div className="muted">This covers <b>all your workspaces</b>, not only the one you have open. It cannot be undone. Copies can remain in backup files until those are deleted.</div>
          {err && <div className="notice danger" role="alert"><I.alert width={16} aria-hidden="true" /><span>{err}</span></div>}
          <Field label="Your password">{(p) => <input {...p} className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
          <Field label="Type DELETE to confirm">{(p) => <input {...p} className="input" autoComplete="off" autoCapitalize="characters" value={typed} onChange={(e) => setTyped(e.target.value)} />}</Field>
          <div className="dialog-actions"><button type="button" className="btn" onClick={close}>Cancel</button><button className="btn danger-solid" disabled={busy || !password || typed !== 'DELETE'}>Delete my account</button></div>
        </form>
      </Dialog>}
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
  const [failed, setFailed] = useState(false);
  const isOwner = ws!.role === 'owner';
  const loadPrefs = () => api.get(`/api/workspaces/${ws!.id}/preferences`).then((r) => setPrefs(r.preferences));
  useEffect(() => { loadPrefs().catch(() => setFailed(true)); api.get('/api/auth/sessions').then((r) => setSessions(r.sessions)).catch(() => setFailed(true)); }, [ws]); // eslint-disable-line

  const save = async (b: any, msg = 'Saved') => { try { await api.patch(`/api/workspaces/${ws!.id}`, b); await refresh(); toast(msg); } catch (e: any) { toast(e.message); } };
  const sample = tmpl.replace('{date}', '2026-04-01').replace('{issuer}', 'Harborlight-Mutual').replace('{type}', 'Insurance-policy').replace('{description}', 'Homeowners-declarations') + '.pdf';

  return (
    <div className="page narrow">
      <PageHead title="Settings" sub={`${ws!.name} workspace and your account.`} />
      {failed && <div className="notice warn" role="status"><I.alert width={16} aria-hidden="true" /><span>Some settings couldn't be loaded, so parts of this page may be incomplete.</span></div>}
      <div className="stack">
        <section className="card card-pad">
          <h2 className="section-title">AI processing & privacy</h2>
          <dl className="kv">
            <div className="kv-row"><dt className="k">Provider</dt><dd>{system?.ai.simulated ? <><b>Rule-based engine</b> <span className="sim">Simulated AI</span><div className="hint">Fixed rules read your documents. No AI service is connected.</div></> : <><b>{system?.ai.provider}</b> · <span className="mono">{system?.ai.model}</span></>}</dd></div>
            <div className="kv-row"><dt className="k">Reading photos</dt><dd>Document images never leave the server for text reading (OCR)</dd></div>
            <div className="kv-row"><dt className="k">Redaction</dt><dd>{system?.redactBeforeExternalAi ? 'SSNs, card and account numbers are masked before text goes to an external AI' : 'Off'}</dd></div>
            <div className="kv-row"><dt className="k">Model training</dt><dd>Your documents are not used to train models by Vamira. Check your AI provider's API data terms.</dd></div>
            <div className="kv-row"><dt className="k">Storage</dt><dd>{system ? (system.storage.encryptedAtRest ? 'Encrypted on your Vamira server' : 'On your Vamira server') : 'Unknown'}</dd></div>
          </dl>
          {system && <details className="tech"><summary>Technical details</summary>
            <p className="hint">Text reading: <span className="mono">{system.ocr.engine}</span>. Search model: <span className="mono">{system.embeddings.model}</span>.{system.ai.simulated && <> To connect Gemini, set <span className="mono">GEMINI_API_KEY</span> on the server.</>}</p></details>}
          <label className="check-row">
            <input type="checkbox" disabled={!isOwner} checked={ws!.allow_external_ai} onChange={(e) => save({ allowExternalAi: e.target.checked }, e.target.checked ? 'External AI allowed for this workspace' : 'This workspace now stays fully local')} />
            <span>Allow external AI for <b>{ws!.name}</b><div className="hint">When off, this workspace uses only local OCR and the rule-based engine. Nothing is sent to an AI provider.</div></span>
          </label>
        </section>

        <section className="card card-pad">
          <h2 className="section-title">File naming</h2>
          <form className="form-row" onSubmit={(e) => { e.preventDefault(); void save({ namingTemplate: tmpl }); }}>
            <Field label="Naming rule" hint={<>Use {'{date} {issuer} {type} {description}'}. Example: <span className="mono break">{sample}</span></>}>{(p) => <input {...p} className="input mono" value={tmpl} onChange={(e) => setTmpl(e.target.value)} disabled={!isOwner} />}</Field>
            <button className="btn" disabled={!isOwner || tmpl === ws!.naming_template}>Save</button>
          </form>
        </section>

        <section className="card card-pad">
          <h2 className="section-title">What Vamira has learned</h2>
          {prefs.length ? prefs.map((p) => (
            <div key={p.id} className="row between line-row">
              <span>Documents from <b>{p.match_key}</b> go to <b>{p.value.category}</b> <span className="faint">· used {p.hits}×</span></span>
              <button className="btn ghost" aria-label={`Forget the rule for ${p.match_key}`} onClick={async () => { try { await api.del(`/api/workspaces/${ws!.id}/preferences/${p.id}`); await loadPrefs(); toast('Forgotten'); } catch (e: any) { toast(`Not done. ${e.message}`); } }}>Forget</button>
            </div>
          )) : <div className="muted">When you correct a category, Vamira remembers it for that sender in this workspace. Those preferences appear here, and you can remove them.</div>}
        </section>

        <CalendarFeed />

        {inApp && (
          <section className="card card-pad">
            <h2 className="section-title">iPhone app</h2>
            <div className="row between wrap">
              <span className="muted">Connected to <span className="mono">{location.host}</span></span>
              <a className="btn" href={CONNECT_SCREEN}>Switch server</a>
            </div>
          </section>
        )}

        <section className="card card-pad">
          <h2 className="section-title">Security</h2>
          {user!.mfaEnabled ? <div className="row"><I.shield width={16} aria-hidden="true" /><span>Two-step verification is <b>on</b>.</span></div> : mfa ? (
            <div className="stack">
              <div>Add this key to your authenticator app (1Password, Google Authenticator, Authy…), then enter the 6-digit code.</div>
              <div className="mono well">{mfa.secret}</div>
              <a className="link" href={mfa.otpauthUrl} target={inApp ? '_blank' : undefined}>Open in authenticator app</a>
              <div className="form-row"><Field label="6-digit code">{(p) => <input {...p} className="input num" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} />}</Field>
                <button className="btn primary" onClick={async () => { try { await api.post('/api/auth/mfa/confirm', { code }); await refresh(); setMfa(null); toast('Two-step verification enabled'); } catch (e: any) { toast(e.message); } }}>Verify</button></div>
            </div>
          ) : <button className="btn" onClick={async () => { try { setMfa(await api.post('/api/auth/mfa/enroll')); } catch (e: any) { toast(`Not turned on. ${e.message}`); } }}>Turn on two-step verification</button>}
          <h2 className="section-title section-gap">Active sessions</h2>
          {sessions.map((s, i) => <div key={i} className="row between line-row"><span title={s.user_agent}>{deviceLabel(s.user_agent)}</span><span className="faint">{s.current ? <span className="badge accent">This device</span> : `Last used ${fmtDate(s.last_seen_at)}`}</span></div>)}
        </section>

        <section className="card card-pad">
          <h2 className="section-title">Send feedback</h2>
          <div className="muted lead">Tell us what was confusing, wrong or missing. This opens an email to the Vamira team. Nothing from your documents is added to it.</div>
          <div className="row wrap"><a className="btn" href="mailto:hello@vamira.app?subject=Vamira%20feedback">Email feedback</a><span className="hint mono">hello@vamira.app</span></div>
        </section>

        <section className="card card-pad">
          <h2 className="section-title">Your data</h2>
          <div className="row wrap">
            {isOwner && <a className="btn" href={`/api/workspaces/${ws!.id}/export`}><I.download width={15} aria-hidden="true" />Export metadata (JSON)</a>}
            <button className="btn" onClick={async () => { try { await api.post('/api/auth/logout'); await forgetCaptures(); location.href = '/'; } catch (e: any) { toast(`Couldn't sign out. ${e.message}`); } }}>Sign out</button>
          </div>
          <div className="hint">Original files can be downloaded from each document. A single-archive export with originals and folders is planned.</div>
        </section>

        <DeleteAccount />
      </div>
    </div>
  );
}
