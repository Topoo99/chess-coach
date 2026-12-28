import { Chess, type Color } from 'chess.js';
import { detectMotif, split, type Motif } from './motifs.ts';
import { newSrs, type Srs } from './rules.ts'; import { swing } from './explain.ts';

/** Engine score from the side to move: centipawns, or mate in n (n<0: getting mated). */
export interface Score { cp?: number; mate?: number }
export interface Line { score: Score; pv: string[]; depth: number }
export const winPct = (s: Score): number =>
  s.mate !== undefined ? (s.mate > 0 ? 100 : 0) : 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * (s.cp ?? 0))) - 1);
export const TOLERANCE = 2;
/** For `wide` cards: anything better than an inaccuracy. */
export const WIDE_TOLERANCE = 5;
export type Verdict = 'ok' | 'inaccuracy' | 'mistake' | 'blunder';
/** before/after: win% for the player who moved. Missing a mate in a won position is not a blunder. */
export function judge(drop: number, after: number, missedMate: boolean): Verdict {
  if (missedMate && after > 90) return 'ok';
  return drop >= 15 ? 'blunder' : drop >= 10 ? 'mistake' : drop >= 5 ? 'inaccuracy' : 'ok';
}
export interface Ply {
  ply: number; fen: string; san: string; uci: string; color: Color;
  best?: string; bestPv?: string[]; before?: number; after?: number; drop?: number; verdict?: Verdict; missedMate?: number; score?: Score; reply?: string[];
}
export interface GameRec {
  id: string; pgn: string; white: string; black: string; result: string; date: string; day: string; me: Color; opening?: string;
  plies: Ply[]; done: number; pass: 1 | 2 | 3; ms: number; blunders?: number; motifs?: Motif[]; openingKey?: string;
}
export interface Card {
  id: string; fen: string; accept: string[]; best: string; line: string[]; motif: Motif | null; source: string; kind: 'game' | 'puzzle' | 'lesson'; srs: Srs; played?: string; created: string; theme?: string; /** Many safe moves existed: the task is not to blunder, so the tolerance is wider. */ wide?: boolean;
}

