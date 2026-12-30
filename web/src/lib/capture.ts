import { useSyncExternalStore } from 'react';
import type { Sent } from '../components/Filing';
import { clearKept, loadKept, saveKept, type Kept } from './keep';

/**
 * Pages and files added on Scan that the server has not confirmed yet.
 * They wait in the workspace they were added to, so switching or opening another screen loses nothing,
 * and they never change workspace unless the person moves them. A copy stays on this device until the server confirms them,
 * so closing the app loses nothing either. Signing out erases it.
 * A session that runs out keeps them for the same person; anyone else signing in drops them.
 */
export interface Page { id: string; blob: Blob; url: string; name: string; /** Whether the photo looks blurry. Not set until it was measured, null when it cannot be. */ blurry?: boolean | null }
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
  const now = captureIn(ws), next = { ...now, ...(typeof change === 'function' ? change(now) : change) };
  put(new Map(all).set(ws, next));
  if (next.pages !== now.pages || next.draft !== now.draft) keep(ws);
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
  keep(to, from); // the new home first: if the app closes in between, a page is there twice and never missing
}

let owner: string | null = null;
export function captureFor(user: string) {
  if (owner === user) return;
  if (owner) dropCaptures();
  owner = user;
  later(() => restore(user));
}

/** Signing out: nothing that was waiting stays on this device. */
export async function forgetCaptures() {
  owner = null; dirty.clear();
  dropCaptures();
  later(clearKept);
  await Promise.race([jobs, new Promise((r) => setTimeout(r, 3000))]); // a stuck browser store must not stop anyone from signing out
}

/** Whether the pages on screen are also stored on this device. Null until the first ones are. */
let stored: boolean | null = null;
export const useStored = () => useSyncExternalStore(subscribe, () => stored);
const setStored = (v: boolean) => { if (stored !== v) { stored = v; listeners.forEach((f) => f()); } };

/** Storage jobs run one after another, so an older state can never overwrite a newer one. */
let jobs: Promise<void> = Promise.resolve();
const later = (job: () => Promise<void>) => { jobs = jobs.then(job).catch(() => setStored(false)); };
const dirty = new Set<string>();
function keep(...ws: string[]) {
  ws.forEach((w) => dirty.add(w));
  later(async () => {
    for (const w of [...dirty]) {
      dirty.delete(w);
      if (!owner) return;
      const c = captureIn(w), files = c.draft && !c.draft.combine ? c.draft.files : [];
      await saveKept(owner, { ws: w, pages: c.pages, files: files.map((f) => ({ id: idOf(f), name: f.name, blob: f })) });
      if (c.pages.length || files.length) setStored(true);
    }
  });
}
const ids = new WeakMap<File, string>();
const idOf = (f: File) => { if (!ids.has(f)) ids.set(f, crypto.randomUUID()); return ids.get(f)!; };

/** Brings back what was waiting when the app was closed, before anything added since. */
async function restore(user: string) {
  const lists = await loadKept(user);
  if (owner !== user) return;
  const asFile = (k: Kept) => { const f = k.blob as File; ids.set(f, k.id); return f; };
  const next = new Map(all);
  for (const l of lists) {
    const c = next.get(l.ws) ?? NONE;
    next.set(l.ws, { ...c, pages: [...l.pages.map((p) => ({ ...p, url: URL.createObjectURL(p.blob) })), ...c.pages],
      ...(l.files.length && !c.draft ? { draft: { files: l.files.map(asFile), combine: false }, err: 'Vamira was closed before it was done.' } : {}) });
  }
  if (lists.length) { put(next); setStored(true); }
}

function dropCaptures() {
  all.forEach((c) => c.pages.forEach((p) => URL.revokeObjectURL(p.url)));
  put(new Map());
}
