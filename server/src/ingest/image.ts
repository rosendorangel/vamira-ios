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
export async function enhanceScan(input: Buffer): Promise<{ image: Buffer; width: number; height: number }> {
  let img = sharp(input, { failOn: 'none' }).rotate();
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
