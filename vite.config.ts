/**
 * Vite build configuration for the web app in src/web.
 *
 * Responsibility: bundle the React app into dist/web, which the server serves on the same origin
 * as the API. Boundary: the dev proxy exists only so `npm run dev` reaches the local server;
 * production never proxies, because web and API share one origin (one container) and the web
 * calls the relative path /api.
 */
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** The server's local origin (its PORT default), used by the dev proxy only. */
const LOCAL_API_ORIGIN = 'http://localhost:8080';

/**
 * The framework packages every page needs (react, react-dom, react-router, scheduler), with
 * either path separator so the split is the same on Windows and Linux builds.
 */
const REACT_VENDOR_MODULES =
  /[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/;

/** zod, which the web uses to check every API response; it too changes only on an upgrade. */
const SCHEMA_VENDOR_MODULES = /[\\/]node_modules[\\/]zod[\\/]/;

export default defineConfig({
  root: 'src/web',
  plugins: [react()],
  build: {
    // Relative to `root`: the server serves dist/web from the repository root.
    outDir: '../../dist/web',
    emptyOutDir: true,
    sourcemap: false,
    rolldownOptions: {
      output: {
        codeSplitting: {
          // Efficiency: React, the router and zod change only on a dependency upgrade, so they get
          // long-cached chunks of their own; a release re-downloads only the app's code.
          groups: [
            { name: 'react-vendor', test: REACT_VENDOR_MODULES },
            { name: 'schema-vendor', test: SCHEMA_VENDOR_MODULES },
          ],
        },
      },
    },
  },
  server: {
    proxy: {
      '/api': LOCAL_API_ORIGIN,
    },
  },
});
