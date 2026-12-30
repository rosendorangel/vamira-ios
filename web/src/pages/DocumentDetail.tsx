import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { api, ApiError, type ChatAnswer, type Doc, type SourceState } from '../api';
import { isNotFound, useApp, usePoll, useResource } from '../state';
import { Confidence, Field, Segmented, Simulated, StatusBadge, usePageTitle } from '../components/ui';
import { Empty, ErrorState, SkeletonList, StaleNotice } from '../components/states';
import { ConfirmDialog, Dialog } from '../components/Dialog';
import { PageSheet } from '../components/PageSheet';
import { canShareFiles, fetchFile, isIOS, shareFile } from '../lib/share';
import { findQuote, sourceOf, standing } from '../lib/source';
import { placeIn } from '../lib/place';
import { DEADLINE_KINDS, fieldLabel, fieldValue, fmtDate, kindLabel, plural, provLabel, relTime, reviewReasons } from '../lib/format';
import { AnswerBody } from './Assistant';
import { I } from '../icons';

type ShowPage = (page: number, quote?: string | null, check?: boolean) => void;

/** Keyed by document, so opening a related document starts clean instead of inheriting the last one's tab and edits. */
export default function DocumentDetail() {
  const { id } = useParams();
  return <Detail key={id} id={id!} />;
}

