import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { api } from '../api';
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

  useEffect(() => () => { streamRef.current?.getTracks().forEach((t) => t.stop()); pages.forEach((p) => URL.revokeObjectURL(p.url)); }, []); // eslint-disable-line

  async function startCamera() {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1920 } }, audio: false });
      streamRef.current = s;
      if (videoRef.current) { videoRef.current.srcObject = s; await videoRef.current.play(); }
      setCamera('on');
    } catch { setCamera('unavailable'); photoRef.current?.click(); }
  }
  function stopCamera() { streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null; setCamera('off'); }

  async function capture() {
    const v = videoRef.current!;
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d')!.drawImage(v, 0, 0);
    const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/jpeg', 0.92));
    addPages([new File([blob], `page-${pages.length + 1}.jpg`, { type: 'image/jpeg' })]);
  }

  const addPages = (files: File[]) => setPages((p) => [...p, ...files.map((f) => ({ id: crypto.randomUUID(), blob: f, url: URL.createObjectURL(f), name: f.name }))]);
  const move = (i: number, d: number) => setPages((p) => { const n = [...p]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x); return n; });
  const remove = (i: number) => setPages((p) => { URL.revokeObjectURL(p[i].url); return p.filter((_, j) => j !== i); });

  async function save() {
    setBusy(true);
    try {
      const fd = new FormData();
      pages.forEach((p, i) => fd.append('files', p.blob, `page-${i + 1}-${p.name}`));
      fd.append('combine', 'true');
      const r = await api.post(`/api/workspaces/${ws!.id}/documents`, fd);
      stopCamera();
      toast(r.documents[0].duplicate ? 'You already have this document. Opening it.' : 'Scan saved. Vamira is reading and filing it.');
      nav(`/documents/${r.documents[0].id}`);
    } catch (e: any) { toast(e.message); } finally { setBusy(false); }
  }

  async function uploadFiles(files: File[]) {
    if (!files.length) return;
    setBusy(true);
    try {
      const fd = new FormData();
      files.forEach((f) => fd.append('files', f, f.name));
      const r = await api.post(`/api/workspaces/${ws!.id}/documents`, fd);
      toast(`${r.documents.length} file${r.documents.length > 1 ? 's' : ''} uploaded. Processing has started.`);
      nav(r.documents.length === 1 ? `/documents/${r.documents[0].id}` : '/documents');
    } catch (e: any) { toast(e.message); } finally { setBusy(false); }
  }

  return (
    <div className="page" style={{ maxWidth: 880 }}>
      <div className="page-head">
        <div><h1>Scan</h1><div className="sub">Photograph each page. Vamira straightens the contrast, reads the text, names the file and files it in <b>{ws!.name}</b>.</div></div>
      </div>

      <div className="card card-pad">
        {camera === 'on' ? (
          <>
            <div className="scan-stage"><video ref={videoRef} playsInline muted /><div className="scan-guide" /></div>
            <div className="row" style={{ justifyContent: 'center', gap: 28, marginTop: 16 }}>
              <button className="btn ghost" onClick={stopCamera}>Close camera</button>
              <button className="shutter" onClick={capture} aria-label="Capture page" />
              <span className="muted num" style={{ width: 96 }}>{pages.length} page{pages.length === 1 ? '' : 's'}</span>
            </div>
          </>
        ) : (
          <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
            <video ref={videoRef} hidden playsInline muted />
            <button className="btn primary" onClick={startCamera}><I.camera width={16} />Open camera</button>
            <button className="btn" onClick={() => photoRef.current?.click()}><I.plus width={16} />Add photos of pages</button>
            {camera === 'unavailable' && <span className="muted">Live camera isn't available here, so your device's camera app will open instead.</span>}
          </div>
        )}
        <input ref={photoRef} type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => { addPages([...(e.target.files ?? [])]); e.target.value = ''; }} />

        {pages.length > 0 && (
          <div style={{ marginTop: 18 }}>
            <h2 className="section-title">Pages in this document</h2>
            <div className="thumbs">
              {pages.map((p, i) => (
                <div className="thumb" key={p.id}>
                  <img src={p.url} alt={`Page ${i + 1}`} /><span className="n">{i + 1}</span>
                  <div className="ctl">
                    <button className="btn ghost icon sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move earlier"><I.left width={14} /></button>
                    <button className="btn ghost icon sm" onClick={() => remove(i)} aria-label="Remove page"><I.x width={14} /></button>
                    <button className="btn ghost icon sm" disabled={i === pages.length - 1} onClick={() => move(i, 1)} aria-label="Move later"><I.right width={14} /></button>
                  </div>
                </div>
              ))}
            </div>
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 8 }}>
              <span className="faint" style={{ marginRight: 'auto', fontSize: 12.5 }}>Originals are kept untouched. An optimized PDF is created alongside them.</span>
              <button className="btn primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : `Save ${pages.length}-page document`}</button>
            </div>
          </div>
        )}
      </div>

      <h2 className="section-title" style={{ marginTop: 26 }}>Or upload files</h2>
      <div className={`dropzone ${over ? 'over' : ''}`} onClick={() => fileRef.current?.click()} role="button" tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && fileRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void uploadFiles([...e.dataTransfer.files]); }}>
        <I.upload width={22} height={22} />
        <div style={{ marginTop: 6, color: 'var(--text)' }}>Drop files here or click to browse</div>
        <div className="faint" style={{ fontSize: 12.5 }}>PDF, JPEG, PNG, HEIC, WEBP, DOCX, XLSX, TXT · each file becomes its own document</div>
      </div>
      <input ref={fileRef} type="file" multiple hidden accept=".pdf,.jpg,.jpeg,.png,.heic,.webp,.docx,.xlsx,.txt,.csv,.md" onChange={(e) => { void uploadFiles([...(e.target.files ?? [])]); e.target.value = ''; }} />

      <div className="card card-pad" style={{ marginTop: 22, fontSize: 13 }}>
        <div className="row" style={{ gap: 8, marginBottom: 6 }}><span className="badge accent">Now</span>Auto-rotate, border auto-crop, contrast and glare flattening, sharpening, multi-page PDF, local OCR</div>
        <div className="row" style={{ gap: 8 }}><span className="badge">Planned</span>Live edge detection with perspective correction (native iOS/Android), QR & barcode reading, email and cloud imports</div>
      </div>
    </div>
  );
}
