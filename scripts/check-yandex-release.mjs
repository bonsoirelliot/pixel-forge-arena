import { readdir, readFile, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';

const root = new URL('../dist/', import.meta.url);
const rootPath = root.pathname;
const maxBytes = 100 * 1024 * 1024;
let totalBytes = 0;
const errors = [];

async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    const archivePath = relative(rootPath, path);
    if (/[А-Яа-яЁё\s]/u.test(archivePath)) {
      errors.push(`Недопустимое имя в архиве: ${archivePath}`);
    }
    if (entry.isDirectory()) {
      await walk(path);
    } else {
      if (entry.name === '.DS_Store' || entry.name === '.gitkeep') {
        errors.push(`Служебный файл попал в сборку: ${archivePath}`);
      }
      totalBytes += (await stat(path)).size;
    }
  }
}

try {
  await stat(new URL('../ASSET_LICENSES.md', import.meta.url));
} catch {
  errors.push('Отсутствует обязательный реестр ASSET_LICENSES.md.');
}

try {
  const packageJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  if (packageJson.version !== '1.0.0') {
    errors.push(`Версия package.json должна быть 1.0.0, получено ${packageJson.version}.`);
  }
} catch {
  errors.push('Не удалось проверить package.json.');
}

try {
  const listing = await readFile(new URL('../YANDEX_STORE_LISTING.md', import.meta.url), 'utf8');
  const shortDescription = listing.match(/### Short description\s+([^\n]+)/)?.[1]?.trim();
  if (!shortDescription) {
    errors.push('В карточке отсутствует English Short description.');
  } else if ([...shortDescription].length > 70) {
    errors.push(`English Short description длиннее 70 символов: ${[...shortDescription].length}.`);
  }
} catch {
  errors.push('Не удалось проверить YANDEX_STORE_LISTING.md.');
}

await walk(rootPath);

try {
  const index = await readFile(join(rootPath, 'index.html'), 'utf8');
  const sdkScriptIndex = index.search(
    /(?:<script[^>]+src=["']\/sdk\.js["']|\.src\s*=\s*["']\/sdk\.js["'])/i,
  );
  const gameScriptIndex = index.search(/<script[^>]+type=["']module["']/i);
  if (sdkScriptIndex < 0) {
    errors.push('В index.html не найден SDK Яндекс Игр (/sdk.js).');
  } else if (gameScriptIndex < 0 || sdkScriptIndex > gameScriptIndex) {
    errors.push('SDK Яндекс Игр должен подключаться до игрового скрипта.');
  }
  if (!index.includes('__ysdkInitPromise')) {
    errors.push('В index.html отсутствует единый промис инициализации Yandex SDK.');
  }
  if (/(?:src|href)=["']\/assets\//i.test(index)) {
    errors.push(
      'Игровые assets подключены от корня домена; архив Яндекса требует пути относительно index.html.',
    );
  }

  const assetsDirectory = join(rootPath, 'assets');
  const gameBundles = (await readdir(assetsDirectory)).filter((name) => /^index-.*\.js$/.test(name));
  const bundleSource = (await Promise.all(
    gameBundles.map((name) => readFile(join(assetsDirectory, name), 'utf8')),
  )).join('\n');
  if (!bundleSource.includes('YaGames') || !bundleSource.includes('game_api_pause')) {
    errors.push('В игровом бандле не найдена инициализация и обработка событий SDK Яндекс Игр.');
  }
} catch {
  errors.push('Не удалось проверить index.html и интеграцию SDK в игровом бандле.');
}

if (totalBytes > maxBytes) {
  errors.push(`Размер сборки ${(totalBytes / 1024 / 1024).toFixed(2)} МБ превышает 100 МБ.`);
}

if (errors.length > 0) {
  for (const error of errors) {
    process.stderr.write(`✗ ${error}\n`);
  }
  process.exitCode = 1;
} else {
  process.stdout.write(`✓ Yandex release check: ${(totalBytes / 1024 / 1024).toFixed(2)} МБ, index.html и SDK на месте.\n`);
}
