import { useEffect, useState } from 'react';
import { api } from '../api';
import { useApp } from '../state';
import { relTime } from '../components/ui';

export default function Activity() {
  const { ws } = useApp();
  const [a, setA] = useState<any>(null);
  useEffect(() => { void api.get(`/api/workspaces/${ws!.id}/activity`).then(setA); }, [ws]);
  if (!a) return <div className="page" />;
  const totalCost = a.aiUsage.reduce((n: number, u: any) => n + Number(u.cost_usd || 0), 0);
  return (
    <div className="page">
      <div className="page-head"><div><h1>Activity</h1><div className="sub">Audit trail and AI processing for {ws!.name}.</div></div></div>
      <div className="stat-row" style={{ marginTop: 0, marginBottom: 20 }}>
        <div className="card stat"><div className="v num">{a.classification.ai_runs}</div><div className="k">AI classifications</div></div>
        <div className="card stat"><div className="v num">{a.classification.category_corrections}</div><div className="k">Category corrections by you</div></div>
        <div className="card stat"><div className="v num">{a.classification.ai_runs ? `${Math.round(100 - (100 * a.classification.category_corrections) / a.classification.ai_runs)}%` : '—'}</div><div className="k">Accepted without correction</div></div>
        <div className="card stat"><div className="v num">${totalCost.toFixed(4)}</div><div className="k">Estimated AI cost</div></div>
      </div>
      <h2 className="section-title">AI usage</h2>
      <div className="card" style={{ overflowX: 'auto', marginBottom: 22 }}>
        <table className="table"><thead><tr><th>Operation</th><th>Provider</th><th>Model</th><th className="num">Calls</th><th className="num">Tokens in / out</th><th className="num">Avg latency</th><th className="num">Cost</th></tr></thead>
          <tbody>{a.aiUsage.map((u: any, i: number) => <tr key={i}><td>{u.operation}</td><td>{u.provider === 'offline' ? 'Rule-based (simulated)' : u.provider}</td><td className="mono">{u.model}</td><td className="num">{u.calls}</td><td className="num">{u.input_tokens} / {u.output_tokens}</td><td className="num">{u.avg_latency_ms} ms</td><td className="num">${Number(u.cost_usd).toFixed(4)}</td></tr>)}
            {!a.aiUsage.length && <tr><td colSpan={7} className="muted">No AI calls yet.</td></tr>}</tbody></table>
      </div>
      <h2 className="section-title">Audit log</h2>
      <div className="card" style={{ overflowX: 'auto' }}>
        <table className="table"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Target</th></tr></thead>
          <tbody>{a.audit.map((e: any, i: number) => <tr key={i}><td className="muted">{relTime(e.created_at)}</td><td>{e.user_name ?? 'System'}</td><td className="mono">{e.action}</td><td className="mono faint">{e.target_id?.slice(0, 8) ?? ''}</td></tr>)}</tbody></table>
      </div>
    </div>
  );
}
