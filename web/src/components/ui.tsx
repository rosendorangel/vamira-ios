import { Link } from 'react-router';
import type { Doc } from '../api';
import { I } from '../icons';

export const STATUS: Record<Doc['status'], { label: string; cls: string }> = {
  processing: { label: 'Processing', cls: 'info' },
  needs_review: { label: 'Needs review', cls: 'warn' },
  filed: { label: 'Filed', cls: 'ok' },
  failed: { label: 'Failed', cls: 'danger' },
};

export function StatusBadge({ status }: { status: Doc['status'] }) {
  const s = STATUS[status];
  return <span className={`badge ${s.cls}`}><span className={`dot ${status === 'processing' ? 'pulse' : ''}`} />{s.label}</span>;
}

export function Confidence({ value }: { value: number | null }) {
  if (value === null || value === undefined) return null;
  const pct = Math.round(value * 100);
  return <span className="conf" title="AI classification confidence"><span className="conf-bar"><span style={{ width: `${pct}%` }} /></span><span className="num muted">{pct}%</span></span>;
}

export function Simulated({ show, label = 'Simulated AI' }: { show: boolean; label?: string }) {
  if (!show) return null;
  return <span className="sim" title="No LLM provider is configured. A deterministic rule-based engine is producing these results.">◌ {label}</span>;
}

const extOf = (d: Doc) => (d.filename ?? d.originalFilename).split('.').pop()?.slice(0, 4).toUpperCase() ?? 'DOC';
export const fmtDate = (s: string | null | undefined) => (s ? new Date(s + (s.length === 10 ? 'T00:00:00' : '')).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '—');
export const relTime = (s: string) => {
  const diff = (Date.now() - new Date(s).getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return new Date(s).toLocaleDateString();
};
export const daysUntil = (d: string) => Math.round((new Date(d + 'T00:00:00').getTime() - new Date(new Date().toDateString()).getTime()) / 86400000);

export function DocRow({ d, to }: { d: Doc; to?: string }) {
  return (
    <Link to={to ?? `/documents/${d.id}`} className="list-row">
      <div className="doc-icon">{extOf(d)}</div>
      <div style={{ minWidth: 0 }}>
        <div className="row-title">{d.status === 'processing' ? d.originalFilename : d.title ?? d.originalFilename}</div>
        <div className="row-meta">
          {d.status === 'processing' ? 'Reading, classifying and filing…' : [d.category, d.issuer, fmtDate(d.docDate)].filter(Boolean).join(' · ')}
        </div>
      </div>
      <div className="row" style={{ gap: 10 }}>
        {d.status === 'filed' ? <Confidence value={d.confidence} /> : <StatusBadge status={d.status} />}
      </div>
    </Link>
  );
}

export function Empty({ icon, title, children }: { icon?: keyof typeof I; title: string; children?: React.ReactNode }) {
  const Icon = I[icon ?? 'docs'];
  return <div className="empty"><Icon width={26} height={26} /><h3>{title}</h3><div>{children}</div></div>;
}

export function DateChip({ date }: { date: string }) {
  const d = new Date(date + 'T00:00:00');
  return <div className="date-chip"><div className="m">{d.toLocaleString(undefined, { month: 'short' })}</div><div className="d num">{d.getDate()}</div></div>;
}

/** The Vamira mark: a postmark-round evergreen stamp with the V knocked out. */
export function BrandMark({ size = 26 }: { size?: number }) {
  return (
    <svg className="brand-mark" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="32" fill="#1f5f4f" />
      <path d="M17 20h7.5L32 40.5 39.5 20H47L35.5 46h-7z" fill="#fff" />
    </svg>
  );
}
