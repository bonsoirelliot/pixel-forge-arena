/**
 * Converts only the diffuse BMPs used by the game into 128×128 PNG tiles,
 * then removes the bloated Material Maker pack (~3 GB).
 *
 * Usage: npm run assets:optimize
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import bmp from 'bmp-js';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const MANIFEST = path.join(ROOT, 'data/materialSources.json');
const LEGACY_DIR = path.join(ROOT, 'public/assets/materials');
const OUT_DIR = path.join(ROOT, 'public/assets/material-sources');
const TILE_SIZE = 128;

const DIFFUSE_OVERRIDES = {
  Water: { 1: '1+_diffuseOriginal.bmp' },
};

function diffuseFilename(folder, frame) {
  return DIFFUSE_OVERRIDES[folder]?.[frame] ?? `${frame}_diffuseOriginal.bmp`;
}

function legacyBmpPath(folder, frame) {
  const file = diffuseFilename(folder, frame);
  return path.join(LEGACY_DIR, folder, String(frame), file);
}

async function readManifest() {
  const raw = await fs.readFile(MANIFEST, 'utf8');
  return JSON.parse(raw);
}

async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

async function convertEntry(entry) {
  const src = legacyBmpPath(entry.folder, entry.frame);
  const dest = path.join(OUT_DIR, `${entry.slug}.png`);

  try {
    await fs.access(src);
  } catch {
    throw new Error(`Missing source BMP: ${src}`);
  }

  const buffer = await fs.readFile(src);
  const decoded = bmp.decode(buffer);
  const rgba = Buffer.from(decoded.data);

  // bmp-js decode buffer is ABGR per pixel (see bmp-js README).
  for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i];
    const b = rgba[i + 1];
    const g = rgba[i + 2];
    const r = rgba[i + 3];
    rgba[i] = r;
    rgba[i + 1] = g;
    rgba[i + 2] = b;
    rgba[i + 3] = a;
  }

  await sharp(rgba, {
    raw: {
      width: decoded.width,
      height: decoded.height,
      channels: 4,
    },
  })
    .resize(TILE_SIZE, TILE_SIZE, { fit: 'cover' })
    .png({ compressionLevel: 9 })
    .toFile(dest);

  const stat = await fs.stat(dest);
  return { slug: entry.slug, bytes: stat.size, dest };
}

async function removeLegacyPack() {
  await fs.rm(LEGACY_DIR, { recursive: true, force: true });
}

async function formatBytes(bytes) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function main() {
  const entries = await readManifest();
  await ensureDir(OUT_DIR);

  let totalBytes = 0;
  const results = [];

  for (const entry of entries) {
    const result = await convertEntry(entry);
    totalBytes += result.bytes;
    results.push(result);
    console.log(`  ✓ ${entry.slug}.png (${await formatBytes(result.bytes)})`);
  }

  await removeLegacyPack();

  console.log('');
  console.log(`Optimized ${results.length} tiles → ${OUT_DIR}`);
  console.log(`Total tile size: ${await formatBytes(totalBytes)}`);
  console.log('Removed legacy BMP pack from public/assets/materials');
}

main().catch((error) => {
  console.error(error.message ?? error);
  process.exit(1);
});