const HEADER = (h: Record<string, string>, k: string) => (h[k] && h[k] !== '?' ? h[k] : '');
export const splitPgn = (text: string) =>
  text.replace(/\r/g, '').replace(/^\uFEFF/, '').split(/\n\s*\n(?=\s*\[)/).map((s) => s.trim()).filter(Boolean)
    // glue header blocks to their moves
    .reduce<string[]>((a, s) => { if (a.length && /^\[[\s\S]*\]$/.test(a.at(-1)!.trim()) && !s.startsWith('[')) a[a.length - 1] += '\n\n' + s; else a.push(s); return a; }, []);
export interface Parsed { ok: true; white: string; black: string; result: string; date: string; plies: Ply[]; pgn: string }
export type ParseResult = Parsed | { ok: false; error: string };
export function parsePgn(pgn: string): ParseResult {
  const c = new Chess();
  try { c.loadPgn(pgn); } catch { return { ok: false, error: 'This PGN could not be read: a move or some text in it is wrong.' }; }
  const h = c.getHeaders() as Record<string, string>;
  if (h.Variant && !/^(standard|from position)$/i.test(h.Variant)) return { ok: false, error: `"${h.Variant}" is not standard chess.` };
  const plies = c.history({ verbose: true }).map<Ply>((m, i) => ({ ply: i, fen: m.before, san: m.san, uci: m.lan, color: m.color }));
  if (plies.length < 4) return { ok: false, error: 'This PGN has no moves, or too few.' };
  return { ok: true, white: HEADER(h, 'White') || 'White', black: HEADER(h, 'Black') || 'Black', result: h.Result ?? '*', date: HEADER(h, 'UTCDate') || HEADER(h, 'Date'), plies, pgn };
}
export const hashId = (s: string) => { let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { a = (a * 33) ^ s.charCodeAt(i); b = (b * 31) ^ s.charCodeAt(i); } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
export const gameId = (p: Parsed) => hashId(p.white + p.black + p.date + p.plies.map((x) => x.uci).join(''));

/** Deeper where shallow search is unreliable: few pieces, checks, sharp swings. */
export function budget(fen: string, pass: 1 | 2): number {
  const pieces = fen.split(' ')[0].replace(/[^a-zA-Z]/g, '').length;
  const base = pass === 1 ? 250 : 1500;
  return pieces <= 7 ? base * 2.5 : pieces <= 14 ? base * 1.8 : base;
}
/** `line` is the engine line before the move, `next` the one after it (opponent to move, or null if the game ended there). */
export function gradePly(p: Ply, line: Line, next: Line | null): Ply {
  const c = new Chess(p.fen); c.move(split(p.uci));
  const before = winPct(line.score);
  const after = p.uci === line.pv[0] ? before : c.isCheckmate() ? 100 : c.isDraw() ? 50 : next ? 100 - winPct(next.score) : before;
  const drop = Math.max(0, before - after);
  const missed = line.score.mate !== undefined && line.score.mate > 0 && p.uci !== line.pv[0] && !c.isCheckmate() && !(next?.score.mate !== undefined && next.score.mate <= 0);
  return { ...p, best: line.pv[0], bestPv: line.pv.slice(0, 8), before, after, drop, score: line.score, reply: next?.pv.slice(0, 6), missedMate: missed ? line.score.mate : undefined, verdict: judge(drop, after, missed) };
}
export const wantsSecondPass = (p: Ply) => (p.drop ?? 0) >= 4 || p.missedMate !== undefined;

export function plyMotif(p: Ply, prev?: Ply): Motif | null {
  if (!p.bestPv || !p.verdict) return null;
  const cap = prev && prev.san.includes('x') ? { to: prev.uci.slice(2, 4), captured: true } : undefined;
  const missed = detectMotif(p.fen, p.bestPv, cap);
  if (missed) return missed;
  if (p.reply?.length) { const c = new Chess(p.fen); c.move(split(p.uci)); return detectMotif(c.fen(), p.reply, { to: p.uci.slice(2, 4), captured: p.san.includes('x') }); }
  return null;
}
/** Up to three cards from a game, biggest mistakes first. `accept` maps ply -> all moves within tolerance. */
export function cardCandidates(plies: Ply[], me: Color): Ply[] {
  return plies.filter((p) => p.color === me && p.best && p.best !== p.uci && (
    ((p.drop ?? 0) >= 10 && p.before! >= 20 && p.before! <= 100 && p.after! < 90) || (p.missedMate !== undefined && p.missedMate <= 3)))
    .sort((a, b) => (b.drop! + (b.missedMate ? 1 : 0)) - (a.drop! + (a.missedMate ? 1 : 0))).slice(0, 6);
}
export function makeCard(g: Pick<GameRec, 'id' | 'white' | 'black'>, p: Ply, accept: string[], day: string, prev?: Ply): Card | null {
  if (!accept.includes(p.best!)) return null;
  return { id: `g-${g.id}-${p.ply}`, fen: p.fen, accept, best: p.best!, line: [p.best!], wide: accept.length > 3, motif: plyMotif(p, prev), source: `${g.white} - ${g.black}, move ${Math.floor(p.ply / 2) + 1}`, kind: 'game', played: p.san, srs: newSrs(day), created: day };
}
/** Marks every serious own mistake with its pattern, and whether it simply gave a piece away. */
export function annotate(g: GameRec) { for (const p of g.plies) { if (p.color !== g.me || !((p.drop ?? 0) >= 10 || p.missedMate)) continue; const x = p as Ply & { motif?: Motif | null; lost?: boolean }; x.motif = plyMotif(p, g.plies[p.ply - 1]); if (p.reply?.length) { const c = new Chess(p.fen); c.move(split(p.uci)); if (!c.isGameOver()) x.lost = c.get(split(p.reply[0]).to)?.color === g.me && swing(c.fen(), p.reply) >= 2; } } }
export function summary(g: GameRec) {
  const mine = g.plies.filter((p) => p.color === g.me);
  const bad = mine.map((p) => ({ p, prev: g.plies[p.ply - 1] })).filter(({ p }) => p.verdict === 'blunder' || p.verdict === 'mistake');
  return { blunders: mine.filter((p) => p.verdict === 'blunder').length, motifs: [...new Set(bad.map(({ p, prev }) => plyMotif(p, prev)).filter((m): m is Motif => !!m))] };
}
