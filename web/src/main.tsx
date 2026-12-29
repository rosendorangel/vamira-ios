import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes } from 'react-router';
import '@fontsource-variable/bricolage-grotesque/opsz.css';
import './styles.css';
import { AppProvider, applyTheme, useApp } from './state';
import { Empty, ErrorState } from './components/states';
import { BrandMark } from './components/Logo';
import { PageHead } from './components/ui';
import Layout from './components/Layout';
import Auth from './pages/Auth';
import Home from './pages/Home';
import Inbox from './pages/Inbox';
import Scan from './pages/Scan';
import Documents from './pages/Documents';
import DocumentDetail from './pages/DocumentDetail';
import Assistant from './pages/Assistant';
import Tasks from './pages/Tasks';
import Activity from './pages/Activity';
import Insights from './pages/Insights';
import Workspaces from './pages/Workspaces';
import Settings from './pages/Settings';

function Gate() {
  const { user, loading, ws, bootError, refresh } = useApp();
  if (loading) return <main className="boot"><BrandMark size={40} /><p className="muted" role="status">Opening Vamira…</p></main>;
  // An unreachable server must not look like being signed out.
  if (bootError && !user) return <main className="boot"><BrandMark size={40} /><h1 className="sr-only">Vamira</h1><ErrorState what="Vamira" error={bootError} onRetry={() => void refresh()} /></main>;
  if (!user || !ws) return <Auth />;
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home key={ws.id} />} />
        <Route path="inbox" element={<Inbox key={ws.id} />} />
        <Route path="scan" element={<Scan key={ws.id} />} />
        <Route path="documents" element={<Documents key={ws.id} />} />
        <Route path="documents/:id" element={<DocumentDetail key={ws.id} />} />
        <Route path="assistant" element={<Assistant key={ws.id} />} />
        <Route path="tasks" element={<Tasks key={ws.id} />} />
        <Route path="activity" element={<Activity key={ws.id} />} />
        <Route path="insights" element={<Insights />} />
        <Route path="workspaces" element={<Workspaces />} />
        <Route path="settings" element={<Settings key={ws.id} />} />
        <Route path="*" element={<div className="page narrow"><PageHead title="Page not found" /><div className="card"><Empty icon="search" title="There's nothing at this address" action={<Link className="btn primary" to="/">Go to Home</Link>}>The link may be old, or the page may have moved.</Empty></div></div>} />
      </Route>
    </Routes>
  );
}

applyTheme();
createRoot(document.getElementById('root')!).render(
  // No transitions: a workspace switch and the address it clears must reach the screen together.
  <StrictMode><BrowserRouter useTransitions={false}><AppProvider><Gate /></AppProvider></BrowserRouter></StrictMode>,
);
