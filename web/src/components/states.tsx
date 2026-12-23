import type { ReactNode } from 'react';
import { ApiError } from '../api';
import { I } from '../icons';

/**
 * Loading, error and empty are three different facts and must never look alike.
 * "You're all caught up" may only appear after the server said so.
 */

export function SkeletonList({ rows = 4, label = 'Loading' }: { rows?: number; label?: string }) {
  return (
    <div className="card list" role="status">
      <span className="sr-only">{label}…</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="list-row" aria-hidden="true">
          <span className="skeleton sk-icon" />
          <span className="sk-lines"><span className="skeleton" style={{ width: `${62 - (i % 3) * 12}%` }} /><span className="skeleton thin" style={{ width: `${44 - (i % 2) * 10}%` }} /></span>
        </div>
      ))}
    </div>
  );
}

export function ErrorState({ what, error, onRetry, children }: { what: string; error?: Error | null; onRetry?: () => void; children?: ReactNode }) {
  const offline = error && !(error instanceof ApiError);
  return (
    <div className="card state error" role="alert">
      <I.alert width={24} height={24} aria-hidden="true" />
      <div>
        <p className="state-title">Couldn't load {what}</p>
        <p>{offline ? "Vamira can't reach your server. Check your connection." : `${error?.message ?? 'Something went wrong'}. Your documents are not affected.`}</p>
        <div className="row wrap">{onRetry && <button className="btn" onClick={onRetry}><I.refresh width={15} aria-hidden="true" />Try again</button>}{children}</div>
      </div>
    </div>
  );
}

/** A refresh failed while older data is still on screen: keep the data, say it may be old. */
export function StaleNotice({ onRetry }: { onRetry: () => void }) {
  return <div className="notice warn" role="status"><I.alert width={16} aria-hidden="true" /><span>Couldn't refresh. What you see may be out of date.</span><button className="btn sm" onClick={onRetry}>Try again</button></div>;
}

export function Empty({ icon, title, children, action }: { icon?: keyof typeof I; title: string; children?: ReactNode; action?: ReactNode }) {
  const Icon = I[icon ?? 'docs'];
  return <div className="empty"><Icon width={24} height={24} aria-hidden="true" /><p className="state-title">{title}</p>{children && <div>{children}</div>}{action && <div className="empty-action">{action}</div>}</div>;
}