function Detail({ id }: { id: string }) {
  const [sp] = useSearchParams();
  const page = Number(sp.get('page') ?? 0);
  const source = (useLocation().state ?? null) as SourceState | null;
  const { ws, toast, chat } = useApp();
  const nav = useNavigate();
  const base = `/api/workspaces/${ws!.id}/documents/${id}`;
  const { data: d, error, reload: load } = useResource(base);
  const cats: any[] = useResource<{ categories: any[] }>(`/api/workspaces/${ws!.id}/categories`).data?.categories ?? [];
  const queue = useResource<{ documents: Doc[] }>(`/api/workspaces/${ws!.id}/documents?status=needs_review`);
  const [editing, setEditing] = useState(false);
  const [ask, setAsk] = useState<'trash' | 'delete' | null>(null);
  const [busy, setBusy] = useState(false);
  const details = useRef<HTMLDivElement>(null);
  usePoll(load, d?.document.status === 'processing', 1500);
  const doc = d?.document;
  const title: string = !doc ? 'Document' : doc.status === 'processing' ? doc.originalFilename : doc.title ?? doc.originalFilename;
  usePageTitle(title);
  // Remember that this visit was a review, so the way to the next one stays after filing.
  const [reviewing, setReviewing] = useState(false);
  useEffect(() => { if (doc?.status === 'needs_review') setReviewing(true); }, [doc?.status]);

  // Back to the same folder, row and height in the library.
  const [library] = useState(() => `/documents${placeIn(ws!.id)?.search ?? ''}`);
  const [sheet, setSheet] = useState(false);
  const back = <Link to={library} state={{ back: true }} className="btn ghost sm back"><I.left width={14} aria-hidden="true" />Documents</Link>;
  if (!d) return (
    <div className="page wide">{back}
      {isNotFound(error) ? <div className="card"><h1 className="sr-only">Document not found</h1><Empty icon="docs" title="This document isn't here" action={<Link className="btn primary" to="/documents">Go to Documents</Link>}>It may have been deleted, or it belongs to another workspace. You are in {ws!.name}.</Empty></div>
        : error ? <><h1 className="sr-only">Document</h1><ErrorState what="this document" error={error} onRetry={load} /></>
        : <div className="detail"><h1 className="sr-only">Document</h1><div className="detail-head"><SkeletonList rows={3} label="Loading the document" /></div><div className="card viewer"><div className="viewer-body" /></div></div>}
    </div>
  );

  async function act(fn: () => Promise<unknown>, msg: string) {
    setBusy(true);
    try { await fn(); toast(msg); await load(); return true; } catch (e: any) { toast(`Not done. ${e.message}`); return false; } finally { setBusy(false); }
  }
  // Every call makes a new history state, so asking for the same page again still brings it into view.
  const showPage: ShowPage = (p, quote, check) => nav(`?page=${p}`, { replace: true, preventScrollReset: true, state: { quote: quote ?? null, check } satisfies SourceState });
  const backToAnswer = source?.from === 'assistant' && chat.turns.length ? () => nav('/assistant')
    : source?.from === 'document' ? () => { const el = document.querySelector<HTMLElement>(`[data-src="${chat.lastSource.current}"]`); el?.focus({ preventScroll: true }); el?.scrollIntoView({ block: 'center' }); } : undefined;
  const startEdit = () => { setEditing(true); requestAnimationFrame(() => { details.current?.scrollIntoView({ block: 'start' }); details.current?.querySelector('input')?.focus({ preventScroll: true }); }); };
  const next = reviewing ? queue.data?.documents.filter((x) => x.id !== id) ?? [] : [];
  const unconfirmed = d.deadlines.some((x: any) => x.status === 'unconfirmed');
  const reasons = reviewReasons(doc.reviewReasons);
  const dates = <DatesCard d={d} wsId={ws!.id} docId={doc.id} onPage={showPage} onSaved={load} />;

  return (
    <div className="page wide">
      <div className="row between detail-nav">{back}
        {next.length > 0 && <Link className="btn sm" to={`/documents/${next[0].id}`}>Next to review ({next.length})<I.right width={14} aria-hidden="true" /></Link>}
      </div>
      {error && <StaleNotice onRetry={load} />}
      <div className="detail">
        <div className="detail-head stack">
          <div>
            <div className="row wrap">
              <StatusBadge status={doc.status} />{doc.category && <span className="badge">{doc.category}</span>}
              {doc.status !== 'processing' && <Confidence value={doc.confidence} />}
              <Simulated show={doc.aiProvider === 'offline'} label="Simulated AI: sorted by fixed rules" />
            </div>
            <h1 className="detail-title">{title}</h1>
            {doc.filename && <div className="mono muted break">{doc.filename}</div>}
          </div>

          {doc.deletedAt && <div className="notice"><I.trash width={16} aria-hidden="true" /><span>This document is in Trash.</span><button className="btn sm" disabled={busy} onClick={() => act(() => api.post(`${base}/restore`), 'Restored')}>Restore</button></div>}
          {doc.status === 'processing' && <div className="card card-pad" role="status"><b>Reading this document.</b> <span className="muted">Vamira is improving the pages, reading the text and filing it. This usually takes a few seconds, and you can leave this page.</span>{doc.lastError && <div className="error-text">Retrying after an error: {doc.lastError}</div>}</div>}
          {doc.status === 'failed' && (
            <div className="danger-banner"><b>Vamira couldn't read this document.</b> <span>{/invalid pdf|corrupt/i.test(doc.lastError ?? '') ? 'The file looks damaged. Try saving or scanning it again.' : doc.lastError}</span><p>The file you added is kept as it was.</p>
              <button className="btn" disabled={busy} onClick={() => act(() => api.post(`${base}/reprocess`), 'Processing restarted')}><I.refresh width={14} aria-hidden="true" />Try again</button></div>
          )}
          {/* One decision at a time: settle the date, then file. */}
          <Compare d={d} />
          {unconfirmed && dates}
          {doc.status === 'needs_review' && !doc.deletedAt && (
            <div className="review-banner">
              <h2 className="banner-title">Check this before it's filed</h2>
              {reasons.length ? <ul>{reasons.map((r) => <li key={r}>{r}</li>)}</ul> : <p>{unconfirmed ? 'Confirm the date above first.' : 'Everything else looks complete.'}</p>}
              <div className="row wrap"><button className={`btn ${unconfirmed ? '' : 'primary'}`} disabled={busy} onClick={async () => { if (await act(() => api.post(`${base}/approve`), unconfirmed ? 'Filed. The date still needs your confirmation.' : 'Filed')) void queue.reload(); }}>{unconfirmed ? 'File without confirming the date' : 'Looks right, file it'}</button><button className="btn" onClick={startEdit}>Correct the details</button></div>
            </div>
          )}
          {doc.flags?.injection_suspected && <div className="danger-banner"><I.shield width={15} style={{ verticalAlign: -3 }} aria-hidden="true" /> <b>Embedded instructions detected.</b> <span>Text in this document tries to instruct an AI. Vamira treats it as plain content and never acts on it.</span></div>}
        </div>

        <Viewer d={d} base={base} page={page} source={source} onBack={backToAnswer} onFields={d.fields.length ? () => setSheet(true) : undefined} />

        <div className="detail-rest stack">
          {doc.summary && <section className="card card-pad"><h2 className="section-title">Summary <span className="prov inferred end">AI-written</span></h2><div>{doc.summary}</div>{(d.pages.some((p: any) => p.blurry) || unconfirmed) && <div className="field-warn"><I.alert width={13} aria-hidden="true" /> This summary may repeat a misread number or an unconfirmed date. Trust the checks above and the original.</div>}</section>}

          {!unconfirmed && dates}

          {doc.status !== 'processing' && <div ref={details} className="scroll-target"><DetailsForm d={d} cats={cats} base={base} onSaved={load} edit={editing} setEdit={setEditing} /></div>}

          {d.fields.length > 0 && <Fields d={d} base={base} onPage={showPage} onSaved={load} />}

          <DocChat wsId={ws!.id} docId={doc.id} disabled={doc.status === 'processing'} />

          {d.possibleDuplicates.length > 0 && <section className="card card-pad"><h2 className="section-title">Possible duplicates</h2>{d.possibleDuplicates.map((r: any) => <div key={r.id} className="row between link-row"><Link className="link" to={`/documents/${r.id}`}>{r.title}</Link><span className="faint nowrap num">{r.total}</span></div>)}</section>}
          {d.related.length > 0 && <section className="card card-pad"><h2 className="section-title">More from {doc.issuer}</h2>{d.related.map((r: any) => <div key={r.id} className="row between link-row"><Link className="link" to={`/documents/${r.id}`}>{r.title}</Link><span className="faint nowrap">{r.doc_date ? fmtDate(r.doc_date) : ''}</span></div>)}</section>}

          <section className="card card-pad">
            <h2 className="section-title">History</h2>
            {d.history.map((h: any, i: number) => (
              <div key={i} className="history-row">
                <b>{h.actor === 'ai' ? `AI (${h.changes.provider === 'offline' ? 'rule-based' : h.changes.model})` : 'You'}</b> <span className="faint">· {relTime(h.created_at)}</span>
                <div className="muted">{h.actor === 'ai' ? `${h.changes.document_type} → ${h.changes.category} at ${Math.round(h.changes.confidence * 100)}%` : `Changed ${Object.keys(h.changes).map((k) => fieldLabel(k).toLowerCase()).join(', ')}`}</div>
              </div>
            ))}
            <div className="hint">Added {relTime(doc.createdAt)} · {plural(doc.pageCount, 'page')} · {Math.max(1, Math.round(doc.sizeBytes / 1024))} KB original</div>
          </section>

          <div className="row wrap">
            <button className="btn" disabled={busy || doc.status === 'processing'} onClick={() => act(() => api.post(`${base}/reprocess`), 'Reading the document again')}><I.refresh width={15} aria-hidden="true" />Reprocess</button>
            {!doc.deletedAt && <button className="btn danger" onClick={() => setAsk('trash')}><I.trash width={15} aria-hidden="true" />Move to Trash</button>}
            {doc.deletedAt && <button className="btn danger" onClick={() => setAsk('delete')}><I.trash width={15} aria-hidden="true" />Delete permanently</button>}
          </div>
        </div>
      </div>
      {sheet && <FieldSheet d={d} onPage={showPage} onClose={() => setSheet(false)} />}
      {ask === 'trash' && <ConfirmDialog title="Move to Trash?" action="Move to Trash" onClose={() => setAsk(null)} body={<><b>{title}</b> leaves your library and its deadlines leave your tasks. You can restore it from Trash.</>}
        onConfirm={async () => { try { await api.del(base); toast('Moved to Trash'); nav(library, { state: { back: true } }); } catch (e: any) { setAsk(null); toast(`Not moved. ${e.message}`); } }} />}
      {ask === 'delete' && <ConfirmDialog title="Delete permanently?" action="Delete permanently" typed="DELETE" onClose={() => setAsk(null)} body={<>This deletes the original of <b>{title}</b> and everything Vamira read from it. It cannot be undone.</>}
        onConfirm={async () => { try { await api.del(`${base}?permanent=1`, { confirm: 'DELETE' }); toast('Permanently deleted'); nav('/documents?trash=1'); } catch (e: any) { setAsk(null); toast(`Not deleted. ${e.message}`); } }} />}
    </div>
  );
}

