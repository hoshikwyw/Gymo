import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/**
 * The Gymo admin app: a separate website for the Gymo team only (npm run admin / npm run build:admin).
 * It shares the data layer and components in src/, but none of its screens, text or calls are in
 * the gym app or the phone app. It reads the same .env files as the gym app (.env.local, .env.demo…).
 */
const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/**
 * The admin app is a plain website with no offline cache. Shared code (src/native.ts) can still
 * name the gym app's service-worker module, so it gets an empty one here.
 */
const noServiceWorker: Plugin = {
  name: 'gymo-admin-no-service-worker',
  resolveId: (id) => (id === 'virtual:pwa-register' ? '\0virtual:pwa-register' : undefined),
  load: (id) => (id === '\0virtual:pwa-register' ? 'export const registerSW = () => () => {};' : undefined),
};

/** The logo and bear pictures come from the gym app's public/brand, so there is one copy of each. */
const BRAND = here('./public/brand');
const brandFiles = (dir = BRAND): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? brandFiles(join(dir, e.name)) : [join(dir, e.name)]);
const brandUrl = (file: string) => `brand/${file.slice(BRAND.length + 1).replaceAll('\\', '/')}`;
const sharedBrand: Plugin = {
  name: 'gymo-admin-shared-brand',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const file = brandFiles().find((f) => `/${brandUrl(f)}` === req.url?.split('?')[0]);
      if (!file) return next();
      res.setHeader('Content-Type', 'image/webp');
      res.end(readFileSync(file));
    });
  },
  generateBundle() {
    for (const file of brandFiles()) this.emitFile({ type: 'asset', fileName: brandUrl(file), source: readFileSync(file) });
  },
};

export default defineConfig({
  root: here('./admin'),
  envDir: here('.'),
  publicDir: here('./admin/public'),
  define: { __APP_VERSION__: JSON.stringify(version) },
  resolve: { alias: { '@gymo': here('./src') } },
  plugins: [react(), noServiceWorker, sharedBrand],
  server: { port: 5174 },
  preview: { port: 5175 },
  build: {
    outDir: here('./dist-admin'),
    emptyOutDir: true,
  },
});
