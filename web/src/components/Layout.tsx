import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, useNavigationType } from 'react-router';
import { api } from '../api';
import { useApp, useTheme } from '../state';
import { I } from '../icons';
import { BrandMark, Logo } from './Logo';
import { Dialog } from './Dialog';
import { dropPlace } from '../lib/place';
import { forgetCaptures } from '../lib/capture';

type Item = { to: string; label: string; icon: keyof typeof I; planned?: boolean };
/** The daily jobs. */
const PRIMARY: Item[] = [
  { to: '/', label: 'Home', icon: 'home' }, { to: '/inbox', label: 'Inbox', icon: 'inbox' }, { to: '/scan', label: 'Scan', icon: 'scan' }, { to: '/documents', label: 'Documents', icon: 'docs' },
  { to: '/assistant', label: 'AI Assistant', icon: 'spark' }, { to: '/tasks', label: 'Tasks & Reminders', icon: 'check' },
];
/** Looked at now and then. On phones these live behind the menu button. */
const SECONDARY: Item[] = [
  { to: '/activity', label: 'Activity', icon: 'activity' }, { to: '/insights', label: 'Insights', icon: 'chart', planned: true },
  { to: '/workspaces', label: 'Workspaces', icon: 'layers' }, { to: '/settings', label: 'Settings', icon: 'settings' },
];

/** How far the finger moves before it counts as a slide and not a tap, and how fast a flick is (px per ms). */
const SLOP = 6, FLICK = 0.25;

/** Slides the indicator under the finger. Nothing switches until the finger lifts, so going back cancels. `at` is 0 for the left name, 1 for the right one. */
function useSlide(at: 0 | 1, onPick: (to: 0 | 1) => void) {
  const [pos, setPos] = useState<number | null>(null);
  const drag = useRef<{ id: number; x: number; width: number; moved: boolean; trail: { x: number; t: number }[] } | null>(null);
  const ended = useRef(-Infinity);
  const where = (x: number) => { const d = drag.current!; return Math.min(1, Math.max(0, at + (x - d.x) / d.width)); };
  const stop = () => { drag.current = null; setPos(null); };
  return {
    pos,
    handlers: {
      onPointerDown: (e: PointerEvent<HTMLElement>) => {
        if (!e.isPrimary || e.button !== 0) return;
        drag.current = { id: e.pointerId, x: e.clientX, width: e.currentTarget.offsetWidth / 2, moved: false, trail: [{ x: e.clientX, t: e.timeStamp }] };
      },
      onPointerMove: (e: PointerEvent<HTMLElement>) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        if (!d.moved) {
          if (Math.abs(e.clientX - d.x) < SLOP) return;
          d.moved = true;
          e.currentTarget.setPointerCapture(e.pointerId);
        }
        d.trail = [...d.trail.filter((q) => e.timeStamp - q.t < 100), { x: e.clientX, t: e.timeStamp }];
        setPos(where(e.clientX));
      },
      onPointerUp: (e: PointerEvent<HTMLElement>) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        if (d.moved) {
          // Speed over the last tenth of a second, so a finger that rested before lifting is not a flick.
          const [first] = d.trail.filter((q) => e.timeStamp - q.t < 100);
          const speed = first ? (e.clientX - first.x) / Math.max(16, e.timeStamp - first.t) : 0;
          const to = Math.abs(speed) > FLICK ? (speed > 0 ? 1 : 0) : where(e.clientX) > 0.5 ? 1 : 0;
          ended.current = e.timeStamp;
          if (to !== at) onPick(to);
        }
        stop();
      },
      onPointerCancel: stop,
      // Lifting the finger also sends a click to the name underneath. The slide has already decided.
      onClickCapture: (e: MouseEvent) => { if (e.detail > 0 && e.timeStamp - ended.current < 250) { e.preventDefault(); e.stopPropagation(); } },
    },
  };
}

export function WorkspaceSwitch() {
  const { workspaces, ws, setWorkspace } = useApp();
  const { pathname, search } = useLocation();
  const nav = useNavigate();
  const change = (id: string) => {
    setWorkspace(id);
    // An open document, a search or a filter belongs to the workspace being left. Nothing of it may carry over.
    if (/^\/documents\/./.test(pathname)) nav('/documents'); else if (search) nav(pathname, { replace: true });
  };
  // One of each kind, the usual case: both stay visible. More than that needs a list.
  const pair = workspaces.length === 2 && workspaces[0].kind !== workspaces[1].kind ? [...workspaces].sort((a) => (a.kind === 'personal' ? -1 : 1)) : null;
  const slide = useSlide(ws?.kind === 'business' ? 1 : 0, (to) => pair && change(pair[to].id));
  if (pair) return (
    <div className={`ws-wrap ws-pair ${ws?.kind === 'business' ? 'business' : ''} ${slide.pos !== null ? 'sliding' : ''}`} role="group" aria-label="Workspace" {...slide.handlers}>
      <span className="ws-glide" aria-hidden="true" style={slide.pos === null ? undefined : { transform: `translateX(${slide.pos * 100}%)`, backgroundColor: `color-mix(in srgb, var(--business) ${slide.pos * 100}%, var(--personal))` }} />
      {pair.map((w) => <button key={w.id} type="button" aria-pressed={w.id === ws?.id} title={w.name} onClick={() => w.id !== ws?.id && change(w.id)}><span>{w.name}</span>{w.name.toLowerCase() !== w.kind && <span className="sr-only"> ({w.kind === 'personal' ? 'Personal' : 'Business'})</span>}</button>)}
    </div>
  );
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
    // The way back to a spot in the library only makes sense while moving between the library and its documents.
    if (!pathname.startsWith('/documents')) dropPlace();
    if (how !== 'POP') window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [pathname, how]);
  const signOut = async () => { try { await api.post('/api/auth/logout'); await forgetCaptures(); location.href = '/'; } catch (e: any) { toast(`Couldn't sign out. ${e.message}`); } };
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
          <nav aria-label="More"><NavItems items={[PRIMARY[1], ...SECONDARY]} onClick={() => setMenu(false)} /></nav>
          <div className="nav-sep" />
          <button className="nav-item" onClick={toggle}><ThemeIcon aria-hidden="true" />Switch to {other} mode</button>
          <button className="nav-item" onClick={signOut}><I.signout aria-hidden="true" />Sign out</button>
          <div className="menu-foot"><div>{user?.name} · {user?.email}</div>{ai && <div>{ai}</div>}</div>
        </Dialog>
      )}
    </div>
  );
}
