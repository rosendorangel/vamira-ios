import { extractText, getDocumentProxy } from 'unpdf';
import mammoth from 'mammoth';
import ExcelJS from 'exceljs';
import { hasUtf16Mark, type Kind } from './filetype.js';
import { UnreadableError } from '../lib/util.js';

export interface PageText { page: number; text: string; engine: string; confidence: number | null; sharpness?: number | null }

/** Word and Excel files are ZIP archives. Unpacked, a few MB can become many GB and take the server down. */
const MAX_UNPACKED = 150 * 1024 * 1024;

/** The unpacked size an archive declares, read from its directory without unpacking anything. */
export function unpackedSize(buf: Buffer): number {
  let end = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) if (buf.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error('not an archive');
  let at = buf.readUInt32LE(end + 16), total = 0;
  for (let n = buf.readUInt16LE(end + 10); n > 0; n--) {
    if (at + 46 > buf.length || buf.readUInt32LE(at) !== 0x02014b50) throw new Error('damaged archive');
    total += buf.readUInt32LE(at + 24); // 0xffffffff when the real size is 4 GB or more, which is over the limit too
    at += 46 + buf.readUInt16LE(at + 28) + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
  }
  return total;
}

function decodeText(buf: Buffer) {
  if (hasUtf16Mark(buf)) return new TextDecoder(buf[0] === 0xff ? 'utf-16le' : 'utf-16be').decode(buf);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { return new TextDecoder('windows-1252').decode(buf); }
}

/** Text-layer extraction for born-digital formats (no OCR needed). */
export async function extractBornDigital(kind: Kind, buf: Buffer): Promise<PageText[]> {
  if (kind === 'docx' || kind === 'xlsx') {
    let size: number;
    try { size = unpackedSize(buf); } catch { throw new UnreadableError(DAMAGED); }
    if (size > MAX_UNPACKED) throw new UnreadableError('This file unpacks to far more than Vamira can read. Save a smaller copy, or save it as a PDF.');
  }
  try { return await extract(kind, buf); }
  catch (e: any) {
    if (e?.name === 'PasswordException') throw new UnreadableError('This PDF is locked with a password. Save a copy without the password and add that.');
    throw new UnreadableError(DAMAGED, { cause: e });
  }
}
const DAMAGED = 'The file looks damaged. Try saving or scanning it again.';

async function extract(kind: Kind, buf: Buffer): Promise<PageText[]> {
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
      return [{ page: 1, text: decodeText(buf).trim(), engine: 'text', confidence: null }];
    default:
      return [];
  }
}