/** Every value Vamira read, each with the way to its source and a way to correct it. */
function Fields({ d, base, onPage, onSaved }: { d: any; base: string; onPage: ShowPage; onSaved: () => Promise<void> | void }) {
  const { ws, toast } = useApp();
  const [editing, setEditing] = useState<string | null>(null);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  /** A corrected date can leave its reminder behind. The reminder only moves when the user says so. */
  const [behind, setBehind] = useState<{ id: string; from: string; to: string } | null>(null);
  const root = useRef<HTMLElement>(null);
  /** Closing the editor puts focus back on the button that opened it. A saved value is a new row, so the button is found by its label. */
  const close = (key: string) => { setEditing(null); requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(`[data-correct="${CSS.escape(key)}"]`)?.focus()); };
  const isDate = (f: any) => f.value_type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(f.value);
  const blurry = (f: any) => (f.value_type === 'amount' || f.value_type === 'date') && f.source !== 'user' && d.pages.some((p: any) => p.blurry && (p.page_no === f.page_no || (!f.page_no && d.pages.length === 1)));
  async function save(e: React.FormEvent, f: any) {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      await api.patch(base, { fields: [{ id: f.id, key: f.key, value: value.trim(), type: f.value_type, page: f.page_no }] });
      const reminder = isDate(f) && value !== f.value && d.deadlines.find((x: any) => x.due_date === f.value && (x.status === 'open' || x.status === 'unconfirmed'));
      setBehind(reminder ? { id: reminder.id, from: f.value, to: value } : null);
      toast('Corrected. Vamira keeps your value if it reads this document again.'); await onSaved(); close(f.key);
    } catch (x: any) { setErr(`Not saved. ${x.message}`); } finally { setBusy(false); }
  }
  async function move() {
    setBusy(true);
    try { await api.patch(`/api/workspaces/${ws!.id}/deadlines/${behind!.id}`, { dueDate: behind!.to, status: 'open' }); toast(`Reminder moved to ${fmtDate(behind!.to)}`); setBehind(null); await onSaved(); } catch (x: any) { toast(`Not moved. ${x.message}`); } finally { setBusy(false); }
  }
  return (
    <section className="card card-pad" ref={root}>
      <h2 className="section-title">Extracted information</h2>
      {behind && <div className="notice warn" role="status"><I.clock width={16} aria-hidden="true" /><span>The reminder still says {fmtDate(behind.from)}.</span><button className="btn sm" disabled={busy} onClick={move}>Move it to {fmtDate(behind.to)}</button><button className="btn ghost sm" onClick={() => setBehind(null)}>Keep it</button></div>}
      <dl className="kv fields">
        {d.fields.map((f: any) => {
          const at = sourceOf(f, d.pages), label = fieldLabel(f.key);
          if (editing === f.id) return <div className="kv-row editing" key={f.id}><dt className="k"><label htmlFor={`f-${f.id}`}>{label}</label></dt><dd>
            <form onSubmit={(e) => save(e, f)} onKeyDown={(e) => { if (e.key === 'Escape') close(f.key); }}>
              <input id={`f-${f.id}`} className="input" autoFocus required maxLength={500} type={isDate(f) ? 'date' : 'text'} value={value} onChange={(e) => setValue(e.target.value)} />
              {err && <p className="error-text" role="alert">{err}</p>}
              <div className="row"><button className="btn primary sm" disabled={busy || !value.trim() || value.trim() === f.value}>Save</button><button type="button" className="btn ghost sm" onClick={() => close(f.key)}>Cancel</button></div>
            </form></dd></div>;
          return <div className="kv-row" key={f.id}>
            <dt className="k">{label}</dt>
            <dd><span className="break">{fieldValue(f)}</span> {at.quote ? <PageRef n={at.page} onPage={() => onPage(at.page, at.quote)} /> : <button type="button" className="cite check" onClick={() => onPage(at.page, null, true)} aria-label={`Check ${label} on the original`}>Check original</button>}
              {standing(f, d.deadlines) === 'Not confirmed' && <div className="field-warn"><I.alert width={13} aria-hidden="true" /> Not confirmed</div>}
              {f.source === 'user' && at.quote && <div className="hint">Page {at.page} says <q>{at.quote}</q></div>}
              {blurry(f) && <div className="field-warn"><I.alert width={13} aria-hidden="true" /> Blurry photo, check the image</div>}</dd>
            <dd className="kv-prov"><span className={`prov ${f.source}`}>{provLabel(f.source)}</span>{!d.document.deletedAt && d.document.status !== 'processing' && <button type="button" className="btn ghost sm" data-correct={f.key} aria-label={`Correct ${label}`} onClick={() => { setEditing(f.id); setValue(f.value); setErr(''); }}>Correct</button>}</dd>
          </div>;
        })}
      </dl>
      <div className="hint legend"><span><span className="prov extracted">read</span> written in the document</span><span><span className="prov inferred">worked out</span> Vamira's interpretation, please check it</span>{d.fields.some((f: any) => f.source === 'user') && <span><span className="prov user">by you</span> your correction</span>}</div>
    </section>
  );
}

