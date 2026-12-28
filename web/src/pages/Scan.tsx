import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { PageHead } from '../components/ui';
import { plural } from '../lib/format';
import { api, ApiError } from '../api';
import { useApp } from '../state';
import { I } from '../icons';

interface Page { id: string; blob: Blob; url: string; name: string }

export default function Scan() {
  const { ws, toast } = useApp();
  const nav = useNavigate();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [camera, setCamera] = useState<'off' | 'on' | 'unavailable'>('off');
  const [pages, setPages] = useState<Page[]>([]);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => () => { streamRef.current?.getTracks().forEach((t) => t.stop()); pages.forEach((p) => URL.revokeObjectURL(p.url)); }, []); // eslint-disable-line

  async function startCamera() {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1920 } }, audio: false });
      streamRef.current = s;
      setReady(false); setCamera('on');
    } catch { setCamera('unavailable'); cameraRef.current?.click(); }
  }
  // The preview only exists once the camera is on, so the stream is attached after that render.
  useEffect(() => {
    const v = videoRef.current;
    if (camera !== 'on' || !v || !streamRef.current) return;
    v.srcObject = streamRef.current;
    void v.play().catch(() => {});
  }, [camera]);
  function stopCamera() { streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null; setCamera('off'); }

  async function capture() {
    const v = videoRef.current;
    if (!v?.videoWidth) return; // no picture yet: never add a blank page
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d')!.drawImage(v, 0, 0);
    const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/jpeg', 0.92));
    addPages([new File([blob], `page-${pages.length + 1}.jpg`, { type: 'image/jpeg' })]);
  }

  const addPages = (files: File[]) => setPages((p) => [...p, ...files.map((f) => ({ id: crypto.randomUUID(), blob: f, url: URL.createObjectURL(f), name: f.name }))]);
  const move = (i: number, d: number) => setPages((p) => { const n = [...p]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x); return n; });
  const remove = (i: number) => setPages((p) => { URL.revokeObjectURL(p[i].url); return p.filter((_, j) => j !== i); });

  const fail = (e: any) => setErr(`Nothing was added. ${e instanceof ApiError ? e.message : "Vamira can't reach your server."}`);

  async function save() {
    setBusy(true); setErr('');
    try {
      const fd = new FormData();
      pages.forEach((p, i) => fd.append('files', p.blob, `page-${i + 1}-${p.name}`));
      fd.append('combine', 'true');
      const r = await api.post(`/api/workspaces/${ws!.id}/documents`, fd);
      stopCamera();
      toast(r.documents[0].duplicate ? 'You already have this document. Opening it.' : 'Scan saved. Vamira is reading and filing it.');
      nav(`/documents/${r.documents[0].id}`);
    } catch (e: any) { fail(e); } finally { setBusy(false); }
  }

  async function uploadFiles(files: File[]) {
    if (!files.length || busy) return;
    setBusy(true); setErr('');
    try {
      const fd = new FormData();
      files.forEach((f) => fd.append('files', f, f.name));
      const r = await api.post(`/api/workspaces/${ws!.id}/documents`, fd);
      const known = r.documents.filter((d: { duplicate: boolean }) => d.duplicate).length, fresh = r.documents.length - known;
      toast(!fresh ? (known === 1 ? 'You already have this document. Opening it.' : `You already have all ${known} of these. Nothing was added twice.`)
        : `${plural(fresh, 'file')} uploaded. Vamira is reading ${fresh === 1 ? 'it' : 'them'} now.${known ? ` ${known} you already had ${known === 1 ? 'was' : 'were'} skipped.` : ''}`);
      nav(r.documents.length === 1 ? `/documents/${r.documents[0].id}` : '/documents');
    } catch (e: any) { fail(e); } finally { setBusy(false); }
  }

  return (
    <div className="page narrow">
      <PageHead title="Scan" sub={<>Vamira reads it, names it and files it in <b>{ws!.name}</b>. Your original is kept untouched.</>} />
      {err && <div className="notice danger" role="alert"><I.alert width={16} aria-hidden="true" /><span>{err}{pages.length > 0 && ' Your pages are still here.'}</span></div>}

      <div className="card card-pad">
        {camera === 'on' ? (
          <>
            <div className="scan-stage"><video ref={videoRef} playsInline muted onLoadedData={() => setReady(true)} aria-label="Camera preview" />{ready ? <div className="scan-guide" /> : <p className="scan-wait">Starting camera…</p>}</div>
            <div className="scan-controls">
              <button className="btn ghost" onClick={stopCamera}>Close camera</button>
              <button className="shutter" onClick={capture} disabled={!ready} aria-label="Capture page" />
              <span className="muted num" role="status">{plural(pages.length, 'page')}</span>
            </div>
          </>
        ) : (
          <div className="scan-start">
            <button className="btn primary" onClick={startCamera}><I.camera width={16} aria-hidden="true" />Open camera</button>
            <button className="btn" onClick={() => photoRef.current?.click()}><I.plus width={16} aria-hidden="true" />Choose photos</button>
            <p className="hint" role="status">{camera === 'unavailable' ? "Vamira can't use the camera here. Allow camera access in your browser, or choose photos instead." : 'Several pages become one document.'}</p>
          </div>
        )}
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { addPages([...(e.target.files ?? [])]); e.target.value = ''; }} />
        <input ref={photoRef} type="file" accept="image/*" multiple hidden onChange={(e) => { addPages([...(e.target.files ?? [])]); e.target.value = ''; }} />

        {pages.length > 0 && (
          <div className="scan-pages">
            <h2 className="section-title">Pages in this document</h2>
            <div className="thumbs">
              {pages.map((p, i) => (
                <div className="thumb" key={p.id}>
                  <img src={p.url} alt={`Page ${i + 1}`} /><span className="n">{i + 1}</span>
                  <div className="ctl">
                    <button className="btn ghost icon sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move page ${i + 1} earlier`}><I.left width={14} aria-hidden="true" /></button>
                    <button className="btn ghost icon sm" onClick={() => remove(i)} aria-label={`Remove page ${i + 1}`}><I.x width={14} aria-hidden="true" /></button>
                    <button className="btn ghost icon sm" disabled={i === pages.length - 1} onClick={() => move(i, 1)} aria-label={`Move page ${i + 1} later`}><I.right width={14} aria-hidden="true" /></button>
                  </div>
                </div>
              ))}
            </div>
            <div className="row between wrap">
              <span className="hint">Vamira also makes one PDF from these pages.</span>
              <button className="btn primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : `Save ${pages.length}-page document`}</button>
            </div>
          </div>
        )}
      </div>

      <h2 className="section-title section-gap">Or upload files</h2>
      <button type="button" className={`dropzone ${over ? 'over' : ''}`} onClick={() => fileRef.current?.click()} aria-disabled={busy} aria-describedby="upload-hint"
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void uploadFiles([...e.dataTransfer.files]); }}>
        <I.upload width={22} height={22} aria-hidden="true" />
        <span className="dropzone-title" role="status">{busy && !pages.length ? 'Uploading…' : <><span className="desktop-only">Drop files here or browse</span><span className="mobile-only">Choose files</span></>}</span>
      </button>
      <p className="hint" id="upload-hint">PDF, JPEG, PNG, HEIC, WEBP, DOCX, XLSX or TXT. Each file becomes its own document. Vamira reads the first 60 pages of a scanned PDF.</p>
      <input ref={fileRef} type="file" multiple hidden accept=".pdf,.jpg,.jpeg,.png,.heic,.webp,.docx,.xlsx,.txt,.csv,.md" onChange={(e) => { void uploadFiles([...(e.target.files ?? [])]); e.target.value = ''; }} />
    </div>
  );
}
