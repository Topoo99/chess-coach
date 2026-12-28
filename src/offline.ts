import { registerSW } from 'virtual:pwa-register'; import { DATA } from './content.ts';
/** "Ready offline" is only shown once the service worker is active and the engine and puzzles are really in the cache. */
export const offline = { ready: false, error: '', on: () => {}, update: null as null | (() => Promise<void>), onUpdate: () => {} };
const cached = async () => { for (const f of ['engine/stockfish-19-lite-single.js', 'engine/stockfish-19-lite-single.wasm', ...DATA.map((d) => `data/${d}.json`), 'index.html']) if (!(await caches.match(new URL(f, document.baseURI).href, { ignoreSearch: true }))) return false; return true; };
export function startOffline() {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) { offline.error = 'Offline mode does not work here.'; return; }
  const check = async () => { const r = await navigator.serviceWorker.ready; if (r.active && (await cached())) { offline.ready = true; offline.on(); } };
  const up = registerSW({ onOfflineReady: () => void check(), onNeedRefresh: () => { offline.update = () => up(true); offline.onUpdate(); }, onRegisterError: () => { offline.error = 'Could not save for offline use. Open the app with internet.'; offline.on(); } }); void check();
}
