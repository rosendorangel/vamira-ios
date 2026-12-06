import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
import { createWorker, type Worker } from 'tesseract.js';

const require = createRequire(import.meta.url);
let workerP: Promise<Worker> | null = null;

/** Local OCR (Tesseract, English model bundled via npm). Document images never leave the server for OCR. */
function getWorker() {
  if (!workerP) {
    const langPath = path.join(path.dirname(require.resolve('@tesseract.js-data/eng/package.json')), '4.0.0_best_int');
    workerP = createWorker('eng', 1, { langPath, cachePath: path.join(os.tmpdir(), 'vamira-tess'), gzip: true });
  }
  return workerP;
}

export async function ocrImage(img: Buffer): Promise<{ text: string; confidence: number }> {
  const w = await getWorker();
  const r = await w.recognize(img);
  return { text: r.data.text.trim(), confidence: (r.data.confidence ?? 0) / 100 };
}

export async function shutdownOcr() {
  if (workerP) { const w = await workerP; await w.terminate(); workerP = null; }
}
