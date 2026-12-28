import 'chessground/assets/chessground.base.css'; import 'chessground/assets/chessground.cburnett.css'; import '@fontsource-variable/bricolage-grotesque/wght.css'; import './style.css';
import { load, S } from './state.ts'; import { go, homePage, type Tab } from './ui/pages.ts'; import { btn, err, h, screen } from './ui/dom.ts'; import { offline, startOffline } from './offline.ts'; import { analyse } from './ui/games.ts';
const TABS: [Tab, string][] = [['learn', 'Learn'], ['practice', 'Practice'], ['play', 'Play'], ['review', 'Review'], ['progress', 'Progress']];
const ICON: Record<Tab, string> = {
  learn: '<circle cx="6" cy="18" r="2.500"/><circle cx="18" cy="6" r="2.500"/><path d="M8.500 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.500"/>', practice: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="4"/>', play: '<path d="M8 20h8M9 20c0-4 1.500-5 1.500-8h3c0 3 1.500 4 1.500 8M9 12h6"/><circle cx="12" cy="8" r="3.500"/>', review: '<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500M8.500 11h5M11 8.500v5"/>', progress: '<path d="M5 20v-6M12 20V9M19 20V4"/>' };
const icon = (t: Tab) => { const s = h('span', { 'aria-hidden': 'true' }); s.innerHTML = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[t]}</svg>`; return s; };
document.getElementById('tabs')!.append(...TABS.map(([t, n]) => h('button', { type: 'button', 'data-t': t, onclick: () => go[t]() }, icon(t), n)));
offline.onUpdate = () => { document.querySelector('.update')?.remove(); document.body.append(h('div', { class: 'update' }, 'A new version is ready.', btn('Update', () => void offline.update?.(), 'small'))); };
async function boot() {
  try { await load(); startOffline(); homePage(); if (S.profile.placed) void analyse(); void navigator.storage?.persist?.().catch(() => false); }
  catch (e) { screen(false, h('div', { class: 'page' }, h('h1', {}, 'The app could not open'), h('p', {}, err(e)), h('p', {}, 'The first launch needs internet.'), btn('Try again', () => void boot(), 'big'))); }
}
void boot();
