import { extractText, getDocumentProxy } from 'unpdf';
import mammoth from 'mammoth';
import ExcelJS from 'exceljs';
import type { Kind } from './filetype.js';

export interface PageText { page: number; text: string; engine: string; confidence: number | null; sharpness?: number | null }

/** Text-layer extraction for born-digital formats (no OCR needed). */
export async function extractBornDigital(kind: Kind, buf: Buffer): Promise<PageText[]> {
  switch (kind) {
    case 'pdf': {
      const pdf = await getDocumentProxy(new Uint8Array(buf));
      const { text } = await extractText(pdf, { mergePages: false });
      return (text as string[]).map((t, i) => ({ page: i + 1, text: t.trim(), engine: 'pdf-text-layer', confidence: null }));
    }
    case 'docx': {
      const r = await mammoth.extractRawText({ buffer: buf });
      return [{ page: 1, text: r.value.trim(), engine: 'docx', confidence: null }];
    }
    case 'xlsx': {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buf as any);
      const pages: PageText[] = [];
      wb.eachSheet((ws, idx) => {
        const lines: string[] = [`Sheet: ${ws.name}`];
        ws.eachRow((row) => {
          const vals = (row.values as unknown[]).slice(1).map((v: any) => (v && typeof v === 'object' ? (v.result ?? v.text ?? '') : v ?? ''));
          lines.push(vals.join(' | '));
        });
        pages.push({ page: pages.length + 1, text: lines.join('\n'), engine: 'xlsx', confidence: null });
        void idx;
      });
      return pages;
    }
    case 'txt':
      return [{ page: 1, text: buf.toString('utf8').trim(), engine: 'text', confidence: null }];
    default:
      return [];
  }
}
