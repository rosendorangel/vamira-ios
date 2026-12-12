import { useState } from 'react';
import { api } from '../api';
import { useApp } from '../state';
import { BrandMark } from '../components/ui';

export default function Auth() {
  const { refresh, mfaPending } = useApp();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [form, setForm] = useState({ email: '', password: '', name: '', code: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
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

  return (
    <div className="auth-wrap">
      <form className="auth-card card card-pad" onSubmit={submit} style={{ padding: 28 }}>
        <div className="brand" style={{ padding: 0 }}><BrandMark />Vamira</div>
        <h1>{mfaPending ? 'Two-step verification' : mode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
        <p className="muted" style={{ marginTop: 0 }}>
          {mfaPending ? 'Enter the 6-digit code from your authenticator app.' : 'Capture a document. Vamira handles the filing.'}
        </p>
        {mfaPending ? (
          <div className="field"><label className="label" htmlFor="code">Verification code</label>
            <input id="code" className="input num" inputMode="numeric" autoComplete="one-time-code" value={form.code} onChange={set('code')} autoFocus /></div>
        ) : (
          <>
            {mode === 'register' && <div className="field"><label className="label" htmlFor="name">Name</label><input id="name" className="input" value={form.name} onChange={set('name')} autoComplete="name" /></div>}
            <div className="field"><label className="label" htmlFor="email">Email</label><input id="email" className="input" type="email" value={form.email} onChange={set('email')} autoComplete="email" required /></div>
            <div className="field"><label className="label" htmlFor="pw">Password</label>
              <input id="pw" className="input" type="password" value={form.password} onChange={set('password')} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={mode === 'register' ? 10 : undefined} />
              {mode === 'register' && <div className="faint" style={{ fontSize: 12, marginTop: 4 }}>At least 10 characters.</div>}
            </div>
          </>
        )}
        {err && <p className="error-text">{err}</p>}
        <button className="btn primary" style={{ width: '100%', height: 38 }} disabled={busy}>{busy ? 'Please wait…' : mfaPending ? 'Verify' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
        {!mfaPending && (
          <p className="muted" style={{ textAlign: 'center', marginBottom: 0 }}>
            {mode === 'login' ? 'New to Vamira? ' : 'Already have an account? '}
            <a href="#" style={{ color: 'var(--accent)' }} onClick={(e) => { e.preventDefault(); setMode(mode === 'login' ? 'register' : 'login'); setErr(''); }}>{mode === 'login' ? 'Create an account' : 'Sign in'}</a>
          </p>
        )}
      </form>
    </div>
  );
}
