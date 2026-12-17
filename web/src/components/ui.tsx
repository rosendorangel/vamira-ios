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

/** The Vamira mark ("Marked page"): an evergreen disc with a bookmark ribbon cut in.
 *  Below 48 px it uses the small-size cut (wider ribbon, deeper notch) so the fork stays visible. */
const MARK_MAIN = 'M135.2 8.22A120 120 0 1 0 180.8 20.24L180.8 176L158 143.44L135.2 176Z';
const MARK_SMALL = 'M126.8 8.01A120 120 0 1 0 189.2 24.78L189.2 180L158 125.96L126.8 180Z';
export function BrandMark({ size = 26 }: { size?: number }) {
  return (
    <svg className="brand-mark" width={size} height={size} viewBox="0 0 256 256" aria-hidden="true">
      <path d={size <= 48 ? MARK_SMALL : MARK_MAIN} />
    </svg>
  );
}
