/**
 * Fixes material PNGs corrupted by wrong bmp-js (ABGR) → sharp (RGBA) conversion.
 * Usage: node scripts/fix-material-png-channels.mjs
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(__dirname, '../public/assets/material-sources');

/** Undo botched ABGR-as-RGBA + R/B swap from earlier conversion attempts. */
function recoverCorruptedRgba(data) {
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    data[i] = a;
    data[i + 1] = r;
    data[i + 2] = g;
    data[i + 3] = b;
  }
}

/** bmp-js decode buffer is ABGR per pixel. */
export function abgrToRgba(data) {
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i];
    const b = data[i + 1];
    const g = data[i + 2];
    const r = data[i + 3];
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = a;
  }
}

async function fixPng(filePath) {
  const { data, info } = await sharp(filePath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  recoverCorruptedRgba(data);
  const tmp = `${filePath}.tmp`;
  await sharp(data, {
    raw: { width: info.width, height: info.height, channels: info.channels },
  })
    .png({ compressionLevel: 9 })
    .toFile(tmp);
  await fs.rename(tmp, filePath);
}

async function main() {
  const entries = await fs.readdir(OUT_DIR);
  for (const name of entries.filter((entry) => entry.endsWith('.png'))) {
    await fixPng(path.join(OUT_DIR, name));
    console.log(`  ✓ ${name}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
