import { defineConfig } from 'vitest/config';

// base relative : le build fonctionne tel quel sur GitHub Pages (sous-dossier du dépôt)
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
