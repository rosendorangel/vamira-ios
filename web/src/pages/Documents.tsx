import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router';
import type { Doc } from '../api';
import { useApp, useMedia, usePoll, useResource } from '../state';
import { FolderIndex, Shelf, type Folder } from '../components/Shelf';
import { Proof } from '../components/Proof';
import { dropPlace, keepPlace, placeIn } from '../lib/place';
import { Confidence, DocRow, PageHead, Segmented, StatusBadge } from '../components/ui';
import { Empty, ErrorState, SkeletonList, StaleNotice } from '../components/states';
import { fmtDate, plural } from '../lib/format';
import { I } from '../icons';

type View = 'list' | 'grid' | 'folders' | 'timeline' | 'entities';
const VIEWS: { value: View; label: string; icon: keyof typeof I }[] = [
  { value: 'list', label: 'List', icon: 'list' }, { value: 'grid', label: 'Grid', icon: 'grid' }, { value: 'folders', label: 'Folders', icon: 'folder' },
  { value: 'timeline', label: 'Timeline', icon: 'clock' }, { value: 'entities', label: 'Senders', icon: 'mail' },
];
const PAGE = 200, MOST = 2000;
const savedView = () => { const v = localStorage.getItem('vamira.view'); return VIEWS.some((x) => x.value === v) ? (v as View) : 'list'; };

/** From this width the library has three parts: folders, files, and the original page. */
const WIDE = '(min-width: 1280px)';
type RowProps = (d: Doc) => { pick?: string; current?: boolean; open?: () => void };

