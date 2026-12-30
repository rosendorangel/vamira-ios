import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { I } from '../icons';

/** Native modal dialog: the browser supplies the focus trap, Escape and focus return. */
export function Dialog({ title, onClose, children, sheet, full }: { title: string; onClose: () => void; children: ReactNode; sheet?: boolean; full?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  // Layout effect: close() must run while the dialog is still in the page, or the browser cannot hand focus back to the opener.
  useLayoutEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} className={`dialog ${sheet ? 'sheet' : ''} ${full ? 'full' : ''}`} aria-labelledby={id}
      onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="dialog-body">
        <div className="dialog-head"><h2 id={id}>{title}</h2><button className="btn ghost icon" onClick={onClose} aria-label="Close"><I.x width={18} aria-hidden="true" /></button></div>
        {children}
      </div>
    </dialog>
  );
}

/** Asks before a destructive action. With `typed`, the word must be typed to unlock the button. */
export function ConfirmDialog({ title, body, action, typed, onConfirm, onClose }: { title: string; body: ReactNode; action: string; typed?: string; onConfirm: () => Promise<void> | void; onClose: () => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const id = useId();
  return (
    <Dialog title={title} onClose={onClose}>
      <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { await onConfirm(); } finally { setBusy(false); } }}>
        <div className="muted">{body}</div>
        {typed && <div className="field" style={{ marginTop: 16 }}><label className="label" htmlFor={id}>Type {typed} to confirm</label><input id={id} className="input" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" autoCapitalize="characters" /></div>}
        <div className="dialog-actions"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn danger-solid" disabled={busy || (!!typed && text !== typed)}>{action}</button></div>
      </form>
    </Dialog>
  );
}
