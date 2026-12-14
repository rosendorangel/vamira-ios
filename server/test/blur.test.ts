import { describe, it, expect } from 'vitest';
import sharp from 'sharp';
import { sharpness, BLUR_THRESHOLD } from '../src/ingest/image.js';
import { renderPage, HOMEOWNERS_POLICY } from '../src/scripts/fixtures.js';

describe('photo sharpness', () => {
  it('separates a crisp page from a soft one', async () => {
    const page = await renderPage(HOMEOWNERS_POLICY[0], { rotate: 2 });
    const crisp = await sharpness(sharp(page));
    const soft = await sharpness(sharp(await sharp(page).blur(1.2).jpeg({ quality: 70 }).toBuffer()));
    expect(crisp).toBeGreaterThan(BLUR_THRESHOLD + 50);
    expect(soft).toBeLessThan(BLUR_THRESHOLD);
  });
});
