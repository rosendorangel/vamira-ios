import { useEffect, useId, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { Doc } from '../api';
import { I } from '../icons';
import { daysUntil, dueLabel, fmtDate, kindLabel } from '../lib/format';

export const STATUS: Record<Doc['status'], { label: string; cls: string }> = {
  processing: { label: 'Processing', cls: 'info' },
  needs_review: { label: 'Needs review', cls: 'warn' },
  filed: { label: 'Filed', cls: 'ok' },
  failed: { label: 'Failed', cls: 'danger' },
};

/** Page title, subtitle and actions. Also names the browser tab. */
export function PageHead({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  usePageTitle(title);
  return <div className="page-head"><div className="page-head-text"><h1>{title}</h1>{sub && <div className="sub">{sub}</div>}</div>{children && <div className="actions">{children}</div>}</div>;
}
export function usePageTitle(title: string) {
  useEffect(() => { document.title = `${title} · Vamira`; }, [title]);
}

/** A labelled form control. The render function receives the ids that tie label, hint and control together. */
export function Field({ label, hint, className = '', children }: { label: string; hint?: ReactNode; className?: string; children: (p: { id: string; 'aria-describedby'?: string }) => ReactNode }) {
  const id = useId();
  return <div className={`field ${className}`}><label className="label" htmlFor={id}>{label}</label>{children({ id, 'aria-describedby': hint ? `${id}-hint` : undefined })}{hint && <div className="hint" id={`${id}-hint`}>{hint}</div>}</div>;
}

/** One choice out of a few. `aria-pressed` carries the state, so it is not colour alone. */
export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string; icon?: keyof typeof I }[]; onChange: (v: T) => void }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => { const Icon = o.icon && I[o.icon]; return <button key={o.value} type="button" className={value === o.value ? 'on' : ''} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>{Icon && <Icon width={15} height={15} aria-hidden="true" />}{o.label}</button>; })}
    </div>
  );
}

export function StatusBadge({ status }: { status: Doc['status'] }) {
  const s = STATUS[status];
  return <span className={`badge ${s.cls}`}><span className={`dot ${status === 'processing' ? 'pulse' : ''}`} />{s.label}</span>;
}

export function Confidence({ value }: { value: number | null }) {
  if (value === null || value === undefined) return null;
  const pct = Math.round(value * 100);
  return <span className="conf" title="How sure Vamira is about the type and category"><span className="conf-bar" aria-hidden="true"><span style={{ width: `${pct}%` }} /></span><span className="num muted">{pct}% <span className="conf-word">sure</span></span></span>;
}

export function Simulated({ show, label = 'Simulated AI' }: { show: boolean; label?: string }) {
  if (!show) return null;
  return <span className="sim" title="No LLM provider is configured. A deterministic rule-based engine is producing these results.">{label}</span>;
}

const extOf = (d: Doc) => (d.filename ?? d.originalFilename).split('.').pop()?.slice(0, 4).toUpperCase() ?? 'DOC';

export function DocRow({ d, to }: { d: Doc; to?: string }) {
  return (
    <Link to={to ?? `/documents/${d.id}`} className="list-row">
      <div className="doc-icon" aria-hidden="true">{extOf(d)}</div>
      <div className="row-main">
        <div className="row-title">{d.status === 'processing' ? d.originalFilename : d.title ?? d.originalFilename}</div>
        <div className="row-meta">
          {d.status === 'processing' ? 'Reading, classifying and filing…' : [d.issuer, d.category, d.docDate && fmtDate(d.docDate)].filter(Boolean).join(' · ')}
        </div>
      </div>
      <div className={`row-side ${d.status === 'filed' ? 'optional' : ''}`}>
        {d.status === 'filed' ? <Confidence value={d.confidence} /> : <StatusBadge status={d.status} />}
      </div>
    </Link>
  );
}

/** Postmark: an evergreen ring. Overdue turns red, a date awaiting confirmation is dashed; both are also said in words beside it. */
export function DateChip({ date, state }: { date: string; state?: 'overdue' | 'unconfirmed' }) {
  const d = new Date(date + 'T00:00:00');
  return <div className={`date-chip ${state ?? ''}`} aria-hidden="true"><div className="m">{d.toLocaleString(undefined, { month: 'short' })}</div><div className="d num">{d.getDate()}</div></div>;
}

export interface Deadline { id: string; documentId: string; title: string; kind: string; dueDate: string; description: string; source: string; status?: string; page?: number | null; uncertainty?: string | null }

/** One deadline, everywhere: which document, what happens and when. `children` holds the actions. */
export function DeadlineRow({ d, unreviewed, children }: { d: Deadline; unreviewed?: boolean; children?: ReactNode }) {
  const unconfirmed = d.status === 'unconfirmed';
  const overdue = !unconfirmed && daysUntil(d.dueDate) < 0;
  return (
    <div className={`deadline ${children ? 'with-actions' : ''}`}>
      <DateChip date={d.dueDate} state={unconfirmed ? 'unconfirmed' : overdue ? 'overdue' : undefined} />
      <div className="row-main">
        <Link className="row-title stretch" to={`/documents/${d.documentId}${d.page ? `?page=${d.page}` : ''}`}>{d.title}</Link>
        <div className="row-meta wrap">{kindLabel(d.kind)} · {unconfirmed ? fmtDate(d.dueDate) : <span className={overdue ? 'overdue-text' : ''}>{dueLabel(d.dueDate)}</span>}{!unconfirmed && d.source === 'inferred' ? ' · worked out, please check' : ''}</div>
        <div className="row-quote">{unconfirmed ? d.uncertainty ?? 'Check this date against the document.' : d.description}</div>
        {unreviewed && !unconfirmed && <div className="row-quote warn-text">You haven't reviewed this document yet</div>}
      </div>
      {children && <div className="deadline-actions">{children}</div>}
    </div>
  );
}

/** "Page in the V": a V that is also a pocket, with a page standing in it.
 *  At 48 px and below it uses the small-size cut (wider gap) so the page stays separate from the V. */
const MARK_MAIN = { v: 'M4 66H62L128 184 194 66H252L160 240H96Z', page: 'M76 16H156L180 40V66L128 160 76 66Z' };
const MARK_SMALL = { v: 'M4 64H58L128 190 198 64H252L162 244H94Z', page: 'M80 12H152L176 36V64L128 150 80 64Z' };
export function BrandMark({ size = 26 }: { size?: number }) {
  const mark = size <= 48 ? MARK_SMALL : MARK_MAIN;
  return (
    <svg className="brand-mark" width={size} height={size} viewBox="0 0 256 256" aria-hidden="true">
      <path className="brand-mark__v" d={mark.v} />
      <path className="brand-mark__page" d={mark.page} />
    </svg>
  );
}
