import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { api, ApiError, type ChatAnswer, type Workspace } from './api';
import { captureFor } from './lib/capture';
import { dropPlace } from './lib/place';
import { matchStatusBar } from './lib/shell';
import { I } from './icons';

interface User { id: string; email: string; name: string; mfaEnabled: boolean }
export interface Turn { role: 'user' | 'assistant'; content: string; answer?: ChatAnswer; failed?: boolean }
interface ToastAction { label: string; run: () => void }
interface Ctx {
  user: User | null; workspaces: Workspace[]; ws: Workspace | null; loading: boolean; mfaPending: boolean;
  /** Set when the server could not be reached at start-up. This is not the same as being signed out. */
  bootError: Error | null;
  setWorkspace(id: string): void; refresh(): Promise<void>; toast(msg: string, action?: ToastAction): void;
  system: any;
  /** The conversation outlives the Assistant page, so opening a source and coming back keeps it. It belongs to one workspace and is cleared on every switch. */
  chat: { turns: Turn[]; setTurns: React.Dispatch<React.SetStateAction<Turn[]>>; busy: boolean; setBusy(b: boolean): void; epoch: React.RefObject<number>; lastSource: React.RefObject<string | null> };
}
const AppCtx = createContext<Ctx>(null as any);
export const useApp = () => useContext(AppCtx);

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  // A ?ws= link (from a calendar event or a shared link) selects that workspace once.
  const [wsId, setWsId] = useState<string | null>(() => {
    const fromUrl = new URLSearchParams(location.search).get('ws');
    if (fromUrl) localStorage.setItem('vamira.ws', fromUrl);
    return fromUrl ?? localStorage.getItem('vamira.ws');
  });
  const [loading, setLoading] = useState(true);
  const [bootError, setBootError] = useState<Error | null>(null);
  const [mfaPending, setMfaPending] = useState(false);
  const [toastMsg, setToast] = useState<{ msg: string; action?: ToastAction } | null>(null);
  const toastTimer = useRef(0);
  const [system, setSystem] = useState<any>(null);

  const [turns, setTurns] = useState<Turn[]>([]);
  const [chatBusy, setChatBusy] = useState(false);
  const epoch = useRef(0);
  const lastSource = useRef<string | null>(null);
  /** Drops everything one workspace put on screen. A reply still on its way sees the new epoch and is thrown away. */
  const forget = useCallback(() => { epoch.current++; lastSource.current = null; setTurns([]); setChatBusy(false); setToast(null); dropPlace(); }, []);

  const refresh = useCallback(async () => {
    try {
      const me = await api.get('/api/auth/me');
      setBootError(null);
      setUser(me.user); setMfaPending(!!me.mfaPending); setWorkspaces(me.workspaces ?? []); if (me.user) captureFor(me.user.id); else forget();
      if (me.user) setSystem(await api.get('/api/system').catch(() => null));
    } catch (e: any) { setBootError(e); }
    setLoading(false);
  }, [forget]);
  useEffect(() => { void refresh(); }, [refresh]);
  // The server was asleep at start-up: try again as soon as the person returns, for example from turning on Tailscale.
  useEffect(() => { if (!bootError) return; const on = () => { if (!document.hidden) void refresh(); }; document.addEventListener('visibilitychange', on); return () => document.removeEventListener('visibilitychange', on); }, [bootError, refresh]);
  useEffect(() => { const on = () => void refresh(); window.addEventListener('vamira:signed-out', on); return () => window.removeEventListener('vamira:signed-out', on); }, [refresh]);

  const ws = workspaces.find((w) => w.id === wsId) ?? workspaces.find((w) => w.kind === 'personal') ?? workspaces[0] ?? null;
  const setWorkspace = (id: string) => { if (id !== ws?.id) forget(); localStorage.setItem('vamira.ws', id); setWsId(id); };
  const hideAfter = (ms: number) => { window.clearTimeout(toastTimer.current); toastTimer.current = window.setTimeout(() => setToast(null), ms); };
  const toast = (msg: string, action?: ToastAction) => { setToast({ msg, action }); hideAfter(action ? 8000 : 4000); };

  return (
    <AppCtx.Provider value={{ user, workspaces, ws, loading, bootError, mfaPending, setWorkspace, refresh, toast, system, chat: { turns, setTurns, busy: chatBusy, setBusy: setChatBusy, epoch, lastSource } }}>
      {children}
      {/* Always mounted, so screen readers announce every message. */}
      <div className="toast-region" role="status">
        {toastMsg && <div className="toast" onMouseEnter={() => window.clearTimeout(toastTimer.current)} onMouseLeave={() => hideAfter(3000)} onFocus={() => window.clearTimeout(toastTimer.current)}>
          <span>{toastMsg.msg}</span>
          {toastMsg.action && <button onClick={() => { toastMsg.action!.run(); setToast(null); }}>{toastMsg.action.label}</button>}
          <button className="x" aria-label="Dismiss message" onClick={() => setToast(null)}><I.x width={14} height={14} aria-hidden="true" /></button>
        </div>}
      </div>
    </AppCtx.Provider>
  );
}

