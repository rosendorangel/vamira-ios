import { useEffect, useRef, useState } from 'react';
import { FilingMany, FilingOne, Uploading, type Sent } from '../components/Filing';
import { PageSheet } from '../components/PageSheet';
import { PageHead } from '../components/ui';
import { looksBlurry } from '../lib/blur';
import { captureIn, moveCapture, setCapture, useCaptures, useStored, waiting, type Page } from '../lib/capture';
import { plural } from '../lib/format';
import { api, ApiError } from '../api';
import { useApp } from '../state';
import { I } from '../icons';

export default function Scan() {
  const { ws, workspaces } = useApp();
  const captures = useCaptures(), stored = useStored();
  const { pages, busy, err, draft, sent, refused } = captures.get(ws!.id) ?? captureIn(ws!.id);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [camera, setCamera] = useState<'off' | 'on' | 'unavailable' | 'interrupted'>('off');
  const [over, setOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [ready, setReady] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  /** The one place progress is announced. */
  const [said, setSaid] = useState('');
  const startRef = useRef<HTMLButtonElement>(null), retryRef = useRef<HTMLButtonElement>(null), panel = useRef<HTMLDivElement>(null);
  useEffect(() => { if (err) retryRef.current?.focus(); }, [err]);
  useEffect(() => { if (busy) panel.current?.focus({ preventScroll: true }); }, [busy]);

  /** The page open in the large view, and the page the next photo will replace. */
  const [viewing, setViewing] = useState<string | null>(null);
  const [retaking, setRetaking] = useState<string | null>(null);
  const retakeNo = pages.findIndex((p) => p.id === retaking) + 1;
  const shown = pages.findIndex((p) => p.id === viewing);

  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  useEffect(() => () => { streamRef.current?.getTracks().forEach((t) => t.stop()); setCapture(ws!.id, { sent: null, refused: [] }); }, []); // eslint-disable-line

  /** `again` is a restart nobody tapped for, so it never opens the photo picker by itself. */
  async function startCamera(again = false) {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1920 } }, audio: false });
      // The page was left while the phone was still asking: never leave the camera running.
      if (!here.current) return s.getTracks().forEach((t) => t.stop());
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = s;
      setReady(false); setStream(s); setCamera('on');
    } catch { if (again) { stopCamera(); setCamera('interrupted'); } else { setCamera('unavailable'); cameraRef.current?.click(); } }
  }
  // The preview only exists once the camera is on, so the stream is attached after that render.
  useEffect(() => {
    const v = videoRef.current;
    if (camera !== 'on' || !v || !stream) return;
    v.srcObject = stream;
    void v.play().catch(() => {});
    // A call, the lock screen or another app takes the camera away. Until it is back, the picture is old or black and must not become a page.
    const track = stream.getVideoTracks()[0];
    let timer = 0;
    const check = () => {
      window.clearTimeout(timer);
      if (document.visibilityState !== 'visible') return;
      // The phone often gives the camera back by itself a moment later.
      timer = window.setTimeout(() => { if (track.readyState === 'live' && !track.muted) { void v.play().catch(() => {}); setReady(v.videoWidth > 0); } else void startCamera(true); }, 700);
    };
    const lost = () => { setReady(false); check(); };
    track.addEventListener('mute', lost); track.addEventListener('ended', lost); track.addEventListener('unmute', check);
    document.addEventListener('visibilitychange', check);
    return () => { window.clearTimeout(timer); track.removeEventListener('mute', lost); track.removeEventListener('ended', lost); track.removeEventListener('unmute', check); document.removeEventListener('visibilitychange', check); };
  }, [camera, stream]); // eslint-disable-line
  function stopCamera() { streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null; setStream(null); setCamera('off'); }

  async function capture() {
    const v = videoRef.current;
    if (!v?.videoWidth || !ready) return; // no live picture: never add a blank page
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d')!.drawImage(v, 0, 0);
    const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/jpeg', 0.92));
    fromCamera([new File([blob], `page-${pages.length + 1}.jpg`, { type: 'image/jpeg' })]);
  }

  const setPages = (f: (p: Page[]) => Page[]) => setCapture(ws!.id, (c) => ({ pages: f(c.pages) }));
  const asPage = (f: File): Page => ({ id: crypto.randomUUID(), blob: f, url: URL.createObjectURL(f), name: f.name });
  const addPages = (files: File[]) => setPages((p) => [...p, ...files.map(asPage)]);
  /** A photo just taken: a new page, or the new version of the page being retaken, shown large so it can be checked. */
  function fromCamera(files: File[]) {
    if (!files.length) return;
    if (!retakeNo) return addPages(files);
    const fresh = asPage(files[0]);
    setPages((p) => p.map((x) => { if (x.id !== retaking) return x; URL.revokeObjectURL(x.url); return fresh; }));
    stopCamera(); setRetaking(null); setViewing(fresh.id);
  }
  const retake = (id: string) => { setViewing(null); setRetaking(id); if (camera !== 'on') void startCamera(); };
  // Each photo is measured once, one after another.
  const measuring = useRef(false);
  useEffect(() => {
    const next = pages.find((p) => p.blurry === undefined);
    if (!next || measuring.current) return;
    measuring.current = true;
    void looksBlurry(next.url).then((blurry) => { measuring.current = false; setPages((p) => p.map((x) => (x.id === next.id ? { ...x, blurry } : x))); });
  }, [pages]); // eslint-disable-line
  const move = (i: number, d: number) => setPages((p) => { const n = [...p]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x); return n; });
  const remove = (i: number) => setPages((p) => { URL.revokeObjectURL(p[i].url); return p.filter((_, j) => j !== i); });

  /** Sends the files and keeps them until the server has answered. Sending the same files again never makes a second copy: the server knows them. */
  async function send(files: File[], combine: boolean) {
    if (!files.length || busy) return;
    const id = ws!.id; // the answer belongs here, even if the person has moved on by then
    stopCamera(); setRetaking(null); setCapture(id, { busy: true, err: '', refused: [], draft: { files, combine } }); setSaid('Uploading.');
    try {
      const fd = new FormData();
      files.forEach((f) => fd.append('files', f, f.name));
      if (combine) fd.append('combine', 'true');
      const r = await api.post<{ documents: Sent[]; rejected: { name: string; error: string }[] }>(`/api/workspaces/${id}/documents`, fd);
      if (combine) pages.forEach((p) => URL.revokeObjectURL(p.url));
      setCapture(id, { busy: false, draft: null, sent: r.documents, refused: r.rejected.map((x) => x.error), ...(combine ? { pages: [] } : {}) });
    } catch (e: any) {
      setSaid('');
      // The files themselves are the problem: offering to send them again would only fail again.
      if (e instanceof ApiError && [400, 413, 415].includes(e.status)) setCapture(id, { busy: false, draft: null, refused: [e.message] });
      else setCapture(id, { busy: false, err: e instanceof ApiError ? e.message : "Vamira can't reach your server." });
    }
  }
  const save = () => send(pages.map((p, i) => new File([p.blob], `page-${i + 1}-${p.name}`, { type: p.blob.type })), true);
  const uploadFiles = (files: File[]) => send(files, false);
  const more = () => { setCapture(ws!.id, { sent: null, refused: [] }); setSaid(''); requestAnimationFrame(() => startRef.current?.focus()); };

  return (
    <div className="page narrow">
      <PageHead title="Scan" sub="Vamira reads it, names it and files it. Your original is kept untouched." />
      <p className="destination"><span className={`ws-dot ${ws!.kind === 'business' ? 'business' : ''}`} aria-hidden="true" /><span>Goes to <b>{ws!.name}</b>{ws!.name.toLowerCase() !== ws!.kind && ` (${ws!.kind === 'personal' ? 'Personal' : 'Business'})`}. To use another workspace, switch before you add pages.</span></p>
      {!busy && workspaces.filter((w) => w.id !== ws!.id).map((w) => {
        const { pages: p, files: f } = waiting(captures.get(w.id));
        const what = [p && plural(p, 'page'), f && plural(f, 'file')].filter(Boolean).join(' and ');
        return what && <div key={w.id} className="notice" role="status"><I.layers width={16} aria-hidden="true" /><span>{what} not uploaded yet. Still waiting in <b>{w.name}</b>.</span><button type="button" className="btn sm" onClick={() => moveCapture(w.id, ws!.id)}>Move to {ws!.name}</button></div>;
      })}
      <p className="sr-only" role="status">{said}</p>
      {err && draft && <div className="notice danger" role="alert"><I.alert width={16} aria-hidden="true" /><span>Upload didn't finish. {err} {draft.combine ? 'Your pages are still here, in order.' : draft.files.length === 1 ? `${draft.files[0].name} is still here.` : `Your ${draft.files.length} files are still here.`}</span><button ref={retryRef} type="button" className="btn sm" onClick={() => (draft.combine ? save() : uploadFiles(draft.files))}>Try again</button></div>}
      {refused.length > 0 && <div className="notice danger" role="alert"><I.alert width={16} aria-hidden="true" /><div className="refused"><b>{refused.length === 1 ? 'Not added' : `${refused.length} files not added`}</b><ul>{refused.map((x, i) => <li key={i}>{x}</li>)}</ul></div><button type="button" className="btn sm" onClick={() => setCapture(ws!.id, { refused: [] })}>Dismiss</button></div>}
      {(busy || sent) && <div ref={panel} tabIndex={-1} className="filing-panel">
        {busy || !sent ? <Uploading count={draft?.files.length ?? 1} /> : sent.length === 1 ? <FilingOne wsId={ws!.id} sent={sent[0]} say={setSaid} onMore={more} /> : <FilingMany wsId={ws!.id} sent={sent} say={setSaid} onMore={more} />}
      </div>}
      {!busy && !sent && <>

      <div className="card card-pad">
        {retakeNo > 0 && <div className="notice" role="status"><I.camera width={16} aria-hidden="true" /><span>Retaking page {retakeNo}. The old photo stays until you take the new one.</span><button type="button" className="btn sm" onClick={() => { setRetaking(null); stopCamera(); }}>Cancel</button></div>}
        {camera === 'on' ? (
          <>
            <div className="scan-stage"><video ref={videoRef} playsInline muted onLoadedData={() => setReady(true)} aria-label="Camera preview" />{ready ? <div className="scan-guide" /> : <p className="scan-wait" role="status">Starting camera…</p>}</div>
            <div className="scan-controls">
              <button className="btn ghost" onClick={stopCamera}>Close camera</button>
              <button className="shutter" onClick={capture} disabled={!ready} aria-label={retakeNo ? `Retake page ${retakeNo}` : 'Capture page'} />
              <span className="muted num" role="status">{plural(pages.length, 'page')}</span>
            </div>
          </>
        ) : (
          <div className="scan-start">
            <button ref={startRef} className="btn primary" onClick={() => startCamera()}><I.camera width={16} aria-hidden="true" />Open camera</button>
            <button className="btn" onClick={() => photoRef.current?.click()}><I.plus width={16} aria-hidden="true" />Choose photos</button>
            <p className="hint" role="status">{camera === 'unavailable' ? "Vamira can't use the camera here. Allow camera access in your browser, or choose photos instead." : camera === 'interrupted' ? 'The camera was interrupted. Your pages are still here. Open it again to go on.' : 'Several pages become one document.'}</p>
          </div>
        )}
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { fromCamera([...(e.target.files ?? [])]); e.target.value = ''; }} />
        <input ref={photoRef} type="file" accept="image/*" multiple hidden onChange={(e) => { addPages([...(e.target.files ?? [])]); e.target.value = ''; }} />

        {pages.length > 0 && (
          <div className="scan-pages">
            <h2 className="section-title">Pages in this document</h2>
            <div className="thumbs">
              {pages.map((p, i) => (
                <div className="thumb" key={p.id}>
                  <button type="button" className="thumb-open" onClick={() => setViewing(p.id)}><img src={p.url} alt="" /><span className="sr-only">Look at page </span><span className="n">{i + 1}</span>{p.blurry && <span className="badge warn">Blurry?</span>}</button>
                  <div className="ctl">
                    <button className="btn ghost icon sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move page ${i + 1} earlier`}><I.left width={14} aria-hidden="true" /></button>
                    <button className="btn ghost icon sm" onClick={() => remove(i)} aria-label={`Remove page ${i + 1}`}><I.x width={14} aria-hidden="true" /></button>
                    <button className="btn ghost icon sm" disabled={i === pages.length - 1} onClick={() => move(i, 1)} aria-label={`Move page ${i + 1} later`}><I.right width={14} aria-hidden="true" /></button>
                  </div>
                </div>
              ))}
            </div>
            <div className="row between wrap">
              <span className="hint">Vamira also makes one PDF from these pages. Tap a page to check it. {stored === false ? "This device can't store them, so keep Vamira open until you save." : stored ? 'They stay on this device until you save or sign out.' : ''}</span>
              <button className="btn primary" onClick={save}>{`Save ${pages.length}-page document`}</button>
            </div>
          </div>
        )}
      </div>

      <h2 className="section-title section-gap">Or upload files</h2>
      <button type="button" className={`dropzone ${over ? 'over' : ''}`} onClick={() => fileRef.current?.click()} aria-describedby="upload-hint"
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void uploadFiles([...e.dataTransfer.files]); }}>
        <I.upload width={22} height={22} aria-hidden="true" />
        <span className="dropzone-title"><span className="desktop-only">Drop files here or browse</span><span className="mobile-only">Choose files</span></span>
      </button>
      <p className="hint" id="upload-hint">PDF, JPEG, PNG, HEIC, WEBP, DOCX, XLSX or TXT. Each file becomes its own document. Vamira reads the first 60 pages of a scanned PDF.</p>
      <input ref={fileRef} type="file" multiple hidden accept=".pdf,.jpg,.jpeg,.png,.heic,.webp,.docx,.xlsx,.txt,.csv,.md" onChange={(e) => { void uploadFiles([...(e.target.files ?? [])]); e.target.value = ''; }} />
      </>}
      {shown >= 0 && !busy && <PageSheet title={`Page ${shown + 1} of ${pages.length}`} src={pages[shown].url} alt={`Page ${shown + 1}`} onClose={() => setViewing(null)}
        onPrev={shown > 0 ? () => setViewing(pages[shown - 1].id) : undefined} onNext={shown < pages.length - 1 ? () => setViewing(pages[shown + 1].id) : undefined}
        note={pages[shown].blurry && <div className="notice warn" role="status"><I.alert width={16} aria-hidden="true" /><span>This looks blurry, so numbers could be misread. Zoom in to check, or retake it.</span></div>}>
        <button type="button" className="btn primary" onClick={() => retake(pages[shown].id)}>Retake</button>
        <button type="button" className="btn ghost" onClick={() => { const near = pages[shown + 1] ?? pages[shown - 1]; remove(shown); setViewing(near?.id ?? null); }}>Remove</button>
      </PageSheet>}
    </div>
  );
}
