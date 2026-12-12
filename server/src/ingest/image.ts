import sharp from 'sharp';

// Keep memory predictable on small instances: no libvips operation cache, one thread per image.
sharp.cache(false);
sharp.concurrency(1);

/**
 * Server-side scan enhancement: EXIF auto-rotate, trim uniform borders (auto-crop),
 * flatten shadows/glare with normalisation, light sharpening, and size capping.
 * True perspective correction from detected quad corners is applied client-side when
 * the user adjusts corners; automatic quad detection is a planned native feature.
 */
/** iPhone photos (HEIC/HEVC): sharp's prebuilt libvips can't decode HEVC, so decode with libheif (WASM) first. */
function isHeic(buf: Buffer) {
  const ftyp = buf.subarray(4, 12).toString('latin1');
  return ftyp.startsWith('ftyp') && /heic|heix|hevc|heim|heis|mif1|msf1/.test(ftyp) && !/avif/.test(buf.subarray(8, 32).toString('latin1'));
}

async function openImage(input: Buffer) {
  if (isHeic(input)) {
    const { default: decode } = await import('heic-decode');
    const { width, height, data } = await decode({ buffer: input });
    // Re-encode losslessly so the rest of the pipeline (trim, resize) sees an ordinary image.
    const png = await sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), { raw: { width, height, channels: 4 } }).png({ compressionLevel: 1 }).toBuffer();
    return sharp(png);
  }
  return sharp(input, { failOn: 'none' }).rotate();
}

export async function enhanceScan(input: Buffer): Promise<{ image: Buffer; width: number; height: number }> {
  let img = await openImage(input);
  try {
    const trimmed = await img.clone().trim({ threshold: 30 }).toBuffer({ resolveWithObject: true });
    if (trimmed.info.width > 200 && trimmed.info.height > 200) img = sharp(trimmed.data);
  } catch { /* trim can fail on uniform images; keep original */ }
  const out = await img
    .resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true })
    .grayscale()
    .normalise({ lower: 2, upper: 98 })
    .sharpen({ sigma: 1 })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });
  return { image: out.data, width: out.info.width, height: out.info.height };
}
