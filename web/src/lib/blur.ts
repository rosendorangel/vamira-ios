/** The same measure and limit as the server (`server/src/ingest/image.ts`), so the hint before sending agrees with the check after it. */
const BLURRY_BELOW = 110;

/** True when a page photo looks too soft to read safely, null when this browser cannot open the picture. A hint only: it never stops anyone. */
export async function looksBlurry(url: string): Promise<boolean | null> {
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1200 / img.naturalWidth, 2400 / img.naturalHeight);
    const w = Math.round(img.naturalWidth * scale), h = Math.round(img.naturalHeight * scale);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, w, h);
    const px = g.getImageData(0, 0, w, h).data;
    c.width = c.height = 0; // iPhones are slow to give canvas memory back
    const grey = new Uint8Array(w * h);
    for (let i = 0; i < grey.length; i++) grey[i] = Math.round(0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2]);
    const hist = new Uint32Array(1021);
    let n = 0;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      hist[Math.abs(4 * grey[i] - grey[i - 1] - grey[i + 1] - grey[i - w] - grey[i + w])]++; n++;
    }
    let want = Math.max(1, Math.floor(n * 0.005));
    for (let v = 1020; v >= 0; v--) { want -= hist[v]; if (want <= 0) return v < BLURRY_BELOW; }
    return null;
  } catch { return null; }
}