export default function Documents() {
  const { ws } = useApp();
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState<View>(savedView);
  const query = params.get('q') ?? '';
  const [q, setQ] = useState(query);
  const status = params.get('status') ?? '';
  const category = params.get('category') ?? '';
  const sort = params.get('sort') ?? 'created';
  const trash = params.get('trash') === '1';

  // How many rows to ask for. A different folder, filter or order starts again from the top.
  const listKey = [status, category, sort, trash].join('|');
  const [more, setMore] = useState({ key: listKey, limit: PAGE });
  const limit = more.key === listKey ? more.limit : PAGE;
  const qs = new URLSearchParams({ ...(status && { status }), ...(category && { category }), sort, ...(sort === 'title' || sort === 'name' ? { order: 'asc' } : {}), ...(trash && { trash: '1' }), ...(limit > PAGE && { limit: String(limit) }) });
  const list = useResource<{ documents: Doc[]; total: number }>(`/api/workspaces/${ws!.id}/documents?${qs}`);
  const catalog = useResource<{ categories: any[]; total: number; unfiled: number; types: string[] }>(`/api/workspaces/${ws!.id}/categories`);
  const cats: any[] = catalog.data?.categories ?? [];
  // While a filter changes, the last list stays on screen (dimmed) instead of flashing empty.
  const loaded = (list.data ?? list.previous)?.documents ?? null;
  // The server orders by character code, which puts "a.txt" after "Water". People expect A to Z regardless of case.
  const by = sort === 'title' ? 'title' : sort === 'name' ? 'filename' : null;
  const docs = by && loaded ? [...loaded].sort((a, b) => (a[by] ?? a.originalFilename).localeCompare(b[by] ?? b.originalFilename, undefined, { numeric: true })) : loaded;
  const updating = !list.data && !!list.previous && !list.error;
  const working = !!list.data?.documents.some((d) => d.status === 'processing');
  usePoll(list.reload, working);
  // A document that finishes reading moves into a folder, so the folder counts are read again.
  useEffect(() => { if (!working) void catalog.reload(); }, [working, catalog.reload]);
  useEffect(() => { localStorage.setItem('vamira.view', view); }, [view]);
  useEffect(() => setQ(query), [query]);

  const setParam = (k: string, v: string) => { const p = new URLSearchParams(params); v ? p.set(k, v) : p.delete(k); setParams(p, { replace: true }); };
  const filtered = !!(status || category);
  const clearFilters = () => { const p = new URLSearchParams(params); p.delete('status'); p.delete('category'); setParams(p, { replace: true }); };
  const search = (e: React.FormEvent) => { e.preventDefault(); setParam('q', q.trim()); };

  const wide = useMedia(WIDE);
  const [shelf, setShelf] = useState(() => localStorage.getItem('vamira.shelf') !== 'hidden');
  const [tools, setTools] = useState(false); // phones only: status, sort and Trash behind one button
  const active = ['status', 'type', 'from', 'to', 'trash'].filter((k) => params.get(k)).length;
  const toggleShelf = () => { localStorage.setItem('vamira.shelf', shelf ? 'hidden' : 'shown'); setShelf(!shelf); };
  const folders: Folder[] = [...cats.filter((c) => c.count > 0 || c.id === category), ...(catalog.data?.unfiled ? [{ id: 'none', slug: 'none', name: 'Not filed yet', count: catalog.data.unfiled }] : [])];
  const browsing = !query && !trash && !!catalog.data?.total;
  const pickFolder = (id: string) => { const p = new URLSearchParams(params); id ? p.set('category', id) : p.delete('category'); p.delete('doc'); setParams(p, { replace: true, preventScrollReset: true }); };
  // Beside the list: the chosen document, or the first one.
  const proof = wide && !query && !!docs?.length;
  const chosen = proof ? docs.find((d) => d.id === params.get('doc')) ?? docs[0] : null;
  const row: RowProps = (d) => { if (!proof) return {}; const p = new URLSearchParams(params); p.set('doc', d.id); return { pick: `?${p}`, current: d.id === chosen?.id, open: () => { stay(d.id); nav(`/documents/${d.id}`); } }; };
  const nav = useNavigate();
  const stay = (id: string) => keepPlace({ ws: ws!.id, search: window.location.search, y: window.scrollY, id });

  // Coming back from a document returns to the same filters, the same row and the same height on the page.
  const at = useLocation();
  const how = useNavigationType();
  const [returning] = useState(() => { const p = placeIn(ws!.id); return p && p.search === at.search && (how === 'POP' || at.state?.back) ? p : null; });
  const [found, setFound] = useState('');
  const ready = !!(query ? found === query : docs) && !!catalog.data;
  useLayoutEffect(() => {
    if (!returning || !ready || placeIn(ws!.id) !== returning) return;
    dropPlace();
    window.scrollTo(0, returning.y);
    document.querySelector<HTMLElement>(`[data-doc="${returning.id}"]`)?.focus({ preventScroll: true });
  }, [returning, ready, ws]);
  const remember = (e: React.MouseEvent) => {
    const id = /^\/documents\/([^/?]+)/.exec((e.target as HTMLElement).closest('a')?.getAttribute('href') ?? '')?.[1];
    if (id) stay(id);
  };

  return (
    <div className={`page ${wide ? 'library' : ''}`} onClickCapture={remember}>
      <PageHead title={trash ? 'Trash' : 'Documents'} sub={list.data ? <span role="status">{plural(list.data.total, 'document')} {trash ? 'in Trash' : `in ${ws!.name}`}{filtered && ', filtered'}</span> : ws!.name}>
        <Link to="/scan" className="btn primary"><I.plus width={16} aria-hidden="true" />Add</Link>
      </PageHead>

      <div className="toolbar">
        <form className="askbar compact" onSubmit={search} role="search">
          <I.search className="faint" width={16} aria-hidden="true" />
          <input type="search" value={q} onChange={(e) => { setQ(e.target.value); if (!e.target.value) setParam('q', ''); }} placeholder="Search, e.g. refrigerator warranty" aria-label="Search documents" enterKeyHint="search" />
          {q.trim() && q.trim() !== query && <button className="btn primary sm">Search</button>}
        </form>
        <button type="button" className="btn tools-open" aria-expanded={tools} aria-controls="doc-filters" onClick={() => setTools(!tools)}><I.filter width={15} aria-hidden="true" />Filter{active > 0 && <span className="num">{active}<span className="sr-only"> in use</span></span>}</button>
        {!query && <Segmented label="View" value={view} options={VIEWS} onChange={setView} />}
      </div>
      <div className={`filters ${tools ? 'is-open' : ''}`} id="doc-filters">
        {!query && <select className="select" value={status} onChange={(e) => setParam('status', e.target.value)} aria-label="Status">
          <option value="">All statuses</option><option value="filed">Filed</option><option value="needs_review">Needs review</option><option value="processing">Processing</option><option value="failed">Failed</option>
        </select>}
        {!(browsing && (wide || shelf)) && <select className="select" value={category} onChange={(e) => pickFolder(e.target.value)} aria-label="Folder">
          <option value="">All folders</option>{(query ? folders.filter((f) => f.id !== 'none') : folders).map((c) => <option key={c.id} value={c.id}>{c.name} ({c.count})</option>)}
        </select>}
        {query && <>
          <select className="select" value={params.get('type') ?? ''} onChange={(e) => setParam('type', e.target.value)} aria-label="Document type"><option value="">All types</option>{catalog.data?.types.map((t) => <option key={t}>{t}</option>)}</select>
          <label className="date-filter"><span>Dated from</span><input className="input" type="date" value={params.get('from') ?? ''} onChange={(e) => setParam('from', e.target.value)} /></label>
          <label className="date-filter"><span>to</span><input className="input" type="date" value={params.get('to') ?? ''} onChange={(e) => setParam('to', e.target.value)} /></label>
        </>}
        {!query && <select className="select" value={sort} onChange={(e) => setParam('sort', e.target.value)} aria-label="Sort by">
          <option value="created">Recently added</option><option value="date">Document date</option><option value="title">Title</option><option value="name">File name</option>
        </select>}
        <span className="filters-end">
        {browsing && <button type="button" className="btn ghost" aria-expanded={shelf} onClick={toggleShelf}><I.folder width={15} aria-hidden="true" />{shelf ? 'Hide shelf' : 'Show shelf'}</button>}
        {!query && <button type="button" className={`btn ${trash ? '' : 'ghost'}`} aria-pressed={trash} onClick={() => setParam('trash', trash ? '' : '1')}>{trash ? <><I.left width={15} aria-hidden="true" />Leave Trash</> : <><I.trash width={15} aria-hidden="true" />Trash</>}</button>}
        </span>
      </div>

      {browsing && shelf && <Shelf folders={folders} value={category} top={chosen ?? docs?.[0]} onPick={pickFolder} mirrored={wide} />}

      <div className={`library-body ${wide && browsing ? 'has-index' : ''} ${proof ? 'has-proof' : ''}`}>
      {wide && browsing && <FolderIndex folders={folders} total={catalog.data!.total} value={category} onPick={pickFolder} />}
      <div className="library-files">
      {query ? <SearchResults wsId={ws!.id} wsName={ws!.name} q={query} filters={params} onLoaded={setFound} onClear={() => { setQ(''); setParam('q', ''); }} />
        : !docs || (list.error && !list.data) ? (list.error ? <ErrorState what="your documents" error={list.error} onRetry={list.reload} /> : <SkeletonList rows={6} label="Loading your documents" />)
        : <div className={updating ? 'updating' : ''} aria-busy={updating}>
            {list.error && <StaleNotice onRetry={list.reload} />}
            {!docs.length ? <div className="card">{
              trash ? <Empty icon="trash" title="Trash is empty">Documents you move to Trash can be restored from here.</Empty>
                : filtered ? <Empty icon="search" title="No documents match these filters" action={<button className="btn" onClick={clearFilters}>Clear filters</button>} />
                : <Empty icon="docs" title="No documents yet" action={<Link to="/scan" className="btn primary">Scan or upload</Link>}>Add a document and Vamira names it and files it for you.</Empty>}</div>
              : view === 'list' ? <div className="card list">{docs.map((d) => <DocRow key={d.id} d={d} {...row(d)} />)}</div>
              : view === 'grid' ? <GridView docs={docs} />
              : view === 'folders' ? <FolderView docs={docs} cats={cats} row={row} />
              : view === 'timeline' ? <TimelineView docs={docs} row={row} />
              : <EntityView docs={docs} row={row} />}
            {!!list.data && list.data.total > docs.length && <div className="list-more"><p className="hint" role="status">Showing {docs.length} of {list.data.total}.{limit >= MOST && ' Choose a folder or search to find the rest.'}</p>{limit < MOST && <button type="button" className="btn" onClick={() => setMore({ key: listKey, limit: limit + PAGE })}>Show more</button>}</div>}
          </div>}
      </div>
      {chosen && <Proof key={chosen.id} wsId={ws!.id} id={chosen.id} />}
      </div>
    </div>
  );
}

