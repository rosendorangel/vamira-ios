import { useEffect, useRef } from 'react';
import type { Doc } from '../api';
import { fmtDate, plural } from '../lib/format';

export interface Folder { id: string; slug: string; name: string; count: number }

/** Folder colours repeat the website's: they group kinds of paper and never stand for a workspace. */
const TONES: Record<string, string> = { insurance: 'coral', medical: 'coral', legal: 'coral', receipts: 'amber', expenses: 'amber', warranties: 'amber' };
export const tone = (slug: string) => `tone-${TONES[slug] ?? 'blue'}`;

const BACK = 'M0 18A14 14 0 0 1 14 4H172C180 4 183 8 187 14L193 23C197 29 200 32 208 32H306A14 14 0 0 1 320 46V210A14 14 0 0 1 306 224H14A14 14 0 0 1 0 210Z';
const FRONT = 'M0 14A14 14 0 0 1 14 0H306A14 14 0 0 1 320 14V154A14 14 0 0 1 306 168H14A14 14 0 0 1 0 154Z';
const LIP = 'M0 14A14 14 0 0 1 14 0H306A14 14 0 0 1 320 14V18A14 14 0 0 0 306 4H14A14 14 0 0 0 0 18Z';
export const FolderGlyph = ({ slug }: { slug: string }) => <svg className={`folder-glyph ${tone(slug)}`} viewBox="0 0 320 224" aria-hidden="true"><path className="f-front" d={BACK} /></svg>;

/** The folder drawing itself. */
export function FolderFace({ name, count, paper, top }: { name: string; count?: number; paper: boolean; top?: Doc | null }) {
  return (
    <span className="folder-in">
      <svg className="folder-back" viewBox="0 0 320 224" preserveAspectRatio="none" aria-hidden="true"><path className="f-back" d={BACK} /></svg>
      {paper && <span className="folder-clip" aria-hidden="true"><span className="folder-sheet">{top && <><b>{top.title ?? top.originalFilename}</b><i>{top.docDate ? fmtDate(top.docDate) : top.issuer}</i></>}</span></span>}
      <span className="folder-front"><svg viewBox="0 0 320 168" preserveAspectRatio="none" aria-hidden="true"><path className="f-front" d={FRONT} /><path className="f-lip" d={LIP} /></svg></span>
      <span className="folder-label"><b>{name}</b>{count !== undefined && <span className="num">{count}<span className="sr-only"> {plural(count, 'document').replace(/^\d+ /, '')}</span></span>}</span>
    </span>
  );
}

/**
 * The website's folders, small, above the list. Choosing one filters the list; choosing it again shows everything.
 * Where the category index is on screen, the index is the control for keyboards and screen readers and the shelf is a pointer shortcut to it.
 */
export function Shelf({ folders, value, top, onPick, mirrored }: { folders: Folder[]; value: string; top?: Doc | null; onPick: (id: string) => void; mirrored: boolean }) {
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = row.current, on = el?.querySelector<HTMLElement>('.is-open');
    if (el && on) el.scrollTo({ left: on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2 });
  }, [value, folders.length]);
  return (
    <div className="shelf" ref={row} role="group" aria-label="Folders" aria-hidden={mirrored || undefined}>
      {folders.map((f) => {
        const open = f.id === value;
        return (
          <button key={f.id} type="button" tabIndex={mirrored ? -1 : undefined} className={`folder ${tone(f.slug)} ${open ? 'is-open' : ''}`} aria-pressed={open} onClick={() => onPick(open ? '' : f.id)}>
            <FolderFace name={f.name} count={f.count} paper={f.count > 0} top={open ? top : null} />
          </button>
        );
      })}
    </div>
  );
}

/** The same folders as a plain list. */
export function FolderIndex({ folders, total, value, onPick }: { folders: Folder[]; total: number; value: string; onPick: (id: string) => void }) {
  const item = (id: string, name: string, count: number, slug?: string) => (
    <li key={id || 'all'}><button type="button" className="index-item" aria-pressed={value === id} onClick={() => onPick(id)}>
      {slug ? <FolderGlyph slug={slug} /> : <span className="folder-glyph" />}<span className="index-name">{name}</span><span className="num">{count}<span className="sr-only"> {count === 1 ? 'document' : 'documents'}</span></span>
    </button></li>
  );
  return <nav className="folder-index" aria-label="Folders"><ul>{item('', 'All documents', total)}{folders.map((f) => item(f.id, f.name, f.count, f.slug))}</ul></nav>;
}