/** On a phone the page fills the screen, and the values open over it. Choosing one closes the sheet on the page it came from. */
function FieldSheet({ d, onPage, onClose }: { d: any; onPage: ShowPage; onClose: () => void }) {
  return <Dialog title="Found in this document" sheet onClose={onClose}><ul className="proof-fields in-sheet">{d.fields.map((f: any) => {
    const at = sourceOf(f, d.pages), how = standing(f, d.deadlines);
    return <li key={f.id}><button type="button" className="field-pick" onClick={() => { onClose(); onPage(at.page, at.quote, !at.quote); }}><span className="k">{fieldLabel(f.key)}</span><span className="v">{fieldValue(f)}{how && <small className={how === 'Not confirmed' ? 'warn' : ''}>{how}{at.quote && `. Page ${at.page} says “${at.quote}”`}</small>}</span><span className="where">{at.quote ? `p.${at.page}` : 'Check original'}</span></button></li>;
  })}</ul></Dialog>;
}

/** The same invoice number with another total. Both amounts are shown and neither document is changed. */
function Compare({ d }: { d: any }) {
  const other = d.possibleDuplicates.find((x: any) => x.kind === 'revised');
  if (!other) return null;
  return (
    <section className="review-banner" aria-label="Compare totals">
      <h2 className="banner-title">Same invoice number, different total</h2>
      <p>Invoice {other.number} is in this workspace twice. Check which one is right. Vamira hasn't changed either.</p>
      <dl className="compare"><div><dt>This document</dt><dd className="num">{d.total}</dd></div><div><dt><Link className="link" to={`/documents/${other.id}`}>{other.title}</Link></dt><dd className="num">{other.total}</dd></div></dl>
    </section>
  );
}

function PageRef({ n, onPage }: { n: number; onPage: (p: number) => void }) {
  return <button type="button" className="cite" onClick={() => onPage(n)} aria-label={`p.${n}, show this page`}>p.{n}</button>;
}

