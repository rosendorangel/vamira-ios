import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, useNavigationType } from 'react-router';
import { api } from '../api';
import { useApp, useTheme } from '../state';
import { I } from '../icons';
import { BrandMark, Logo } from './Logo';
import { Dialog } from './Dialog';

type Item = { to: string; label: string; icon: keyof typeof I; planned?: boolean };
/** The daily jobs. */
const PRIMARY: Item[] = [
  { to: '/', label: 'Home', icon: 'home' }, { to: '/scan', label: 'Scan', icon: 'scan' }, { to: '/documents', label: 'Documents', icon: 'docs' },
  { to: '/assistant', label: 'AI Assistant', icon: 'spark' }, { to: '/tasks', label: 'Tasks & Reminders', icon: 'check' },
];
/** Looked at now and then. On phones these live behind the menu button. */
const SECONDARY: Item[] = [
  { to: '/activity', label: 'Activity', icon: 'activity' }, { to: '/insights', label: 'Insights', icon: 'chart', planned: true },
  { to: '/workspaces', label: 'Workspaces', icon: 'layers' }, { to: '/settings', label: 'Settings', icon: 'settings' },
];

export function WorkspaceSwitch() {
  const { workspaces, ws, setWorkspace } = useApp();
  const { pathname, search } = useLocation();
  const nav = useNavigate();
  const change = (id: string) => {
    setWorkspace(id);
    // An open document, a search or a filter belongs to the workspace being left. Nothing of it may carry over.
    if (/^\/documents\/./.test(pathname)) nav('/documents'); else if (search) nav(pathname, { replace: true });
  };
  return (
    <div className="ws-wrap">
      <span className={`ws-dot ${ws?.kind === 'business' ? 'business' : ''}`} aria-hidden="true" />
      <select className="select ws-switch" aria-label="Workspace" value={ws?.id ?? ''} onChange={(e) => change(e.target.value)}>
        {workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}{w.name.toLowerCase() === w.kind ? '' : ` · ${w.kind === 'personal' ? 'Personal' : 'Business'}`}</option>)}
      </select>
    </div>
  );
}

function NavItems({ items, onClick }: { items: Item[]; onClick?: () => void }) {
  return <>{items.map(({ to, label, icon, planned }) => {
    const Icon = I[icon];
    return <NavLink key={to} to={to} end={to === '/'} onClick={onClick} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}><Icon aria-hidden="true" />{label}{planned && <span className="nav-note">Planned</span>}</NavLink>;
  })}</>;
}

export default function Layout() {
  const { user, system, toast } = useApp();
  const [theme, toggle] = useTheme();
  const [menu, setMenu] = useState(false);
  const main = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  const how = useNavigationType();
  const last = useRef(pathname);
  // A new page starts at the top with focus on its content. Back and forward keep the browser's own scroll position.
  useEffect(() => {
    if (last.current === pathname) return;
    last.current = pathname;
    if (how !== 'POP') window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [pathname, how]);
  const signOut = async () => { try { await api.post('/api/auth/logout'); location.href = '/'; } catch (e: any) { toast(`Couldn't sign out. ${e.message}`); } };
  const other = theme === 'dark' ? 'light' : 'dark';
  const ThemeIcon = theme === 'dark' ? I.sun : I.moon;
  const ai = system && `AI: ${system.ai.simulated ? 'simulated (rule-based)' : `${system.ai.provider} · ${system.ai.model}`}`;

  return (
    <div className="shell">
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); main.current?.focus(); }}>Skip to content</a>
      <aside className="sidebar" aria-label="Sidebar">
        <div className="brand"><Logo /></div>
        <WorkspaceSwitch />
        <nav aria-label="Main"><NavItems items={PRIMARY} /><div className="nav-sep" /><NavItems items={SECONDARY} /></nav>
        <div className="sidebar-foot">
          <div className="row between">
            <span title={user?.email}>{user?.name}</span>
            <button className="btn ghost icon sm" onClick={toggle} aria-label={`Switch to ${other} mode`} title={`Switch to ${other} mode`}><ThemeIcon width={15} aria-hidden="true" /></button>
          </div>
          {ai && <div>{ai}</div>}
        </div>
      </aside>
      <header className="mobile-top">
        <div className="brand"><Logo height={28} /><BrandMark size={28} /></div>
        <WorkspaceSwitch />
        <button className="btn ghost icon" onClick={() => setMenu(true)} aria-label="Menu" aria-haspopup="dialog"><I.menu width={22} height={22} aria-hidden="true" /></button>
      </header>
      <main className="main" id="main" ref={main} tabIndex={-1}><Outlet /></main>
      <nav className="tabbar" aria-label="Main">
        <NavLink to="/" end className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}><I.home aria-hidden="true" />Home</NavLink>
        <NavLink to="/documents" className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}><I.docs aria-hidden="true" />Documents</NavLink>
        <NavLink to="/scan" className="tab tab-scan" aria-label="Scan a document"><span className="scan-disc"><I.camera width={22} height={22} aria-hidden="true" /></span>Scan</NavLink>
        <NavLink to="/assistant" className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}><I.spark aria-hidden="true" />Assistant</NavLink>
        <NavLink to="/tasks" className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}><I.check aria-hidden="true" />Tasks</NavLink>
      </nav>
      {menu && (
        <Dialog title="Menu" sheet onClose={() => setMenu(false)}>
          <nav aria-label="More"><NavItems items={SECONDARY} onClick={() => setMenu(false)} /></nav>
          <div className="nav-sep" />
          <button className="nav-item" onClick={toggle}><ThemeIcon aria-hidden="true" />Switch to {other} mode</button>
          <button className="nav-item" onClick={signOut}><I.signout aria-hidden="true" />Sign out</button>
          <div className="menu-foot"><div>{user?.name} · {user?.email}</div>{ai && <div>{ai}</div>}</div>
        </Dialog>
      )}
    </div>
  );
}
