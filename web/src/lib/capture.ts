import { useSyncExternalStore } from 'react';
import type { Sent } from '../components/Filing';

/**
 * Pages and files added on Scan that the server has not confirmed yet.
 * They wait in the workspace they were added to, so switching or opening another screen loses nothing,
 * and they never change workspace unless the person moves them. In memory only: signing out or closing the tab drops them.
 * A session that runs out keeps them for the same person; anyone else signing in drops them.
 */
export interface Page { id: string; blob: Blob; url: string; name: string }
export interface Capture {
  pages: Page[]; busy: boolean; err: string;
  /** What was last sent. It stays until the server confirms it, so a failed upload can be sent again as it was. */
  draft: { files: File[]; combine: boolean } | null;
  sent: Sent[] | null;
  /** Files the server will never take (wrong type, empty, too large), with the reason. Sending them again would not help. */
  refused: string[];
}
const NONE: Capture = { pages: [], busy: false, err: '', draft: null, sent: null, refused: [] };

let all: ReadonlyMap<string, Capture> = new Map();
const listeners = new Set<() => void>();
const put = (next: Map<string, Capture>) => { all = next; listeners.forEach((f) => f()); };
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

export const captureIn = (ws: string) => all.get(ws) ?? NONE;
export function setCapture(ws: string, change: Partial<Capture> | ((c: Capture) => Partial<Capture>)) {
  const now = captureIn(ws);
  put(new Map(all).set(ws, { ...now, ...(typeof change === 'function' ? change(now) : change) }));
}
export const useCaptures = () => useSyncExternalStore(subscribe, () => all);

/** What is still waiting in a workspace. Something being uploaded right now is not waiting. */
export function waiting(c: Capture | undefined) {
  if (!c || c.busy) return { pages: 0, files: 0 };
  return { pages: c.pages.length, files: c.err && c.draft && !c.draft.combine ? c.draft.files.length : 0 };
}

/** Moves what is waiting in one workspace to another, after anything already there. */
export function moveCapture(from: string, to: string) {
  const a = captureIn(from), b = captureIn(to);
  if (a.busy || b.busy) return;
  const files = [b, a].flatMap((c) => (waiting(c).files ? c.draft!.files : []));
  const pages = [...b.pages, ...a.pages];
  const moved: Capture = { ...NONE, pages, ...(files.length ? { draft: { files, combine: false }, err: a.err || b.err } : {}) };
  put(new Map(all).set(from, NONE).set(to, moved));
}

let owner: string | null = null;
export function captureFor(user: string) {
  if (owner && owner !== user) dropCaptures();
  owner = user;
}

function dropCaptures() {
  all.forEach((c) => c.pages.forEach((p) => URL.revokeObjectURL(p.url)));
  put(new Map());
}
