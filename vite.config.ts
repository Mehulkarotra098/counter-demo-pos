import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';

// The sample menu lives in src/data and is bundled into the app; this also publishes it as /sample-menu.csv.
const sampleCsv = (): Plugin => ({
  name: 'counter-sample-csv',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'sample-menu.csv', source: readFileSync('src/data/sample-menu.csv', 'utf8') });
  },
});

export default defineConfig({
  base: './',
  plugins: [
    react(),
    sampleCsv(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icon.svg', 'favicon-32.png', 'favicon-16.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'Counter Demo',
        short_name: 'Counter',
        description: 'Café and quick-service POS demo with synthetic data.',
        theme_color: '#151F33',
        background_color: '#F7F6F2',
        display: 'standalone',
        start_url: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,csv,webmanifest}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: { target: 'es2020', sourcemap: false },
});
