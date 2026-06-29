import { defineConfig } from 'vite';

// Mobile (React Native WebView) build of PenguCrush.
//
// The wallet / chain / Supabase layers are mocked (src/agw.js, src/onchain.js,
// src/supabase.js) so the game runs fully offline with no wallet popup.
//
// `base: './'` keeps all bundler-emitted URLs relative so the built app can be
// loaded from file:///android_asset/www/index.html inside the APK. The runtime
// /assets/ paths the engine hard-codes are rewritten to relative by a small
// post-build step (see scripts/relativize-assets.mjs), run via `npm run build`.
//
// `server.host: true` lets the Android emulator reach the dev server at
// http://10.0.2.2:3000 during development.
export default defineConfig({
  base: './',
  server: {
    host: true,
    port: 3000,
  },
  define: {
    global: 'globalThis',
  },
});
