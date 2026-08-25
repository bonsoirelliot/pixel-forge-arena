import { fileURLToPath, URL } from 'node:url';

import { defineConfig } from 'vite';
import { configDefaults } from 'vitest/config';

export default defineConfig({
  // Yandex Games serves uploaded archives from /<app-id>/<revision>/.
  // Keep bundled game assets relative to index.html; only /sdk.js is a
  // platform-owned root route.
  base: './',
  plugins: [
    {
      name: 'yandex-games-sdk-dev-stub',
      configureServer(server) {
        server.middlewares.use('/sdk.js', (_request, response) => {
          response.statusCode = 204;
          response.end();
        });
      },
    },
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    open: true,
  },
  build: {
    target: 'es2017',
  },
  test: {
    environment: 'node',
    exclude: [...configDefaults.exclude, 'e2e/**'],
    setupFiles: ['./src/test/setup.ts'],
  },
});
