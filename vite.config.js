import { defineConfig } from 'vite';
import { cpSync, existsSync } from 'node:fs';

// index.html loads classic (non-module) scripts from vendor/ and js/ and registers sw.js, which Vite
// does not bundle or copy on its own. Copy them into dist/ so the build output is complete.
const copyStatic = () => ({
  name: 'statify-copy-static',
  closeBundle() {
    for (const p of ['vendor', 'js', 'sw.js', 'manifest.json']) {
      if (existsSync(p)) cpSync(p, `dist/${p}`, { recursive: true });
    }
  }
});

export default defineConfig({
  root: '.',
  plugins: [copyStatic()],
  build: {
    outDir: 'dist',
    assetsInlineLimit: 0
  },
  server: {
    port: 3000,
    open: true
  }
});
