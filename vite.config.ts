import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * Vendor code goes into separate, long-lived chunks: after an app update a phone re-downloads
 * only the small app chunks, not Ionic and React again (that matters on Myanmar mobile data).
 */
const vendorChunk = (id: string): string | null => {
  if (!id.includes('node_modules')) return null;
  // QR libraries load only on the check-in screens (dynamic import): keep them out of the shared chunks.
  if (/[\\/](jsqr|qrcode|dijkstrajs|pngjs)[\\/]/.test(id)) return null;
  if (/[\\/](@ionic|ionicons|@stencil)[\\/]/.test(id)) return 'ionic';
  if (/[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)) return 'react';
  return 'vendor';
};

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // Registered from src/native.ts, and only in browsers: native apps already ship their files.
      injectRegister: null,
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Gymo',
        short_name: 'Gymo',
        description: 'Train together. Grow together.',
        lang: 'en',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#1F262D',
        background_color: '#1F262D',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Cache the whole app so it opens with no connection (power and internet cuts).
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        navigateFallback: '/index.html',
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts',
              expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  build: {
    // The "ionic" vendor chunk (~280 KB gzipped) is Ionic's UI components. It is bundled inside the
    // native apps and cached by the service worker on the web, so it is not worth splitting further.
    chunkSizeWarningLimit: 1400,
    rolldownOptions: {
      output: {
        codeSplitting: { groups: [{ name: vendorChunk, debugName: 'vendor-chunks' }] },
      },
    },
  },
});