/**
 * Loads one URL and keeps "loading", "failed" and "loaded" apart.
 * - `data` belongs to the current URL only. `previous` is the last answer for any URL (useful while filters change).
 * - A failed refresh keeps the data already on screen and sets `error`.
 */
export function useResource<T = any>(url: string) {
  const [state, setState] = useState<{ url: string; data: T | null; error: Error | null } | null>(null);
  const [previous, setPrevious] = useState<T | null>(null);
  const live = useRef(url);
  const seq = useRef({ sent: 0, applied: 0 });
  const reload = useCallback(async () => {
    const n = ++seq.current.sent;
    const isOld = () => live.current !== url || n < seq.current.applied;
    try {
      const data = await api.get<T>(url);
      if (isOld()) return;
      seq.current.applied = n; setState({ url, data, error: null }); setPrevious(data);
    } catch (e: any) {
      if (isOld()) return;
      seq.current.applied = n; setState((s) => ({ url, data: s?.url === url ? s.data : null, error: e }));
    }
  }, [url]);
  useEffect(() => { live.current = url; void reload(); }, [url, reload]);
  useReturn(reload);
  const now = state?.url === url ? state : null;
  return { data: now?.data ?? null, previous, error: now?.error ?? null, loading: !now, reload };
}
/** Runs when the person comes back after a while. A phone keeps the app frozen for days, and the iPhone app has no reload button. */
function useReturn(fn: () => void, away = 30_000) {
  useEffect(() => {
    let left = 0;
    const on = () => { if (document.hidden) left = Date.now(); else if (left && Date.now() - left > away) { left = 0; fn(); } };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [fn, away]);
}
export const isNotFound = (e: Error | null) => e instanceof ApiError && e.status === 404;

/** Follows a media query, for the few places where the layout changes what a control does. */
export function useMedia(q: string) {
  const [on, setOn] = useState(() => matchMedia(q).matches);
  useEffect(() => { const m = matchMedia(q); const f = () => setOn(m.matches); f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [q]);
  return on;
}

/** Poll while a condition holds (used for documents that are still processing). */
export function usePoll(fn: () => void, active: boolean, ms = 2000) {
  useEffect(() => { if (!active) return; const t = setInterval(fn, ms); return () => clearInterval(t); }, [active, fn, ms]);
}

const savedTheme = () => localStorage.getItem('vamira.theme') ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
/** Called before the first render, so a dark-theme user never sees a light flash. */
export const applyTheme = () => { const t = savedTheme(); document.documentElement.dataset.theme = t; matchStatusBar(t); };
export function useTheme() {
  const [theme, setTheme] = useState<string>(savedTheme);
  const toggle = () => { const t = theme === 'dark' ? 'light' : 'dark'; localStorage.setItem('vamira.theme', t); setTheme(t); applyTheme(); };
  return [theme, toggle] as const;
}