function SearchResults({ wsId, wsName, q, filters, onLoaded, onClear }: { wsId: string; wsName: string; q: string; filters: URLSearchParams; onLoaded: (q: string) => void; onClear: () => void }) {
  const extra = ['category', 'type', 'from', 'to'].map((k) => filters.get(k) && `&${k}=${encodeURIComponent(filters.get(k)!)}`).filter(Boolean).join('');
  const { data, error, reload } = useResource<{ results: any[] }>(`/api/workspaces/${wsId}/search?q=${encodeURIComponent(q)}${extra}`);
  useEffect(() => { if (data) onLoaded(q); }, [data, q, onLoaded]);
  if (!data) return error ? <ErrorState what="search results" error={error} onRetry={reload}><button className="btn ghost" onClick={onClear}>Clear search</button></ErrorState> : <SkeletonList rows={4} label="Searching" />;
  return (
    <section>
      <div className="row between results-head"><h2 className="section-title"><span role="status">{plural(data.results.length, 'result')} for “{q}” in {wsName}</span></h2><button className="btn ghost sm" onClick={onClear}>Clear search</button></div>
      <div className="card list">
        {data.results.length ? data.results.map((r) => (
          <Link key={r.documentId} to={`/documents/${r.documentId}?page=${r.page}`} data-doc={r.documentId} className="list-row">
            <div className="doc-icon">p.{r.page}</div>
            <div className="row-main"><div className="row-title">{r.title}</div><div className="row-meta">…{r.text.slice(0, 160)}…</div></div>
            <span className="row-side optional faint">{r.category}</span>
          </Link>)) : <Empty icon="search" title="No matches" action={<Link className="btn" to={`/assistant?q=${encodeURIComponent(q)}`}>Ask the assistant instead</Link>}>{extra ? 'Try removing a filter. A date filter leaves out documents without a date.' : 'Try fewer or different words.'}</Empty>}
      </div>
    </section>
  );
}