/** Finds the quoted words in a page's text, whatever the line breaks, and marks them. */
function MarkedText({ text, quote, at }: { text: string; quote?: string | null; at: React.Ref<HTMLElement> }) {
  const hit = useMemo(() => findQuote(text, quote), [text, quote]);
  if (!hit) return <>{text}</>;
  return <>{text.slice(0, hit[0])}<mark ref={at} className="source-mark">{text.slice(hit[0], hit[1])}</mark>{text.slice(hit[1])}</>;
}
/** Hands a file to the phone's own menu: Save to Files, Mail, Print. A download link does nothing useful inside the iPhone app. */
function ShareButton({ url, label, children }: { url: string; label: string; children: string }) {
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  /** The file is here, but the phone wants a fresh tap before it opens the menu. */
  const [file, setFile] = useState<File | null>(null);
  async function share() {
    setBusy(true);
    try { const f = file ?? await fetchFile(url); setFile(await shareFile(f) === 'again' ? f : null); }
    catch (e: any) { setFile(null); toast(`Not shared. ${e instanceof ApiError ? e.message : "The file couldn't be opened on this phone."}`); } finally { setBusy(false); }
  }
  return <button type="button" className={`btn sm ${file ? 'primary' : ''}`} disabled={busy} aria-label={file ? `${label}, ready` : label} onClick={share}><I.share width={14} aria-hidden="true" />{busy ? 'Getting it…' : file ? 'Ready, tap to share' : children}</button>;
}

/** Every page of a PDF as pictures. Pages load as they come near. */
function PdfPages({ url, count, page, refs }: { url: string; count: number; page: number; refs: React.RefObject<Record<number, HTMLElement | null>> }) {
  const [open, setOpen] = useState<number | null>(null);
  const [failed, setFailed] = useState<Record<number, boolean>>({});
  const [tries, setTries] = useState(0);
  // Pages above the one asked for push it away while they load, and Safari does not correct for that. Hold it in place until the reader moves.
  const hold = useRef(true);
  useEffect(() => {
    hold.current = true;
    const free = () => { hold.current = false; };
    const how = ['touchstart', 'pointerdown', 'wheel', 'keydown'] as const;
    how.forEach((e) => window.addEventListener(e, free, { passive: true }));
    return () => how.forEach((e) => window.removeEventListener(e, free));
  }, [page]);
  const settled = (n: number) => { if (page && hold.current && n <= page) refs.current[page]?.scrollIntoView({ block: 'start' }); };
  const src = (n: number) => `${url}/pages/${n}${tries ? `?try=${tries}` : ''}`;
  if (!count) return <div className="empty">Pages appear here once Vamira has read the document.</div>;
  return <>
    {Array.from({ length: count }, (_, i) => i + 1).map((n) => failed[n]
      ? <div key={n} ref={(el) => { refs.current[n] = el; }} className="empty">Page {n} couldn't be shown. <button type="button" className="link" onClick={() => { setTries(tries + 1); setFailed({}); }}>Try again</button></div>
      : <button key={n} ref={(el) => { refs.current[n] = el; }} type="button" className="page-open" aria-label={`Page ${n} of ${count}, open larger`} onClick={() => setOpen(n)}><img className={`page-img ${page === n ? 'hl' : ''}`} loading="lazy" src={src(n)} alt="" onLoad={() => settled(n)} onError={() => setFailed((f) => ({ ...f, [n]: true }))} /></button>)}
    {open && <PageSheet title={`Page ${open} of ${count}`} src={src(open)} alt={`Page ${open}`} onClose={() => setOpen(null)} onPrev={open > 1 ? () => setOpen(open - 1) : undefined} onNext={open < count ? () => setOpen(open + 1) : undefined} />}
  </>;
}

