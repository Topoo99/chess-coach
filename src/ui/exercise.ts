import { Chess, type Color } from 'chess.js'; import { engine } from '../engine.ts'; import { TOLERANCE, winPct, type Line } from '../core/analysis.ts'; import { praise, whyBad } from '../core/explain.ts'; import type { Item } from '../content.ts'; import { Board, san, turnName } from './board.ts'; import { btn, Clock, h, wait } from './dom.ts'; import { sound } from './feel.ts'; import { calc } from './calc.ts'; import { playEnding, playOut } from './playout.ts';
const mv = (u: string) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
export interface Judged { ok: boolean; drop: number; best: string; bestPv: string[]; reply?: Line }
/** Accepts any move that is nearly as good as the best one, whatever the dataset says. */
export async function judgeMove(fen: string, uci: string, tol = TOLERANCE): Promise<Judged> {
  const c = new Chess(fen); c.move(mv(uci)); if (c.isCheckmate()) return { ok: true, drop: 0, best: uci, bestPv: [uci] };
  const [a] = await engine.go(fen, 700); if (a.pv[0] === uci) return { ok: true, drop: 0, best: uci, bestPv: a.pv }; if (c.isDraw()) { const d = winPct(a.score) - 50; return { ok: d <= tol, drop: d, best: a.pv[0], bestPv: a.pv }; }
  const [b] = await engine.go(c.fen(), 700); const drop = winPct(a.score) - (100 - winPct(b.score)); return { ok: drop <= tol, drop, best: a.pv[0], bestPv: a.pv, reply: b };
}
/** learn: hint and retry. train: retry. test: one try, then the reason. silent: one try, no answer (level test). */
export type Mode = 'learn' | 'train' | 'test' | 'silent'; export interface Outcome { ok: boolean; ms: number }
export interface Task { fen: string; setup?: string; line: string[]; accept?: string[]; tol?: number; prompt?: string; note?: string; known?: { u: string; r: string[] }[]; single?: boolean }
export function stage(side: Color, title: string, dot = true) {
  const b = new Board(side); const turn = h('p', { class: 'turn' }, dot ? h('i', { class: 'dot ' + side }) : null, h('span', {}, title)); const msg = h('div', { class: 'msg', 'aria-live': 'polite' }); const acts = h('div', { class: 'row' });
  return { b, msg, acts, turn: turn.lastElementChild as HTMLElement, el: [b.el, h('div', { class: 'under' }, turn, msg, acts)], say: (t: string | (string | null)[], k = '') => { msg.className = 'msg ' + k; msg.replaceChildren(...(Array.isArray(t) ? t : [t]).filter((x): x is string => !!x).map((x) => h('p', {}, x))); if (k === 'good' || k === 'bad') sound(k); }, ask: (...o: [string, string?][]) => new Promise<number>((r) => acts.replaceChildren(...o.map(([t, c], i) => btn(t, () => { acts.replaceChildren(); r(i); }, c ?? '')))) };
}
const YES = ['Yes!', 'Exactly.', 'Well seen.', 'Right.', 'Strong.'];
export async function solve(box: HTMLElement, t: Task, mode: Mode, alive: () => boolean): Promise<Outcome | null> {
  const c0 = new Chess(t.fen); if (t.setup) c0.move(mv(t.setup)); const start = c0.fen(); const me = c0.turn(); const s = stage(me, t.prompt ?? `${turnName(me)} to move. Find the best move.`); const { b, say } = s; box.replaceChildren(...s.el);
  if (t.setup) { b.set(t.fen, me); await wait(350); if (!alive()) return null; b.play(t.setup); sound('move'); } else b.set(start, me);
  const clock = new Clock(); let ok = true, alt = false, i = 0, why = ''; const total = t.single ? 1 : Math.ceil(t.line.length / 2); let left = total; let hints = 0;
  const hint = () => s.acts.replaceChildren(btn(hints ? 'Show me the piece' : 'Hint', () => { ok = false; hints++; const g = t.line[i]; if (!g) return; if (hints === 1) { say(new Chess(b.chess.fen()).move(mv(g)).san.match(/[+#]/) ? 'Look at the checks first.' : 'Look at captures and threats. Which piece is not doing its job yet?'); hint(); } else { b.arrows([{ from: g.slice(0, 2), brush: 'yellow' }]); s.acts.replaceChildren(); } }, 'ghost')); if (mode === 'learn') hint();
  while (left > 0) {
    const fen = b.chess.fen(); const u = await b.move(); if (!alive()) return null; b.arrows([]); sound('move'); let good = (!alt && (u === t.line[i] || (i === 0 && !!t.accept?.includes(u)))) || b.chess.isCheckmate(); let reply: string | undefined = alt ? undefined : t.line[i + 1]; let j: Judged | null = null; let r: string[] | undefined; const kn = i === 0 ? t.known?.find((k) => k.u === u) : undefined;
    if (good && u !== t.line[i]) { alt = true; reply = undefined; }
    if (!good && kn) r = kn.r; else if (!good) { say('Let me check this move...'); try { j = await judgeMove(fen, u, t.tol); } catch { j = null; } if (!alive()) return null; if (j?.ok) { good = true; alt = true; reply = j.reply?.pv[0]; } else r = j?.reply?.pv; }
    if (good) { if (i === 0) why = praise(fen, u, u === t.line[0] ? t.line : [u]); left--; i += 2; if (!left || b.chess.isGameOver()) break; if (!reply) { try { reply = (await engine.go(b.chess.fen(), 400))[0].pv[0]; } catch { break; } if (!alive()) return null; } if (mode !== 'silent') { msgGood(alt ? 'That works too. Keep going.' : 'Good. Keep going.'); } await wait(300); if (!alive()) return null; b.play(reply); sound('move'); continue; }
    ok = false; if (mode === 'silent') break; const best = !alt && t.line[i] ? t.line[i] : j?.best; const bpv = !alt && t.line[i] ? t.line.slice(i) : j?.bestPv; const w = whyBad(fen, u, r, best, bpv); if (r?.[0]) b.arrows([{ from: r[0].slice(0, 2), to: r[0].slice(2, 4), brush: 'red' }]);
    if (mode === 'test') { say([w.what, w.missed], 'bad'); await s.ask(['Next']); return alive() ? { ok, ms: clock.stop() } : null; }
    say(w.what, 'bad'); const again = (await s.ask(['Try again'], ['Show solution', 'ghost'])) === 0; if (!alive()) return null; b.undo(); b.arrows([]); if (again) { say('Look again: checks, captures, threats. And what can your opponent do after your move?'); continue; }
    const rest = !alt && t.line[i] ? t.line.slice(i) : best ? [best] : []; say([w.missed, san(b.chess.fen(), rest)]); for (const m of t.single ? rest.slice(0, 1) : rest) { b.play(m); await wait(650); if (!alive()) return null; } await s.ask(['Next']); return alive() ? { ok, ms: clock.stop() } : null;
  }
  const ms = clock.stop(); if (mode === 'silent') { say('Saved.'); await wait(300); return alive() ? { ok, ms } : null; }
  say([(ok ? YES[Math.floor(Math.random() * YES.length)] : 'Now you have it.') + (why ? ' ' + why : ''), alt && t.line.length ? 'Another way: ' + san(start, t.line.slice(0, 5)) : null, t.note ?? null], 'good'); await s.ask(['Next']); return alive() ? { ok, ms } : null;
  function msgGood(x: string) { s.msg.className = 'msg good'; s.msg.replaceChildren(h('p', {}, x)); }
}
/** Two questions: what does the opponent want, and how do you answer it? */
async function threat(box: HTMLElement, i: Extract<Item, { kind: 'threat' }>, mode: Mode, alive: () => boolean): Promise<Outcome | null> {
  const me = new Chess(i.f).turn(); const foe: Color = me === 'w' ? 'b' : 'w'; const p = i.f.split(' '); const pass = [p[0], foe, p[2], '-', '0', '1'].join(' '); const s = stage(me, `Imagine you pass. Play ${turnName(foe)}’s most annoying move.`, false); box.replaceChildren(...s.el); s.b.set(pass, me); const clock = new Clock();
  const u = await s.b.move(); if (!alive()) return null; let seen = u === i.t[0]; if (!seen) { s.say('Let me check this move...'); const j = await judgeMove(pass, u, 8).catch(() => null); if (!alive()) return null; seen = !!j?.ok; } if (!seen) { s.b.undo(); s.b.arrows([{ from: i.t[0].slice(0, 2), to: i.t[0].slice(2, 4), brush: 'red' }]); }
  s.say([seen ? 'Right, that is the threat.' : 'There is something worse.', praise(pass, i.t[0], i.t)], seen ? 'good' : 'bad'); await s.ask(['Now answer it']); if (!alive()) return null;
  const r = await solve(box, { fen: i.f, line: [i.b], accept: i.a, tol: 5, single: true, prompt: `${turnName(me)} to move. Deal with the threat, or find something stronger.` }, mode, alive); return r ? { ok: r.ok && seen, ms: r.ms + clock.stop() } : null;
}
const trap = (f: string, x: string, r: string[]) => { const w = whyBad(f, x, r).what; return `The trap was ${san(f, [x])}. ${w}`; };
export async function runItem(box: HTMLElement, i: Item, mode: Mode, alive: () => boolean): Promise<Outcome | null> {
  if (i.kind === 'line') return solve(box, { fen: i.fen, setup: i.moves[0], line: i.moves.slice(1) }, mode, alive); if (i.kind === 'calc') return calc(box, i, alive);
  if (i.kind === 'plan') return solve(box, { fen: i.p.f, line: [i.p.b], accept: i.p.a, known: i.p.w, tol: 4, single: true, prompt: `${turnName(new Chess(i.p.f).turn())} to move. No tricks here: which move improves the position most?` }, mode, alive);
  if (i.kind === 'safe') return solve(box, { fen: i.f, line: [i.b], accept: i.a, known: [{ u: i.x, r: i.r }], tol: 8, single: true, note: trap(i.f, i.x, i.r), prompt: `${turnName(new Chess(i.f).turn())} to move. Play a move that loses nothing. The natural one may be a trap.` }, mode, alive);
  if (i.kind === 'threat') return threat(box, i, mode, alive); if (i.kind === 'play') return playOut(box, i, alive); return playEnding(box, i.e, i.fen, alive);
}