function GridView({ docs }: { docs: Doc[] }) {
  return <div className="grid-view">{docs.map((d) => (
    <Link key={d.id} to={`/documents/${d.id}`} data-doc={d.id} className="card tile">
      <div className="row between"><span className="row-meta">{d.category ?? 'Unfiled'}</span>{d.status !== 'filed' && <StatusBadge status={d.status} />}</div>
      <div className="tile-title">{d.title ?? d.originalFilename}</div>
      <div className="row-meta wrap" style={{ marginTop: 'auto' }}>{d.issuer ?? 'Sender unknown'}<br />{d.docDate ? fmtDate(d.docDate) : 'No date'}</div>
      {d.status === 'filed' && <Confidence value={d.confidence} />}
    </Link>))}</div>;
}

function FolderView({ docs, cats, row }: { docs: Doc[]; cats: any[]; row: RowProps }) {
  const groups = useMemo(() => cats.map((c) => ({ c, items: docs.filter((d) => d.categoryId === c.id) })).filter((g) => g.items.length), [docs, cats]);
  const unfiled = docs.filter((d) => !d.categoryId);
  return <div className="stack">
    {groups.map((g) => <section key={g.c.id}><h2 className="section-title"><I.folder width={15} aria-hidden="true" />{g.c.name} · {g.items.length}</h2><div className="card list">{g.items.map((d) => <DocRow key={d.id} d={d} {...row(d)} />)}</div></section>)}
    {unfiled.length > 0 && <section><h2 className="section-title">Not yet filed</h2><div className="card list">{unfiled.map((d) => <DocRow key={d.id} d={d} {...row(d)} />)}</div></section>}
  </div>;
}

function TimelineView({ docs, row }: { docs: Doc[]; row: RowProps }) {
  const sorted = [...docs].sort((a, b) => (b.docDate ?? b.createdAt).localeCompare(a.docDate ?? a.createdAt));
  const groups = new Map<string, Doc[]>();
  for (const d of sorted) { const k = new Date((d.docDate ?? d.createdAt.slice(0, 10)) + 'T00:00:00').toLocaleDateString(undefined, { month: 'long', year: 'numeric' }); groups.set(k, [...(groups.get(k) ?? []), d]); }
  return <div>{[...groups].map(([k, items]) => <div key={k}><h2 className="timeline-month">{k}</h2><div className="card list">{items.map((d) => <DocRow key={d.id} d={d} {...row(d)} />)}</div></div>)}</div>;
}

/** Phase 1 entity view groups by issuing organisation. Full entity graph (assets, properties, people) is Phase 2. */
function EntityView({ docs, row }: { docs: Doc[]; row: RowProps }) {
  const groups = new Map<string, Doc[]>();
  for (const d of docs) { const k = d.issuer ?? 'Sender unknown'; groups.set(k, [...(groups.get(k) ?? []), d]); }
  return <div className="stack">
    {[...groups].sort((a, b) => b[1].length - a[1].length).map(([k, items]) => <section key={k}><h2 className="section-title">{k} · {items.length}</h2><div className="card list">{items.map((d) => <DocRow key={d.id} d={d} {...row(d)} />)}</div></section>)}
  </div>;
}
