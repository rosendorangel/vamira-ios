import { useState } from 'react';
import { Link } from 'react-router';
import { usePoll, useResource } from '../state';
import { dateReasons, fieldLabel, fieldValue, plural, reviewReasons } from '../lib/format';
import { findQuote, sourceOf, standing } from '../lib/source';
import { StatusBadge } from './ui';
import { ErrorState, SkeletonList } from './states';
import { I } from '../icons';

/** The original page of the chosen document, beside the list. Choosing a value shows where it was read. */
export function Proof({ wsId, id }: { wsId: string; id: string }) {
  const base = `/api/workspaces/${wsId}/documents/${id}`;
  const { data: d, error, reload } = useResource(base);
  usePoll(reload, d?.document.status === 'processing');
  const [at, setAt] = useState<{ field: string; page: number; quote: string | null; how: string | null } | null>(null);
  if (!d) return <aside className="card proof" aria-label="Preview">{error ? <div className="card-pad"><ErrorState what="this preview" error={error} onRetry={reload} /></div> : <SkeletonList rows={4} label="Loading the preview" />}</aside>;
  const doc = d.document, title = doc.title ?? doc.originalFilename;
  // Until something is chosen, a document waiting for review opens at the value in doubt.
  const doubt = !at && doc.status === 'needs_review' && d.fields.find((f: any) => standing(f, d.deadlines) === 'Not confirmed');
  const shown = at ?? (doubt ? { field: doubt.id, ...sourceOf(doubt, d.pages), how: 'Not confirmed' } : null);
  const page = shown?.page ?? 1;
  const originals = d.files.filter((f: any) => f.kind === 'original' || f.kind === 'original_page');
  const image = originals.every((f: any) => f.mime_type.startsWith('image/')) && (originals.find((f: any) => (f.page_no ?? 1) === page) ?? originals[0]);
  const text: string = d.pages.find((p: any) => p.page_no === page)?.text ?? '';
  const hit = findQuote(text, shown?.quote);
  const reasons = doc.status === 'needs_review' ? [...dateReasons(doc.reviewReasons), ...reviewReasons(doc.reviewReasons)] : [];
  return (
    <aside className="card proof" aria-label={`Preview of ${title}`}>
      <div className="proof-head">
        <div className="row between"><StatusBadge status={doc.status} /><span className="faint">Page {page} of {doc.pageCount}</span></div>
        <h2 className="proof-title">{title}</h2>
        {reasons.length > 0 && <p className="proof-reason">{reasons[0]}{reasons.length > 1 && ` And ${plural(reasons.length - 1, 'more check')}.`}</p>}
        <Link className="btn primary block" to={`/documents/${id}${shown ? `?page=${shown.page}` : ''}`} state={shown ? { quote: shown.quote, check: !shown.quote } : undefined}>{doc.status === 'needs_review' ? 'Review details' : 'Open document'}</Link>
      </div>
      {d.fields.length > 0 && <ul className="proof-fields">{d.fields.slice(0, 5).map((f: any) => {
        const s = sourceOf(f, d.pages), how = standing(f, d.deadlines);
        return <li key={f.id}><button type="button" className="field-pick" aria-pressed={shown?.field === f.id} onClick={() => setAt({ field: f.id, ...s, how })}><span className="k">{fieldLabel(f.key)}</span><span className="v">{fieldValue(f)}{how && <small className={how === 'Not confirmed' ? 'warn' : ''}>{how}</small>}</span><span className="where">{s.quote ? `p.${s.page}` : <><I.alert width={13} height={13} aria-hidden="true" />Check</>}</span></button></li>;
      })}</ul>}
      {at && <p className="proof-say" role="status">{at.quote ? <>{at.how ? `${at.how}. Page ${at.page} says` : `Read on page ${at.page}`}: <q>{at.quote}</q></> : `Vamira can't point to the words for this. Check it on the original.`}</p>}
      <div className="proof-page" tabIndex={0} role="group" aria-label={`Page ${page}`}>
        {image ? <img key={image.id} src={`${base}/files/${image.id}`} alt={`Original page ${page}`} />
          : <div className="proof-text">{!text ? 'No text on this page yet.' : hit ? <>{text.slice(0, hit[0])}<mark className="source-mark">{text.slice(hit[0], hit[1])}</mark>{text.slice(hit[1])}</> : text}</div>}
      </div>
    </aside>
  );
}
