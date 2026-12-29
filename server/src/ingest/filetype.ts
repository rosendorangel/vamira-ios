/** Detect type from magic bytes; never trust the client-supplied MIME type alone. */
export type Kind = 'pdf' | 'jpeg' | 'png' | 'heic' | 'webp' | 'docx' | 'xlsx' | 'txt';

export const KIND_MIME: Record<Kind, string> = {
  pdf: 'application/pdf', jpeg: 'image/jpeg', png: 'image/png', heic: 'image/heic', webp: 'image/webp',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', txt: 'text/plain',
};

export function detectKind(buf: Buffer, filename: string): Kind | null {
  const name = filename.toLowerCase();
  if (buf.subarray(0, 5).toString('latin1') === '%PDF-') return 'pdf';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp';
  const ftyp = buf.subarray(4, 12).toString('latin1');
  if (ftyp.startsWith('ftyp') && /heic|heix|mif1|msf1|hevc/.test(ftyp)) return 'heic';
  if (buf[0] === 0x50 && buf[1] === 0x4b) { // ZIP container
    if (name.endsWith('.docx')) return 'docx';
    if (name.endsWith('.xlsx')) return 'xlsx';
    return null;
  }
  if (name.endsWith('.txt') || name.endsWith('.md') || name.endsWith('.csv')) {
    // reject binary content masquerading as text
    if (hasUtf16Mark(buf)) return 'txt';
    const sample = buf.subarray(0, 4096);
    if (sample.includes(0)) return null;
    return 'txt';
  }
  return null;
}

/** Windows Notepad's "Unicode" files start with this mark and hold a zero in every other byte. */
export const hasUtf16Mark = (buf: Buffer) => (buf[0] === 0xff && buf[1] === 0xfe) || (buf[0] === 0xfe && buf[1] === 0xff);

export const isImage = (k: Kind) => k === 'jpeg' || k === 'png' || k === 'heic' || k === 'webp';
