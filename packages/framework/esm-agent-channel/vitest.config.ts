import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    exclude: ['**/node_modules/**', '**/dist/**'],
    // Les tests d'intégration ouvrent de vrais sockets locaux : délai large pour les machines lentes (CI).
    testTimeout: 20_000,
    hookTimeout: 20_000,
  },
});
