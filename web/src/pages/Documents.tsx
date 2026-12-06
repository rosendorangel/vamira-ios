import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api, type Doc } from '../api';
import { useApp, usePoll } from '../state';
import { DocRow, Empty, StatusBadge, Confidence, fmtDate } from '../components/ui';
import { I } from '../icons';

type View = 'list' | 'grid' | 'folders' | 'timeline' | 'entities';

export default function Documents() {
  const { ws } = useApp();
  const [params, setParams] = useSearchParams();
  const [docs, setDocs] = useState<Doc[]>([]);
  const [cats, setCats] = useState<any[]>([]);
  const [view, setView] = useState<View>(() => (localStorage.getItem('vamira.view') as View) ?? 'list');
  const [q, setQ] = useState(params.get('q') ?? '');
  const [results, setResults] = useState<any[] | null>(null);
  const status = params.get('status') ?? '';
  const category = params.get('category') ?? '';
  const sort = params.get('sort') ?? 'created';
  const trash = params.get('trash') === '1';

  const load = useCallback(() => {
    const qs = new URLSearchParams({ ...(status && { status }), ...(category && { category }), sort, ...(trash && { trash: '1' }) });
    void api.get(`/api/workspaces/${ws!.id}/documents?${qs}`).then((r) => setDocs(r.documents));
  }, [ws, status, category, sort, trash]);
  useEffect(load, [load]);
  useEffect(() => { void api.get(`/api/workspaces/${ws!.id}/categories`).then((r) => setCats(r.categories)); }, [ws]);
  usePoll(load, docs.some((d) => d.status === 'processing'));
  useEffect(() => { localStorage.setItem('vamira.view', view); }, [view]);

  async function search(e?: React.FormEvent) {
    e?.preventDefault();
    if (!q.trim()) { setResults(null); return; }
    const r = await api.get(`/api/workspaces/${ws!.id}/search?q=${encodeURIComponent(q)}${category ? `&category=${category}` : ''}`);
    setResults(r.results);
  }
  const setParam = (k: string, v: string) => { const p = new URLSearchParams(params); v ? p.set(k, v) : p.delete(k); setParams(p); };

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>{trash ? 'Trash' : 'Documents'}</h1><div className="sub">{docs.length} {trash ? 'in Trash' : 'documents'} in {ws!.name}</div></div>
        <div className="actions">
          <div className="segmented" role="tablist" aria-label="View">
            {([['list', 'list'], ['grid', 'grid'], ['folders', 'folder'], ['timeline', 'clock'], ['entities', 'link']] as const).map(([v, icon]) => {
              const Icon = I[icon];
              return <button key={v} className={view === v ? 'on' : ''} onClick={() => setView(v)} title={v[0].toUpperCase() + v.slice(1)} aria-label={`${v} view`}><Icon width={15} /></button>;
            })}
          </div>
          <Link to="/scan" className="btn primary"><I.plus width={16} />Add</Link>
        </div>
      </div>

      <form className="row" style={{ marginBottom: 14, flexWrap: 'wrap' }} onSubmit={search}>
        <div className="askbar" style={{ flex: '1 1 320px', height: 40, boxShadow: 'none' }}>
          <I.search className="faint" width={16} />
          <input value={q} onChange={(e) => { setQ(e.target.value); if (!e.target.value) setResults(null); }} placeholder="Search by meaning, e.g. “refrigerator warranty”" aria-label="Search documents" />
        </div>
        <select className="select" style={{ width: 'auto' }} value={status} onChange={(e) => setParam('status', e.target.value)} aria-label="Status filter">
          <option value="">All statuses</option><option value="filed">Filed</option><option value="needs_review">Needs review</option><option value="processing">Processing</option><option value="failed">Failed</option>
        </select>
        <select className="select" style={{ width: 'auto' }} value={category} onChange={(e) => setParam('category', e.target.value)} aria-label="Category filter">
          <option value="">All categories</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.count})</option>)}
        </select>
        <select className="select" style={{ width: 'auto' }} value={sort} onChange={(e) => setParam('sort', e.target.value)} aria-label="Sort">
          <option value="created">Recently added</option><option value="date">Document date</option><option value="title">Title</option><option value="name">File name</option>
        </select>
        <button type="button" className={`btn ${trash ? '' : 'ghost'}`} onClick={() => setParam('trash', trash ? '' : '1')}><I.trash width={15} />Trash</button>
      </form>

      {results ? (
        <div className="card list">
          {results.length ? results.map((r) => (
            <Link key={r.documentId} to={`/documents/${r.documentId}?page=${r.page}`} className="list-row">
              <div className="doc-icon">p.{r.page}</div>
              <div style={{ minWidth: 0 }}><div className="row-title">{r.title}</div><div className="row-meta">…{r.text.slice(0, 160)}…</div></div>
              <span className="faint">{r.category}</span>
            </Link>)) : <Empty icon="search" title="No matches">Try different words, or ask the assistant.</Empty>}
        </div>
      ) : !docs.length ? (
        <div className="card"><Empty icon={trash ? 'trash' : 'docs'} title={trash ? 'Trash is empty' : 'No documents match'}>{trash ? '' : <Link to="/scan" style={{ color: 'var(--accent)' }}>Scan or upload a document</Link>}</Empty></div>
      ) : view === 'list' ? <div className="card list">{docs.map((d) => <DocRow key={d.id} d={d} />)}</div>
        : view === 'grid' ? <GridView docs={docs} />
        : view === 'folders' ? <FolderView docs={docs} cats={cats} />
        : view === 'timeline' ? <TimelineView docs={docs} />
        : <EntityView docs={docs} />}
    </div>
  );
}