function Viewer({ d, base, page, source, onBack, onFields }: { d: any; base: string; page: number; source: SourceState | null; onBack?: () => void; onFields?: () => void }) {
  const files = d.files as any[];
  const originals = files.filter((f) => f.kind === 'original' || f.kind === 'original_page');
  const derivative = files.find((f) => f.kind === 'derivative_pdf');
  const isImg = originals.every((f) => f.mime_type.startsWith('image/'));
  const isPdf = originals.length === 1 && originals[0].mime_type === 'application/pdf';
  const [tab, setTab] = useState<'original' | 'pdf' | 'text'>(isImg || isPdf ? 'original' : 'text');
  const tabs: { value: typeof tab; label: string }[] = [...(isImg || isPdf ? [{ value: 'original' as const, label: 'Original' }] : []), ...(derivative ? [{ value: 'pdf' as const, label: 'PDF' }] : []), { value: 'text', label: 'Text' }];
  const refs = useRef<Record<number, HTMLElement | null>>({});
  const mark = useRef<HTMLElement>(null);
  const cited = page ? d.pages.find((p: any) => p.page_no === page) : null;
  const found = !!cited && !!findQuote(cited.text ?? '', source?.quote);
  // `source` is a new object on every request, so asking for the same page twice scrolls twice. Reloading `d` while polling must not.
  useEffect(() => {
    if (!page || (tab === 'pdf' && !isIOS)) return;
    if (tab === 'text' && mark.current) mark.current.scrollIntoView({ block: 'center' });
    else refs.current[page]?.scrollIntoView({ block: 'start' });
  }, [page, tab, source, d.pages.length]);
  // No exact words to point at: open the original itself, never a highlight that was made up.
  useEffect(() => { if (source?.check && (isImg || isPdf)) setTab('original'); }, [source, isImg, isPdf]);
  const [share] = useState(() => isIOS && canShareFiles());
  const url = (f: any, dl = false) => `${base}/files/${f.id}${dl ? '?download=1' : ''}`;
  return (
    <section className="card viewer" aria-label="Document pages">
      <div className="viewer-bar">
        {tabs.length > 1 ? <Segmented label="Show" value={tab} options={tabs} onChange={setTab} /> : <span className="muted">Text</span>}
        <span className="spacer" />
        {onFields && <button type="button" className="btn sm primary sheet-open" aria-haspopup="dialog" onClick={onFields}>Values found ({d.fields.length})</button>}
        {originals.length === 1 && share && <ShareButton key={originals[0].id} url={url(originals[0], true)} label="Share original">Share</ShareButton>}
        {derivative && share && <ShareButton key={derivative.id} url={url(derivative, true)} label="Share as PDF">{originals.length === 1 ? 'PDF' : 'Share PDF'}</ShareButton>}
        {!share && originals.length === 1 && <a className="btn sm" href={url(originals[0], true)} aria-label="Download original"><I.download width={14} aria-hidden="true" />Download</a>}
        {!share && derivative && <a className="btn sm" href={url(derivative, true)}><I.download width={14} aria-hidden="true" />{originals.length === 1 ? 'PDF' : 'Download PDF'}</a>}
      </div>
      {page > 0 && d.pages.length > 0 && (
        <div className={`source-strip ${cited ? '' : 'missing'}`} role="status">
          {cited ? <><span className="cite" aria-hidden="true">p.{page}</span><span className="source-words">{found ? <><span className="sr-only">Page {page} says: </span><q>{source!.quote}</q></> : source?.check ? <>Check this value on page {page}. Vamira can't point to the exact words.</> : <>Showing page {page}</>}</span></>
            : <><I.alert width={16} aria-hidden="true" /><span className="source-words">Page {page} isn't in this document any more. It may have been read again since. The original is below.</span></>}
          {found && tab !== 'text' && <button className="btn sm" onClick={() => setTab('text')}>Show the words</button>}
          {onBack && <button className="btn sm" onClick={onBack}>Back to the answer</button>}
        </div>
      )}
      <div className={`viewer-body ${tab === 'text' ? 'fit' : ''}`} tabIndex={0} role="group" aria-label={tab === 'text' ? 'Text of the document' : 'Pages of the document'}>
        {tab === 'original' && isImg && originals.map((f) => <img key={f.id} ref={(el) => { refs.current[f.page_no ?? 1] = el; }} className={`page-img ${page === (f.page_no ?? 1) ? 'hl' : ''}`} src={url(f)} alt={`Original page ${f.page_no ?? 1}`} />)}
        {tab === 'original' && isPdf && isIOS && <PdfPages key={originals[0].id} url={url(originals[0])} count={d.pages.length} page={page} refs={refs} />}
        {tab === 'pdf' && derivative && isIOS && <PdfPages key={derivative.id} url={url(derivative)} count={d.pages.length} page={page} refs={refs} />}
        {tab === 'original' && isPdf && !isIOS && <iframe key={page} title="Original document" src={`${url(originals[0])}#page=${page || 1}`} />}
        {tab === 'pdf' && derivative && !isIOS && <iframe key={page} title="Optimized PDF" src={`${url(derivative)}#page=${page || 1}`} />}
        {tab === 'text' && (d.pages.length ? d.pages.map((p: any) => (
          <div key={p.page_no} ref={(el) => { refs.current[p.page_no] = el; }} className={`text-page ${page === p.page_no ? 'hl' : ''}`}>
            <div className="text-page-head">Page {p.page_no} · {p.ocr_engine === 'pdf-text-layer' ? 'text stored in the PDF' : /tesseract/i.test(p.ocr_engine ?? '') ? 'read from the picture' : 'text of the file'}{p.ocr_confidence != null ? ` · ${Math.round(p.ocr_confidence * 100)}% legible` : ''}{p.blurry ? ' · blurry photo, numbers may be misread' : ''}</div>{p.text ? <MarkedText text={p.text} quote={page === p.page_no ? source?.quote : null} at={mark} /> : '(no text found)'}
          </div>)) : <div className="empty">Text appears here once processing finishes.</div>)}
      </div>
    </section>
  );
}

function DetailsForm({ d, cats, base, onSaved, edit, setEdit }: { d: any; cats: any[]; base: string; onSaved: () => void; edit: boolean; setEdit: (v: boolean) => void }) {
  const doc = d.document;
  const { toast } = useApp();
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ title: doc.title ?? '', categoryId: doc.categoryId ?? '', docType: doc.docType ?? '', issuer: doc.issuer ?? '', docDate: doc.docDate ?? '', filename: doc.filename ?? '', tags: (doc.tags ?? []).join(', ') });
  useEffect(() => setF({ title: doc.title ?? '', categoryId: doc.categoryId ?? '', docType: doc.docType ?? '', issuer: doc.issuer ?? '', docDate: doc.docDate ?? '', filename: doc.filename ?? '', tags: (doc.tags ?? []).join(', ') }), [doc.updatedAt]); // eslint-disable-line
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  async function save(regenerateFilename = false) {
    setBusy(true); setErr('');
    try {
      await api.patch(base, { title: f.title, categoryId: f.categoryId || null, docType: f.docType, issuer: f.issuer || null, docDate: f.docDate || null,
        filename: regenerateFilename ? undefined : f.filename, tags: f.tags.split(',').map((t: string) => t.trim()).filter(Boolean), regenerateFilename });
      toast(f.categoryId !== doc.categoryId && doc.issuer ? `Saved. Vamira will remember this for ${doc.issuer}.` : 'Saved');
      setEdit(false); onSaved();
    } catch (e: any) { setErr(`Not saved. ${e.message}`); } finally { setBusy(false); }
  }
  if (!edit) return (
    <section className="card card-pad">
      <h2 className="section-title">Details <button className="btn ghost sm end" onClick={() => setEdit(true)} aria-label="Edit details">Edit</button></h2>
      <dl className="kv">
        {([['Type', doc.docType], ['From', doc.issuer], ['Date', doc.docDate && fmtDate(doc.docDate)], ['Category', doc.category]] as const).map(([k, v]) => <div className="kv-row" key={k}><dt className="k">{k}</dt><dd>{v || <span className="faint">Not set</span>}</dd></div>)}
        <div className="kv-row"><dt className="k">Tags</dt><dd className="row wrap tight">{doc.tags?.length ? doc.tags.map((t: string) => <span key={t} className="tag">{t}</span>) : <span className="faint">None</span>}</dd></div>
      </dl>
    </section>
  );
  return (
    <form className="card card-pad" aria-label="Edit details" onSubmit={(e) => { e.preventDefault(); void save(false); }}>
      <h2 className="section-title">Edit details</h2>
      <Field label="Title">{(p) => <input {...p} className="input" maxLength={200} value={f.title} onChange={set('title')} />}</Field>
      <div className="grid2">
        <Field label="Category">{(p) => <select {...p} className="select" value={f.categoryId} onChange={set('categoryId')}><option value="">Unfiled</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}</Field>
        <Field label="Document date">{(p) => <input {...p} className="input" type="date" value={f.docDate} onChange={set('docDate')} />}</Field>
        <Field label="Type">{(p) => <input {...p} className="input" value={f.docType} onChange={set('docType')} />}</Field>
        <Field label="From">{(p) => <input {...p} className="input" maxLength={120} value={f.issuer} onChange={set('issuer')} />}</Field>
      </div>
      <Field label="Tags" hint="Separate tags with commas.">{(p) => <input {...p} className="input" value={f.tags} onChange={set('tags')} />}</Field>
      <Field label="File name" hint="Save and rename rebuilds this from your workspace naming rule.">{(p) => <input {...p} className="input mono" value={f.filename} onChange={set('filename')} />}</Field>
      {err && <p className="error-text" role="alert">{err}</p>}
      <div className="row wrap"><button className="btn primary" disabled={busy}>Save</button><button type="button" className="btn" disabled={busy} onClick={() => save(true)}>Save and rename</button><button type="button" className="btn ghost" onClick={() => setEdit(false)}>Cancel</button></div>
    </form>
  );
}

