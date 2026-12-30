import { useState } from 'react';
import { api } from '../api';
import { useApp } from '../state';
import { Logo } from '../components/Logo';
import { Field, usePageTitle } from '../components/ui';
import { CONNECT_SCREEN, inApp } from '../lib/shell';

export default function Auth() {
  const { refresh, mfaPending } = useApp();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [form, setForm] = useState({ email: '', password: '', name: '', code: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      if (mfaPending) await api.post('/api/auth/mfa/verify', { code: form.code });
      else if (mode === 'register') await api.post('/api/auth/register', form);
      else await api.post('/api/auth/login', form);
      await refresh();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  const title = mfaPending ? 'Two-step verification' : mode === 'login' ? 'Welcome back' : 'Create your account';
  usePageTitle(title);
  return (
    <main className="auth-wrap">
      <form className="auth-card card card-pad" onSubmit={submit}>
        <div className="brand"><Logo height={36} /></div>
        <h1>{title}</h1>
        <p className="muted" style={{ marginTop: 0 }}>
          {mfaPending ? 'Enter the 6-digit code from your authenticator app.' : 'Capture a document. Vamira handles the filing.'}
        </p>
        {mfaPending ? (
          <Field label="Verification code">{(p) => <input {...p} className="input num" inputMode="numeric" autoComplete="one-time-code" value={form.code} onChange={set('code')} required autoFocus />}</Field>
        ) : (
          <>
            {mode === 'register' && <Field label="Name">{(p) => <input {...p} className="input" value={form.name} onChange={set('name')} autoComplete="name" />}</Field>}
            <Field label="Email">{(p) => <input {...p} className="input" type="email" value={form.email} onChange={set('email')} autoComplete="email" required />}</Field>
            <Field label="Password" hint={mode === 'register' ? 'At least 10 characters.' : undefined}>{(p) => <span className="pw-wrap"><input {...p} className="input" type={show ? 'text' : 'password'} value={form.password} onChange={set('password')} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={mode === 'register' ? 10 : undefined} />
              <button type="button" className="pw-toggle" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button></span>}</Field>
          </>
        )}
        {err && <p className="error-text" role="alert">{err}</p>}
        <button className="btn primary block" disabled={busy}>{busy ? 'Please wait…' : mfaPending ? 'Verify' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
        {!mfaPending && (
          <p className="muted" style={{ textAlign: 'center', marginBottom: 0 }}>
            {mode === 'login' ? 'New to Vamira? ' : 'Already have an account? '}
            <button type="button" className="link" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setErr(''); }}>{mode === 'login' ? 'Create an account' : 'Sign in'}</button>
          </p>
        )}
        {inApp && <p className="hint" style={{ textAlign: 'center', marginBottom: 0 }}>Connected to {location.host}. <a className="link" href={CONNECT_SCREEN}>Change</a></p>}
      </form>
    </main>
  );
}
