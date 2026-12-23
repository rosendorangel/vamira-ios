import { useState } from 'react';
import { Link } from 'react-router';
import { useApp, useResource } from '../state';
import { PageHead } from '../components/ui';
import { Empty, ErrorState, SkeletonList } from '../components/states';
import { actionLabel, relTime } from '../lib/format';

export default function Activity() {
  const { ws } = useApp();
  const [all, setAll] = useState(false);
  const { data: a, error, reload } = useResource(`/api/workspaces/${ws!.id}/activity`);
  const head = <PageHead title="Activity" sub={`Who did what in ${ws!.name}, and what the AI processed.`} />;
  if (!a) return <div className="page">{head}{error ? <ErrorState what="activity" error={error} onRetry={reload} /> : <SkeletonList rows={6} label="Loading activity" />}</div>;
  // Repeats in a row ("Asked the assistant" ×22) become one line, so uploads and edits stay findable. Document events are never merged across documents.
  const events: any[] = [];
  for (const e of a.audit) {
    const last = events[events.length - 1];
    const same = last && last.action === e.action && last.user_name === e.user_name && (e.target_type !== 'document' || last.target_id === e.target_id);
    if (same) last.count++; else events.push({ ...e, count: 1 });
  }
  const totalCost = a.aiUsage.reduce((n: number, u: any) => n + Number(u.cost_usd || 0), 0);
  return (
    <div className="page">
      {head}
      <h2 className="section-title">Audit log</h2>
      <div className="card list">
        {events.length ? events.slice(0, all ? undefined : 15).map((e, i) => (
          <div key={i} className="audit-row">
            <div className="row-main"><div>{actionLabel(e.action)}{e.count > 1 && <span className="muted"> · {e.count} times</span>}</div><div className="row-meta">{e.user_name ?? 'System'}</div></div>
            {e.target_type === 'document' && e.target_id && e.action !== 'document.delete_permanent' && <Link className="link" to={`/documents/${e.target_id}`} aria-label={`Open the document: ${actionLabel(e.action)}, ${relTime(e.created_at)}`}>Open</Link>}
            <time className="faint nowrap" dateTime={e.created_at} title={new Date(e.created_at).toLocaleString()}>{relTime(e.created_at)}</time>
          </div>)) : <Empty icon="activity" title="No activity yet">Uploads, edits and questions are recorded here.</Empty>}
      </div>
      {!all && events.length > 15 && <button className="btn section-gap" onClick={() => setAll(true)}>Show {events.length - 15} more</button>}
      <h2 className="section-title section-gap">How the AI is doing</h2>
      <div className="stat-row">
        <div className="card stat"><div className="v num">{a.classification.ai_runs}</div><div className="k">AI classifications</div></div>
        <div className="card stat"><div className="v num">{a.classification.category_corrections}</div><div className="k">Category corrections by you</div></div>
        <div className="card stat"><div className="v num">{a.classification.ai_runs ? `${Math.round(100 - (100 * a.classification.category_corrections) / a.classification.ai_runs)}%` : '—'}</div><div className="k">Accepted without correction</div></div>
        <div className="card stat"><div className="v num">${totalCost.toFixed(4)}</div><div className="k">Estimated AI cost</div></div>
      </div>
      <h2 className="section-title section-gap">AI usage</h2>
      <div className="card table-scroll" tabIndex={0} role="region" aria-label="AI usage table">
        <table className="table"><thead><tr><th>Operation</th><th>Provider</th><th>Model</th><th className="num">Calls</th><th className="num">Tokens in / out</th><th className="num">Avg latency</th><th className="num">Cost</th></tr></thead>
          <tbody>{a.aiUsage.map((u: any, i: number) => <tr key={i}><td>{u.operation}</td><td>{u.provider === 'offline' ? 'Rule-based (simulated)' : u.provider}</td><td className="mono">{u.model}</td><td className="num">{u.calls}</td><td className="num">{u.input_tokens} / {u.output_tokens}</td><td className="num">{u.avg_latency_ms} ms</td><td className="num">${Number(u.cost_usd).toFixed(4)}</td></tr>)}
            {!a.aiUsage.length && <tr><td colSpan={7} className="muted">No AI calls yet.</td></tr>}</tbody></table>
      </div>
    </div>
  );
}