function DocChat({ wsId, docId, disabled }: { wsId: string; docId: string; disabled: boolean }) {
  const [q, setQ] = useState('');
  const [a, setA] = useState<ChatAnswer | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function ask(e: React.FormEvent) {
    e.preventDefault(); if (!q.trim()) return; setBusy(true); setErr('');
    try { setA(await api.post(`/api/workspaces/${wsId}/chat`, { question: q, documentId: docId })); } catch (e: any) { setErr(`No answer. ${e.message}`); } finally { setBusy(false); }
  }
  return (
    <section className="card card-pad">
      <h2 className="section-title">Ask about this document</h2>
      <form className="row" onSubmit={ask}><input className="input" aria-label="Question about this document" disabled={disabled} value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. What are the cancellation terms?" /><button className="btn primary" disabled={busy || disabled || !q.trim()}>{busy ? 'Reading…' : 'Ask'}</button></form>
      <div aria-live="polite">{err ? <p className="error-text">{err}</p> : a && <div className="doc-answer"><AnswerBody a={a} k="doc" from="document" /></div>}</div>
    </section>
  );
}

/** Important dates, with confirm and correct. An unconfirmed date never reaches reminders or the calendar until the user confirms it. */
function DatesCard({ d, wsId, docId, onPage, onSaved }: { d: any; wsId: string; docId: string; onPage: (p: number, quote?: string | null) => void; onSaved: () => void }) {
  const { toast } = useApp();
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState({ dueDate: '', kind: 'payment_due', description: '' });
  if (d.document.status === 'processing') return null;
  /** The words behind a date: the matching field's evidence, or the line Vamira could not settle. */
  const words = (x: any) => d.fields.find((f: any) => f.value === x.due_date)?.evidence ?? (x.status === 'unconfirmed' ? x.description : null);
  const startEdit = (x: any) => { setEditing(x?.id ?? 'new'); setForm(x ? { dueDate: x.due_date, kind: x.kind, description: x.description } : { dueDate: '', kind: 'payment_due', description: '' }); };
  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      if (editing === 'new') await api.post(`/api/workspaces/${wsId}/documents/${docId}/deadlines`, form);
      else await api.patch(`/api/workspaces/${wsId}/deadlines/${editing}`, { ...form, status: 'open' });
      toast('Date saved. It will appear in your reminders.'); setEditing(null); onSaved();
    } catch (err: any) { toast(`Not saved. ${err.message}`); }
  }
  async function confirmDate(x: any) {
    try { await api.patch(`/api/workspaces/${wsId}/deadlines/${x.id}`, { status: 'open' }); toast(`Confirmed ${fmtDate(x.due_date)}`); onSaved(); } catch (err: any) { toast(`Not saved. ${err.message}`); }
  }
  async function dismiss(x: any) {
    try { await api.patch(`/api/workspaces/${wsId}/deadlines/${x.id}`, { status: 'dismissed' }); toast('Dismissed'); onSaved(); } catch (err: any) { toast(`Not saved. ${err.message}`); }
  }
  const editor = (
    <form onSubmit={save} className="date-edit" aria-label="Edit date">
      <div className="grid2">
        <div className="field"><label className="label" htmlFor="dl-date">Date</label><input id="dl-date" className="input" type="date" required value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></div>
        <div className="field"><label className="label" htmlFor="dl-kind">What happens</label><select id="dl-kind" className="select" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>{DEADLINE_KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
      </div>
      <div className="field"><label className="label" htmlFor="dl-desc">Note</label><input id="dl-desc" className="input" required maxLength={300} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="e.g. Pay the water bill" /></div>
      <div className="row"><button className="btn primary">Save date</button><button type="button" className="btn ghost" onClick={() => setEditing(null)}>Cancel</button></div>
    </form>
  );
  return (
    <section className="card card-pad">
      <h2 className="section-title">Important dates <button className="btn ghost sm end" onClick={() => startEdit(null)}>Add a date</button></h2>
      {d.deadlines.length === 0 && editing !== 'new' && <div className="muted">No due, renewal or expiry date was found in this document.</div>}
      {d.deadlines.map((x: any) => (
        <div key={x.id} className={`date-row ${x.status === 'unconfirmed' ? 'unconfirmed' : ''} ${x.status === 'done' || x.status === 'dismissed' ? 'closed' : ''}`}>
          {editing === x.id ? editor : <>
            <div className="date-main">
              <div><b>{fmtDate(x.due_date)}</b> <span className="muted">· {kindLabel(x.kind)}</span>
                {x.page_no && x.status !== 'unconfirmed' ? <> <PageRef n={x.page_no} onPage={(n) => onPage(n, words(x))} /></> : null}
                {x.status === 'done' && <span className="badge">Done</span>}
                {x.status === 'dismissed' && <span className="badge">Dismissed</span>}
              </div>
              <div className="row-quote">{x.status === 'unconfirmed' ? <>Vamira read: <b>{x.description}</b></> : x.description}</div>
              {x.status === 'unconfirmed' && <div className="date-warn" role="note"><I.alert width={14} aria-hidden="true" /> <span><b>Not confirmed.</b> {x.uncertainty ?? 'Check this date against the document.'} It stays out of reminders and your calendar until you confirm it.</span></div>}
            </div>
            <div className="date-actions">
              {x.status === 'unconfirmed' && <button className="btn primary sm" onClick={() => confirmDate(x)}>Confirm {fmtDate(x.due_date)}</button>}
              {x.status === 'unconfirmed' && x.page_no && <button className="btn sm" onClick={() => onPage(x.page_no, words(x))}>See it on page {x.page_no}</button>}
              <button className="btn sm" onClick={() => startEdit(x)} aria-label={x.status === 'unconfirmed' ? undefined : `Edit ${fmtDate(x.due_date)}`}>{x.status === 'unconfirmed' ? 'Change date' : 'Edit'}</button>
              {x.status === 'unconfirmed' && <button className="btn ghost sm" onClick={() => dismiss(x)}>Not a deadline</button>}
              {x.status !== 'unconfirmed' && <span className={`prov ${x.source}`}>{x.source === 'user' ? 'confirmed by you' : provLabel(x.source)}</span>}
            </div>
          </>}
        </div>
      ))}
      {editing === 'new' && editor}
    </section>
  );
}
