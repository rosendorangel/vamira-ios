import { ApiError } from '../api';

/** iPhone and iPad. A recent iPad says it is a Mac, but a Mac has no touch screen. */
export const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** Whether this device can hand a file to its own share menu. */
export const canShareFiles = () => { try { return !!navigator.canShare?.({ files: [new File(['x'], 'x.pdf', { type: 'application/pdf' })] }); } catch { return false; } };

export async function fetchFile(url: string): Promise<File> {
  const res = await fetch(url, { credentials: 'same-origin' });
  if (res.status === 401) window.dispatchEvent(new Event('vamira:signed-out'));
  if (!res.ok) throw new ApiError(res.status, `Request failed (${res.status})`);
  const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? 'document';
  return new File([await res.blob()], name, { type: res.headers.get('content-type') ?? 'application/octet-stream' });
}

/** 'again' means the phone wants a fresh tap, which happens when the file took a while to arrive. */
export async function shareFile(file: File): Promise<'done' | 'again'> {
  try { await navigator.share({ files: [file] }); return 'done'; }
  catch (e: any) {
    if (e?.name === 'AbortError') return 'done'; // the person closed the menu
    if (e?.name === 'NotAllowedError') return 'again';
    throw e;
  }
}
