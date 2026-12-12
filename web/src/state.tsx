import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, type Workspace } from './api';

interface User { id: string; email: string; name: string; mfaEnabled: boolean }
interface Ctx {
  user: User | null; workspaces: Workspace[]; ws: Workspace | null; loading: boolean; mfaPending: boolean;
  setWorkspace(id: string): void; refresh(): Promise<void>; toast(msg: string): void;
  system: any;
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
  const [mfaPending, setMfaPending] = useState(false);
  const [toastMsg, setToast] = useState<string | null>(null);
  const [system, setSystem] = useState<any>(null);

  const refresh = useCallback(async () => {
    const me = await api.get('/api/auth/me').catch(() => ({ user: null }));
    setUser(me.user); setMfaPending(!!me.mfaPending); setWorkspaces(me.workspaces ?? []);
    if (me.user) setSystem(await api.get('/api/system').catch(() => null));
    setLoading(false);
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const ws = workspaces.find((w) => w.id === wsId) ?? workspaces.find((w) => w.kind === 'personal') ?? workspaces[0] ?? null;
  const setWorkspace = (id: string) => { localStorage.setItem('vamira.ws', id); setWsId(id); };
  const toast = (m: string) => { setToast(m); window.setTimeout(() => setToast(null), 2600); };

  return (
    <AppCtx.Provider value={{ user, workspaces, ws, loading, mfaPending, setWorkspace, refresh, toast, system }}>
      {children}
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
    </AppCtx.Provider>
  );
}

/** Poll while a condition holds (used for documents that are still processing). */
export function usePoll(fn: () => void, active: boolean, ms = 2000) {
  useEffect(() => { if (!active) return; const t = setInterval(fn, ms); return () => clearInterval(t); }, [active, fn, ms]);
}

export function useTheme() {
  const [theme, setTheme] = useState<string>(() => localStorage.getItem('vamira.theme') ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('vamira.theme', theme); }, [theme]);
  return [theme, () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))] as const;
}
