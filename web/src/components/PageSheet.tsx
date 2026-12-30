import { useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Dialog } from './Dialog';
import { I } from '../icons';

/** One page, as large as the screen allows. The iPhone app has no pinch to zoom, so a tap or the button makes it bigger. */
export function PageSheet({ title, src, alt, note, onPrev, onNext, onClose, children }: { title: string; src: string; alt: string; note?: ReactNode; onPrev?: () => void; onNext?: () => void; onClose: () => void; children?: ReactNode }) {
  const [big, setBig] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  /** The spot that was tapped, as a share of the page, so it stays in view when the page grows. */
  const at = useRef({ x: 0.5, y: 0 });
  useLayoutEffect(() => {
    const el = stage.current!;
    el.scrollTo(big ? { left: at.current.x * el.scrollWidth - el.clientWidth / 2, top: at.current.y * el.scrollHeight - el.clientHeight / 2 } : { left: 0, top: 0 });
  }, [big, src]);
  const tap = (e: MouseEvent<HTMLImageElement>) => { const r = e.currentTarget.getBoundingClientRect(); at.current = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; setBig(!big); };
  return (
    <Dialog title={title} full onClose={onClose}>
      {note}
      <div className={`sheet-stage ${big ? 'big' : ''}`} ref={stage} tabIndex={0} role="group" aria-label={alt}><img src={src} alt={alt} onClick={tap} /></div>
      <div className="sheet-bar">
        {(onPrev || onNext) && <><button type="button" className="btn icon" disabled={!onPrev} onClick={onPrev} aria-label="Previous page"><I.left aria-hidden="true" /></button><button type="button" className="btn icon" disabled={!onNext} onClick={onNext} aria-label="Next page"><I.right aria-hidden="true" /></button></>}
        <button type="button" className="btn" aria-pressed={big} onClick={() => { at.current = { x: 0.5, y: 0 }; setBig(!big); }}>{big ? 'Fit page' : 'Zoom in'}</button>
        {children}
      </div>
    </Dialog>
  );
}
