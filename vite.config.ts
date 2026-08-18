import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages serves a project site under /<repository>/, so every asset URL
// must carry that prefix. The dev server uses the same prefix, which keeps the
// service worker scope identical in development and in production.
//
// Rename the repository? Change BASE, or pass `vite build --base=/other/`.
const BASE = '/shopping-routine/';

export default defineConfig({
  base: BASE,
  plugins: [react()],
  build: {
    outDir: 'dist',
    // A phone in a store may have a slow connection. One small bundle beats
    // several round trips.
    assetsInlineLimit: 4096,
  },
  server: {
    host: true, // reachable from the phone over the LAN during development
  },
});
