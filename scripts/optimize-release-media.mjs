import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BACKGROUND_SOURCE_DIR = path.join(ROOT, 'source-assets/backgrounds');
const BACKGROUND_OUTPUT_DIR = path.join(ROOT, 'public/assets/backgrounds');
const AUDIO_SOURCE = path.join(ROOT, 'source-assets/audio/clash-defiant-source.mp3');
const AUDIO_OUTPUT = path.join(ROOT, 'public/assets/audio/clash-defiant.mp3');
const BACKGROUND_SLUGS = ['forge', 'bone_guard', 'iron_fist', 'crystal_lord', 'golem'];
const BATTLE_MUSIC_SECONDS = 65;

const MPEG1_LAYER3_BITRATES = [
  0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0,
];
const MPEG2_LAYER3_BITRATES = [
  0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0,
];
const SAMPLE_RATES = [44_100, 48_000, 32_000];

function id3v2End(buffer) {
  if (buffer.subarray(0, 3).toString('ascii') !== 'ID3') {
    return 0;
  }
  const size =
    ((buffer[6] & 0x7f) << 21) |
    ((buffer[7] & 0x7f) << 14) |
    ((buffer[8] & 0x7f) << 7) |
    (buffer[9] & 0x7f);
  const hasFooter = (buffer[5] & 0x10) !== 0;
  return 10 + size + (hasFooter ? 10 : 0);
}

function mp3FrameAt(buffer, offset) {
  if (offset + 4 > buffer.length || buffer[offset] !== 0xff || (buffer[offset + 1] & 0xe0) !== 0xe0) {
    return null;
  }
  const versionBits = (buffer[offset + 1] >> 3) & 0x03;
  const layerBits = (buffer[offset + 1] >> 1) & 0x03;
  if (versionBits === 1 || layerBits !== 1) {
    return null;
  }
  const bitrateIndex = (buffer[offset + 2] >> 4) & 0x0f;
  const sampleRateIndex = (buffer[offset + 2] >> 2) & 0x03;
  if (sampleRateIndex === 3) {
    return null;
  }
  const mpeg1 = versionBits === 3;
  const versionDivisor = mpeg1 ? 1 : versionBits === 2 ? 2 : 4;
  const bitrateKbps = (mpeg1 ? MPEG1_LAYER3_BITRATES : MPEG2_LAYER3_BITRATES)[bitrateIndex];
  const sampleRate = SAMPLE_RATES[sampleRateIndex] / versionDivisor;
  if (!bitrateKbps || !sampleRate) {
    return null;
  }
  const padding = (buffer[offset + 2] >> 1) & 0x01;
  const bytes = Math.floor((mpeg1 ? 144 : 72) * bitrateKbps * 1000 / sampleRate) + padding;
  return { bytes, seconds: (mpeg1 ? 1152 : 576) / sampleRate };
}

function trimMp3WithoutReencoding(buffer, maxSeconds) {
  const metadataEnd = id3v2End(buffer);
  let firstFrame = metadataEnd;
  while (firstFrame + 4 <= buffer.length && !mp3FrameAt(buffer, firstFrame)) {
    firstFrame += 1;
  }
  if (firstFrame + 4 > buffer.length) {
    throw new Error('No MPEG Layer III frame found in battle music source');
  }

  let offset = firstFrame;
  let duration = 0;
  while (offset + 4 <= buffer.length && duration < maxSeconds) {
    const frame = mp3FrameAt(buffer, offset);
    if (!frame || offset + frame.bytes > buffer.length) {
      break;
    }
    offset += frame.bytes;
    duration += frame.seconds;
  }
  if (duration < maxSeconds - 0.1) {
    throw new Error(`Battle music source is only ${duration.toFixed(2)} seconds`);
  }
  // Drop source ID3 timing metadata: iTunSMPB describes the full recording and
  // would make some browsers report the trimmed file as several minutes long.
  return { data: buffer.subarray(firstFrame, offset), duration };
}

async function optimizeBackgrounds() {
  await fs.mkdir(BACKGROUND_OUTPUT_DIR, { recursive: true });
  for (const slug of BACKGROUND_SLUGS) {
    const source = path.join(BACKGROUND_SOURCE_DIR, `${slug}.png`);
    const output = path.join(BACKGROUND_OUTPUT_DIR, `${slug}.webp`);
    await sharp(source)
      .webp({ quality: 84, smartSubsample: true, effort: 6 })
      .toFile(output);
  }
  const oldPngs = await fs.readdir(BACKGROUND_OUTPUT_DIR);
  await Promise.all(
    oldPngs
      .filter((filename) => filename.endsWith('.png'))
      .map((filename) => fs.rm(path.join(BACKGROUND_OUTPUT_DIR, filename))),
  );
}

async function optimizeBattleMusic() {
  const source = await fs.readFile(AUDIO_SOURCE);
  const trimmed = trimMp3WithoutReencoding(source, BATTLE_MUSIC_SECONDS);
  await fs.writeFile(AUDIO_OUTPUT, trimmed.data);
  return trimmed.duration;
}

await optimizeBackgrounds();
const duration = await optimizeBattleMusic();
console.log(
  `Optimized ${BACKGROUND_SLUGS.length} backgrounds and battle music (${duration.toFixed(2)} s).`,
);
