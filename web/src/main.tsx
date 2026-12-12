import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router';
import '@fontsource-variable/bricolage-grotesque/opsz.css';
import './styles.css';
import { AppProvider, useApp, useTheme } from './state';
import Layout from './components/Layout';
import Auth from './pages/Auth';
import Home from './pages/Home';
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
  const { user, loading, ws } = useApp();
  useTheme();
  if (loading) return null;
  if (!user || !ws) return <Auth />;
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home key={ws.id} />} />
        <Route path="scan" element={<Scan key={ws.id} />} />
        <Route path="documents" element={<Documents key={ws.id} />} />
        <Route path="documents/:id" element={<DocumentDetail key={ws.id} />} />
        <Route path="assistant" element={<Assistant key={ws.id} />} />
        <Route path="tasks" element={<Tasks key={ws.id} />} />
        <Route path="activity" element={<Activity key={ws.id} />} />
        <Route path="insights" element={<Insights />} />
        <Route path="workspaces" element={<Workspaces />} />
        <Route path="settings" element={<Settings key={ws.id} />} />
      </Route>
    </Routes>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><BrowserRouter><AppProvider><Gate /></AppProvider></BrowserRouter></StrictMode>,
);