function GridView({ docs }: { docs: Doc[] }) {
  return <div className="grid-view">{docs.map((d) => (
    <Link key={d.id} to={`/documents/${d.id}`} className="card tile">
      <div className="row" style={{ justifyContent: 'space-between' }}><span className="faint" style={{ fontSize: 12 }}>{d.category ?? 'Unfiled'}</span>{d.status !== 'filed' && <StatusBadge status={d.status} />}</div>
      <div style={{ fontWeight: 600, lineHeight: 1.3 }}>{d.title ?? d.originalFilename}</div>
      <div className="muted" style={{ fontSize: 12.5, marginTop: 'auto' }}>{d.issuer ?? '—'}<br />{fmtDate(d.docDate)}</div>
      {d.status === 'filed' && <Confidence value={d.confidence} />}
    </Link>))}</div>;
}

function FolderView({ docs, cats }: { docs: Doc[]; cats: any[] }) {
  const groups = useMemo(() => cats.map((c) => ({ c, items: docs.filter((d) => d.categoryId === c.id) })).filter((g) => g.items.length), [docs, cats]);
  const unfiled = docs.filter((d) => !d.categoryId);
  return <div className="stack">
    {groups.map((g) => <section key={g.c.id}><h2 className="section-title"><I.folder width={14} />{g.c.name} · {g.items.length}</h2><div className="card list">{g.items.map((d) => <DocRow key={d.id} d={d} />)}</div></section>)}
    {unfiled.length > 0 && <section><h2 className="section-title">Not yet filed</h2><div className="card list">{unfiled.map((d) => <DocRow key={d.id} d={d} />)}</div></section>}
  </div>;
}

function TimelineView({ docs }: { docs: Doc[] }) {
  const sorted = [...docs].sort((a, b) => (b.docDate ?? b.createdAt).localeCompare(a.docDate ?? a.createdAt));
  const groups = new Map<string, Doc[]>();
  for (const d of sorted) { const k = new Date((d.docDate ?? d.createdAt.slice(0, 10)) + 'T00:00:00').toLocaleDateString(undefined, { month: 'long', year: 'numeric' }); groups.set(k, [...(groups.get(k) ?? []), d]); }
  return <div>{[...groups].map(([k, items]) => <div key={k}><div className="timeline-month">{k}</div><div className="card list">{items.map((d) => <DocRow key={d.id} d={d} />)}</div></div>)}</div>;
}

/** Phase 1 entity view groups by issuing organisation. Full entity graph (assets, properties, people) is Phase 2. */
function EntityView({ docs }: { docs: Doc[] }) {
  const groups = new Map<string, Doc[]>();
  for (const d of docs) { const k = d.issuer ?? 'Unknown organisation'; groups.set(k, [...(groups.get(k) ?? []), d]); }
  return <div className="stack">
    <div className="sim" style={{ alignSelf: 'flex-start' }}>Organisations only for now. Assets, properties and people links arrive in Phase 2.</div>
    {[...groups].sort((a, b) => b[1].length - a[1].length).map(([k, items]) => <section key={k}><h2 className="section-title">{k} · {items.length}</h2><div className="card list">{items.map((d) => <DocRow key={d.id} d={d} />)}</div></section>)}
  </div>;
}
