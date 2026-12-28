import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
export default defineConfig({
  base: './',
  define: { __BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16)), __SOURCE__: JSON.stringify(process.env.SOURCE_URL ?? '') },
  plugins: [VitePWA({
    registerType: 'prompt',
    workbox: { globPatterns: ['**/*.{js,css,html,png,svg,woff2,wasm,json,webmanifest,txt}'], maximumFileSizeToCacheInBytes: 6_000_000, cleanupOutdatedCaches: true },
    manifest: { name: 'Chess Coach', short_name: 'Chess', description: 'Personal chess coach, offline', lang: 'en', dir: 'ltr', display: 'standalone', orientation: 'portrait', start_url: './', scope: './', background_color: '#0d2145', theme_color: '#0d2145',
      icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] },
  })],
});
