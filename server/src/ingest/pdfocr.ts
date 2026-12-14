import { getDocumentProxy, renderPageAsImage } from 'unpdf';
import { enhanceScan } from './image.js';
import { ocrImage } from './ocr.js';
import type { PageText } from './extract.js';

/** Pages with less text than this are treated as scanned images and OCR'd. */
const MIN_TEXT_CHARS = 20;
/** Upper bound on pages OCR'd per document, to keep processing time predictable. */
export const MAX_OCR_PAGES = 60;

/**
 * Scanned PDFs: render pages that have no usable text layer and OCR them locally.
 * Pages that already carry text keep their text layer. Returns the merged page list.
 */
export async function ocrScannedPdfPages(buf: Buffer, pages: PageText[]): Promise<{ pages: PageText[]; skipped: number }> {
  const todo = pages.filter((p) => p.text.trim().length < MIN_TEXT_CHARS);
  if (!todo.length) return { pages, skipped: 0 };
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  const out = pages.map((p) => ({ ...p }));
  let done = 0;
  for (const p of todo) {
    if (done >= MAX_OCR_PAGES) break;
    const img = await renderPageAsImage(pdf, p.page, {
      canvasImport: () => import('@napi-rs/canvas'),
      width: 2000,
      format: 'jpeg',
      quality: 0.9,
    });
    const enhanced = await enhanceScan(Buffer.from(img));
    const o = await ocrImage(enhanced.image);
    out[p.page - 1] = { page: p.page, text: o.text, engine: 'tesseract-local-pdf', confidence: o.confidence, sharpness: enhanced.sharpness };
    done++;
  }
  return { pages: out, skipped: todo.length - done };
}
