import { PDFDocument } from 'pdf-lib';

/** Builds a compressed multi-page PDF from enhanced page images (the optimized derivative). */
export async function imagesToPdf(pages: Buffer[]): Promise<Buffer> {
  const doc = await PDFDocument.create();
  doc.setProducer('Vamira');
  doc.setCreator('Vamira');
  for (const jpg of pages) {
    const img = await doc.embedJpg(jpg);
    const scale = Math.min(612 / img.width, 792 / img.height, 1);
    const w = img.width * scale, h = img.height * scale;
    const page = doc.addPage([w, h]);
    page.drawImage(img, { x: 0, y: 0, width: w, height: h });
  }
  return Buffer.from(await doc.save());
}
