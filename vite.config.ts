import { existsSync, readFileSync } from 'node:fs';
import { sentryVitePlugin } from '@sentry/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };

/**
 * Vendor code goes into separate, long-lived chunks: after an app update a phone re-downloads
 * only the small app chunks, not Ionic and React again (that matters on Myanmar mobile data).
 */
const vendorChunk = (id: string): string | null => {
  if (!id.includes('node_modules')) return null;
  // QR libraries load only on the check-in screens (dynamic import): keep them out of the shared chunks.
  if (/[\\/](jsqr|qrcode|dijkstrajs|pngjs)[\\/]/.test(id)) return null;
  // Crash reporting loads after the app starts, and only when a Sentry DSN is set (src/lib/monitoring.ts).
  if (/[\\/]@sentry(-internal)?[\\/]/.test(id)) return null;
  if (/[\\/](@ionic|ionicons|@stencil)[\\/]/.test(id)) return 'ionic';
  if (/[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)) return 'react';
  return 'vendor';
};

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // SENTRY_* values come from the shell, CI secrets or .env.<mode>.local. They are not VITE_ values,
  // so they are never built into the app.
  const env = { ...loadEnv(mode, process.cwd(), 'SENTRY_'), ...process.env };
  // With a Sentry token, production builds upload source maps (so crash reports show real file
  // names and lines), then delete them so they are not published with the app.
  const uploadMaps = Boolean(env.SENTRY_AUTH_TOKEN && env.SENTRY_ORG && env.SENTRY_PROJECT);

  return {
    define: {
      __APP_VERSION__: JSON.stringify(version),
      // Push notifications need Firebase in the Android app; without its file the app must not ask for them.
      'import.meta.env.VITE_PUSH_ANDROID': JSON.stringify(String(existsSync('android/app/google-services.json'))),
    },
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
      uploadMaps && sentryVitePlugin({
        org: env.SENTRY_ORG,
        project: env.SENTRY_PROJECT,
        authToken: env.SENTRY_AUTH_TOKEN,
        release: { name: `gymo@${version}` },
        sourcemaps: { filesToDeleteAfterUpload: ['dist/**/*.map'] },
        telemetry: false,
      }),
    ],
    build: {
      sourcemap: uploadMaps ? 'hidden' : false,
      // The "ionic" vendor chunk (~280 KB gzipped) is Ionic's UI components. It is bundled inside the
      // native apps and cached by the service worker on the web, so it is not worth splitting further.
      chunkSizeWarningLimit: 1400,
      rolldownOptions: {
        output: {
          codeSplitting: { groups: [{ name: vendorChunk, debugName: 'vendor-chunks' }] },
        },
      },
    },
  };
});
