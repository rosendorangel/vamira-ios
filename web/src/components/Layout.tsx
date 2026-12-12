import { NavLink, Outlet, useNavigate } from 'react-router';
import { useApp, useTheme } from '../state';
import { I } from '../icons';
import { BrandMark } from './ui';

const NAV: [string, string, keyof typeof I][] = [
  ['/', 'Home', 'home'], ['/scan', 'Scan', 'scan'], ['/documents', 'Documents', 'docs'], ['/assistant', 'AI Assistant', 'spark'],
  ['/activity', 'Activity', 'activity'], ['/tasks', 'Tasks & Reminders', 'check'], ['/insights', 'Financial Insights', 'chart'],
];

export function WorkspaceSwitch() {
  const { workspaces, ws, setWorkspace } = useApp();
  return (
    <div className="ws-wrap">
    <span className={`ws-dot ${ws?.kind === 'business' ? 'business' : ''}`} aria-hidden="true" />
    <select className="select ws-switch" aria-label="Workspace" value={ws?.id ?? ''} onChange={(e) => setWorkspace(e.target.value)}>
      {workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}{w.name.toLowerCase() === w.kind ? '' : ` · ${w.kind === 'personal' ? 'Personal' : 'Business'}`}</option>)}
    </select>
    </div>
  );
}

export default function Layout() {
  const { user, system } = useApp();
  const [theme, toggle] = useTheme();
  const nav = useNavigate();
  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><BrandMark />Vamira</div>
        <WorkspaceSwitch />
        {NAV.map(([to, label, icon]) => {
          const Icon = I[icon];
          return <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}><Icon />{label}</NavLink>;
        })}
        <div className="nav-sep" />
        <NavLink to="/workspaces" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}><I.layers />Workspaces</NavLink>
        <NavLink to="/settings" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}><I.settings />Settings</NavLink>
        <div className="sidebar-foot">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span title={user?.email}>{user?.name}</span>
            <button className="btn ghost icon sm" onClick={toggle} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}><I.moon width={15} /></button>
          </div>
          {system && <div style={{ marginTop: 6 }}>AI: {system.ai.simulated ? 'simulated (rule-based)' : `${system.ai.provider} · ${system.ai.model}`}</div>}
        </div>
      </aside>
      <main className="main">
        <div className="mobile-top"><div className="brand" style={{ padding: 0 }}><BrandMark />Vamira</div><div style={{ width: 190 }}><WorkspaceSwitch /></div></div>
        <Outlet />
      </main>
      <nav className="tabbar" aria-label="Primary">
        <NavLink to="/" end className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}><I.home />Home</NavLink>
        <NavLink to="/documents" className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}><I.docs />Documents</NavLink>
        <button className="tab-scan" style={{ border: 0 }} onClick={() => nav('/scan')} aria-label="Scan a document"><I.camera width={24} height={24} /></button>
        <NavLink to="/assistant" className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}><I.spark />Assistant</NavLink>
        <NavLink to="/tasks" className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}><I.check />Tasks</NavLink>
      </nav>
    </div>
  );
}
