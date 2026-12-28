import { Chessground } from 'chessground'; import type { Api } from 'chessground/api'; import type { Key, Color as CG } from 'chessground/types'; import type { DrawShape } from 'chessground/draw';
import { Chess, type Color } from 'chess.js'; import { h } from './dom.ts';
export const cg = (c: Color): CG => (c === 'w' ? 'white' : 'black');
const PIECES = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' } as const;
export class Board {
  /** The board is built before it is on the page, so its size is read again the first time it is shown. */
  private measured = false;
  el = h('div', { class: 'board' }); private inner = h('div', { class: 'cg' }); private api: Api; chess = new Chess(); private onMove: ((uci: string) => void) | null = null; private onTap: ((k: string) => void) | null = null;
  constructor(public side: Color = 'w') {
    this.el.append(this.inner);
    this.api = Chessground(this.inner, { orientation: cg(side), animation: { duration: 180 }, highlight: { lastMove: true, check: true }, premovable: { enabled: false }, drawable: { enabled: false }, movable: { free: false, showDests: true, events: { after: (a, b) => { void this.moved(a, b); } } }, events: { select: (k) => this.onTap?.(k) } });
    new ResizeObserver(() => { if (this.el.isConnected && this.el.clientWidth) this.api.redrawAll(); }).observe(this.el);
  }
  set(fen: string, side = this.side, last?: string) { this.side = side; this.chess = new Chess(fen, { skipValidation: true }); this.onMove = null; this.onTap = null; if (!this.measured && this.el.isConnected) { this.api.redrawAll(); this.measured = true; } this.draw(last); this.arrows([]); }
  private draw(last?: string, movable = false) {
    const c = this.chess; this.el.dataset.fen = c.fen(); this.el.dataset.wait = movable ? '1' : ''; const dests = new Map<Key, Key[]>(); if (movable) for (const m of c.moves({ verbose: true })) dests.set(m.from, [...(dests.get(m.from) ?? []), m.to]);
    this.api.set({ fen: c.fen(), orientation: cg(this.side), turnColor: cg(c.turn()), check: c.inCheck() ? cg(c.turn()) : false, lastMove: last ? [last.slice(0, 2) as Key, last.slice(2, 4) as Key] : undefined, selected: undefined, movable: { color: movable ? cg(c.turn()) : undefined, dests } });
  }
  /** Waits for one legal move from the player. The move is already on the board when it resolves. */
  move(): Promise<string> { return new Promise((res) => { this.onMove = res; this.draw(this.last(), true); }); }
  private last() { const m = this.chess.history({ verbose: true }).at(-1); return m ? m.from + m.to : undefined; }
  private async moved(a: Key, b: Key) {
    const promo = this.chess.moves({ verbose: true }).some((m) => m.from === a && m.to === b && m.promotion);
    const p = promo ? await this.promote() : ''; const f = this.onMove; this.onMove = null; this.play(a + b + p); f?.(a + b + p);
  }
  private promote(): Promise<string> { const c = cg(this.chess.turn()); return new Promise((res) => { const o = h('div', { class: 'promo', role: 'dialog', 'aria-label': 'Promotion' }, ...(['q', 'n', 'r', 'b'] as const).map((p) => h('button', { type: 'button', 'aria-label': PIECES[p], class: 'cg-wrap', onclick: () => { o.remove(); res(p); } }, h('piece' as 'i', { class: `${PIECES[p]} ${c}` })))); this.el.append(o); }); }
  play(uci: string) { const m = this.chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); this.draw(uci); return m; }
  undo() { this.chess.undo(); this.draw(this.last()); }
  arrows(a: { from: string; to?: string; brush?: string }[]) { this.api.setAutoShapes(a.map((x) => ({ orig: x.from as Key, dest: x.to as Key | undefined, brush: x.brush ?? 'green' }) as DrawShape)); }
  /** Raw square taps, without moving pieces (calculation exercise). */
  taps(f: ((k: string) => void) | null) { this.onTap = f; this.el.dataset.taps = f ? '1' : ''; this.api.set({ selectable: { enabled: true }, movable: { color: undefined }, draggable: { enabled: !f } }); }
}
export const san = (fen: string, line: string[]) => { const c = new Chess(fen); const out: string[] = []; for (const u of line) { try { const n = c.moveNumber(); const w = c.turn() === 'w'; const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); out.push(w ? `${n}.${m.san}` : out.length ? m.san : `${n}...${m.san}`); } catch { break; } } return out.join(' '); };
export const turnName = (c: Color) => (c === 'w' ? 'White' : 'Black');
