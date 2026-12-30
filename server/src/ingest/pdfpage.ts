import { getDocumentProxy, renderPageAsImage } from 'unpdf';

/** Wide enough to read small print when zoomed in on a phone. */
const WIDTH = 1600;
/** An unusually long page is drawn smaller instead of filling the memory. */
const MAX_PIXELS = 10_000_000;

/** Drawing a page is heavy work, so pages are drawn one after another however many are asked for. */
let last: Promise<unknown> = Promise.resolve();

/** One page of a PDF as a picture. iPhones show only the first page of a PDF inside another page. Null when there is no such page. */
export function pdfPageImage(buf: Buffer, pageNo: number): Promise<Buffer | null> {
  const mine = last.then(() => draw(buf, pageNo));
  last = mine.catch(() => {});
  return mine;
}

async function draw(buf: Buffer, pageNo: number): Promise<Buffer | null> {
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  try {
    if (pageNo < 1 || pageNo > pdf.numPages) return null;
    const { width, height } = (await pdf.getPage(pageNo)).getViewport({ scale: 1 });
    const scale = Math.min(WIDTH / width, Math.sqrt(MAX_PIXELS / (width * height)));
    return Buffer.from(await renderPageAsImage(pdf, pageNo, { canvasImport: () => import('@napi-rs/canvas'), scale, format: 'jpeg', quality: 0.85 }));
  } finally { await pdf.loadingTask.destroy(); }
}
