type Kid = Node | string | null | undefined | false;
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, unknown> = {}, ...kids: (Kid | Kid[])[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (v === undefined || v === false || v === null) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener); else if (k === 'class') e.className = String(v); else e.setAttribute(k, v === true ? '' : String(v)); }
  for (const c of kids.flat()) if (c) e.append(c); return e;
}
export const btn = (text: string, on: () => void, cls = '') => h('button', { type: 'button', class: 'btn ' + cls, onclick: on }, text);
export const root = () => document.getElementById('app')!;
let token = 0;
/** Clears the screen. The returned function says whether this screen is still showing. */
export function screen(tabs: boolean, ...kids: Kid[]): () => boolean {
  const t = ++token; document.body.classList.toggle('notabs', !tabs); document.getElementById('over')!.replaceChildren(); root().replaceChildren(...(kids.filter(Boolean) as Node[])); window.scrollTo(0, 0); return () => t === token;
}
export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
export function toast(text: string) { const t = h('div', { class: 'toast', role: 'status' }, text); document.body.append(t); setTimeout(() => t.remove(), 3500); }
export function ask(title: string, text: string, yes: string, no = 'Cancel'): Promise<boolean> {
  return new Promise((res) => { const o = document.getElementById('over')!; const end = (v: boolean) => { o.replaceChildren(); res(v); }; o.replaceChildren(h('div', { class: 'veil' }, h('div', { class: 'sheet', role: 'dialog', 'aria-label': title }, h('h2', {}, title), h('p', {}, text), h('div', { class: 'row' }, btn(no, () => end(false), 'ghost'), btn(yes, () => end(true)))))); });
}
/** Counts only time while the app is visible. */
export class Clock { private acc = 0; private from = performance.now(); private f = () => { if (document.hidden) { this.acc += performance.now() - this.from; } else this.from = performance.now(); }; constructor() { document.addEventListener('visibilitychange', this.f); } get ms() { return this.acc + (document.hidden ? 0 : performance.now() - this.from); } stop() { const v = this.ms; document.removeEventListener('visibilitychange', this.f); return v; } }
export const err = (e: unknown) => (e instanceof Error ? e.message : String(e));
