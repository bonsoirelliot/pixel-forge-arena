import { mkdir, rm, stat } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const projectRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const distPath = join(projectRoot, 'dist');
const releasePath = join(projectRoot, 'release');
const archivePath = join(releasePath, 'pixel-forge-arena-yandex.zip');

await mkdir(releasePath, { recursive: true });
await rm(archivePath, { force: true });

const result = spawnSync('zip', [
  '-q',
  '-r',
  archivePath,
  '.',
  '-x',
  '.DS_Store',
  '*/.DS_Store',
  '.gitkeep',
  '*/.gitkeep',
], {
  cwd: distPath,
  stdio: 'inherit',
});

if (result.status !== 0) {
  process.stderr.write('✗ Не удалось создать ZIP: убедитесь, что команда zip доступна.\n');
  process.exit(result.status ?? 1);
}

const size = (await stat(archivePath)).size / 1024 / 1024;
process.stdout.write(`✓ Архив для Яндекс Игр: release/pixel-forge-arena-yandex.zip (${size.toFixed(2)} МБ)\n`);
