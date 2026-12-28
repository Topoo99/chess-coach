// Turns moves into plain English that is always true: every sentence is derived from the board or from the engine's line, never guessed.
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'; import { detectMotif, split, VAL } from './motifs.ts';
export type Tag = 'develop' | 'castle' | 'centre' | 'openFile' | 'seventh' | 'outpost' | 'break' | 'passedPush' | 'kingActive' | 'tradeAhead' | 'improve' | 'weakPawn' | 'blockade' | 'storm' | 'kingAttack' | 'rookBehind' | 'attackPiece' | 'defend';
export interface Fact { tag: Tag; text: string }
export const NAME: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const opp = (c: Color): Color => (c === 'w' ? 'b' : 'w'); const F = 'abcdefgh'; const file = (s: string) => s.charCodeAt(0) - 97; const rel = (s: string, c: Color) => (c === 'w' ? +s[1] : 9 - +s[1]);
type P = { square: Square; type: PieceSymbol; color: Color };
export const pieces = (c: Chess) => c.board().flat().filter((x): x is P => !!x);
export const material = (c: Chess, side: Color) => pieces(c).reduce((a, p) => a + (p.type === 'k' ? 0 : p.color === side ? VAL[p.type] : -VAL[p.type]), 0);
const heavy = (c: Chess, side: Color) => pieces(c).filter((p) => p.color === side && p.type !== 'p' && p.type !== 'k').reduce((a, p) => a + VAL[p.type], 0);
export const isEndgame = (c: Chess) => heavy(c, 'w') <= 13 && heavy(c, 'b') <= 13;
export const isPassed = (c: Chess, sq: string, side: Color) => !pieces(c).some((p) => p.type === 'p' && p.color !== side && Math.abs(file(p.square) - file(sq)) <= 1 && rel(p.square, side) > rel(sq, side));
/** A square no enemy pawn can ever attack. */
export const isHole = (c: Chess, sq: string, side: Color) => !pieces(c).some((p) => p.type === 'p' && p.color !== side && Math.abs(file(p.square) - file(sq)) === 1 && rel(p.square, side) > rel(sq, side));
const isolated = (c: Chess, sq: string, side: Color) => !pieces(c).some((p) => p.type === 'p' && p.color === side && Math.abs(file(p.square) - file(sq)) === 1);
const pawnsOn = (c: Chess, f: number, side?: Color) => pieces(c).filter((p) => p.type === 'p' && file(p.square) === f && (!side || p.color === side)).length;
const king = (c: Chess, side: Color) => pieces(c).find((p) => p.type === 'k' && p.color === side)!.square;
const mob = (fen: string, sq: string) => { const f = fen.split(' '); const c = new Chess(f.join(' '), { skipValidation: true }); const p = c.get(sq as Square); if (!p) return 0; let n = 0; for (const x of F) for (let r = 1; r <= 8; r++) { const s = (x + r) as Square; const t = c.get(s); if (t && t.color === p.color) continue; if (c.attackers(s, p.color).includes(sq as Square) && !pieces(c).some((q) => q.type === 'p' && q.color !== p.color && c.attackers(s, q.color).includes(q.square))) n++; } return n; };
const near = (k: string, s: string) => Math.max(Math.abs(file(k) - file(s)), Math.abs(+k[1] - +s[1])) <= 1;
export const structure = (fen: string, side: Color) => { const c = new Chess(fen, { skipValidation: true }); const d = (x: Color) => { const p = pieces(c).filter((q) => q.type === 'p' && q.color === x && q.square[0] === 'd'); return p.length === 1 && isolated(c, p[0].square, x) && [4, 5].includes(rel(p[0].square, x)) && !pawnsOn(c, 3, opp(x)); }; return { iqpFor: d(side) && !isEndgame(c), iqpAgainst: d(opp(side)) && !isEndgame(c), oppositeCastle: (() => { const a = file(king(c, side)), b = file(king(c, opp(side))); return (a <= 2 && b >= 6) || (a >= 6 && b <= 2); })() }; };
/** Positional ideas a move carries out. */
export function facts(fen: string, uci: string): Fact[] {
  const c = new Chess(fen); let m: Move; try { m = c.move(split(uci)); } catch { return []; } const me = m.color, them = opp(me); const out: Fact[] = []; const add = (tag: Tag, text: string) => out.push({ tag, text }); const pc = NAME[m.piece]; const home = rel(m.from, me) === 1; const before = new Chess(fen); const num = before.moveNumber();
  if (m.isKingsideCastle() || m.isQueensideCastle()) add('castle', 'Castling puts the king in safety and brings a rook into the game.');
  if (home && 'nb'.includes(m.piece) && num <= 15 && !m.captured) add('develop', `It brings the ${pc} from its starting square into the game.`);
  if (m.piece === 'p' && 'de'.includes(m.to[0]) && [4, 5].includes(rel(m.to, me)) && num <= 15 && !m.captured) add('centre', `The pawn on ${m.to} takes space in the centre.`);
  if ('rq'.includes(m.piece) && file(m.from) !== file(m.to) && m.piece === 'r' && rel(m.to, me) <= 3) { const f = file(m.to); if (!pawnsOn(c, f)) add('openFile', `The rook takes the ${F[f]}-file, which has no pawns on it.`); else if (!pawnsOn(c, f, me)) add('openFile', `The rook goes to the half-open ${F[f]}-file and looks at the pawn there.`); }
  if (m.piece === 'r' && rel(m.to, me) === 7 && rel(m.from, me) !== 7 && pieces(c).some((p) => p.color === them && ((p.type === 'p' && rel(p.square, me) === 7) || (p.type === 'k' && rel(p.square, me) === 8)))) add('seventh', 'The rook lands on the 7th rank, where it attacks pawns and shuts in the king.');
  if ('nb'.includes(m.piece) && rel(m.to, me) >= 4 && rel(m.to, me) <= 6 && isHole(c, m.to, me) && c.attackers(m.to, me).some((s) => c.get(s)?.type === 'p')) add('outpost', `On ${m.to} the ${pc} is protected by a pawn, and no enemy pawn can ever chase it.`);
  if (m.piece === 'p' && !m.captured) { const hit = pieces(c).filter((p) => p.type === 'p' && p.color === them && c.attackers(p.square, me).includes(m.to)); if (hit.length) add('break', `The pawn move ${m.san} hits the pawn on ${hit[0].square} and opens the position.`); if (isPassed(c, m.to, me) && rel(m.to, me) >= 4) add('passedPush', `The passed pawn moves on to ${m.to}: no enemy pawn can stop it.`); }
  const eg = isEndgame(before); const mid = (s: string) => Math.max(Math.abs(file(s) - 3.5), Math.abs(+s[1] - 4.5)); if (m.piece === 'k' && eg && !before.inCheck() && !m.captured && (mid(m.to) < mid(m.from) || rel(m.to, me) > rel(m.from, me))) add('kingActive', 'With few pieces left the king is a fighter, and this brings it closer to the action.');
  if (m.captured && m.piece !== 'p' && VAL[m.captured] === VAL[m.piece] && c.attackers(m.to, them).length && material(before, me) >= 2) add('tradeAhead', `You are ahead in material, so trading ${NAME[m.piece]}s makes your advantage bigger.`);
  if ('nbrq'.includes(m.piece) && !m.captured && !out.some((f) => f.tag === 'develop')) { const a = mob(fen, m.from), b = mob(c.fen(), m.to); if (a <= 3 && b >= a + 4 && b >= 5) add('improve', `The ${pc} had only ${a} safe square${a === 1 ? '' : 's'} from ${m.from}; from ${m.to} it has ${b}.`); }
  if (m.piece !== 'p' && m.piece !== 'k') { const w = pieces(c).find((p) => p.type === 'p' && p.color === them && isolated(c, p.square, them) && c.attackers(p.square, me).includes(m.to) && !before.attackers(p.square, me).includes(m.from)); if (w) add('weakPawn', `It attacks the isolated pawn on ${w.square}, which no other pawn can protect.`); }
  if (m.piece !== 'p') { const q = c.get(((m.to[0] + (me === 'w' ? +m.to[1] + 1 : +m.to[1] - 1)) as Square)); if (q?.type === 'p' && q.color === them && isPassed(c, m.to[0] + (me === 'w' ? +m.to[1] + 1 : +m.to[1] - 1), them)) add('blockade', `The ${pc} stands in front of the passed pawn and stops it.`); }
  if (m.piece === 'p' && !m.captured && rel(m.to, me) >= 4 && structure(fen, me).oppositeCastle && Math.abs(file(m.to) - file(king(c, them))) <= 2) add('storm', 'The kings are on opposite sides, so this pawn runs at the enemy king without weakening yours.');
  if (m.piece !== 'p' && m.piece !== 'k' && !eg) { const k = king(c, them); const zone = (x: Chess, s: string) => [...F].flatMap((f) => [1, 2, 3, 4, 5, 6, 7, 8].map((r) => (f + r) as Square)).filter((z) => near(k, z) && x.attackers(z, me).includes(s as Square)).length; const z = zone(c, m.to); if (z >= 2 && z >= zone(before, m.from) + 2) add('kingAttack', `The ${pc} now aims at ${z} squares around the enemy king.`); }
  if (m.piece === 'r') { const p = pieces(c).find((q) => q.type === 'p' && file(q.square) === file(m.to) && isPassed(c, q.square, q.color) && rel(q.square, q.color) > rel(m.to, q.color)); if (p && eg) add('rookBehind', 'The rook stands behind the passed pawn, the best place for it: it gets stronger with every step of the pawn.'); }
  const free = (x: Chess, s: Square, by: Color) => { const p = x.get(s)!; const a = x.attackers(s, by); return a.length && (!x.attackers(s, p.color).length || a.some((z) => VAL[x.get(z)!.type] < VAL[p.type])); };
  const hit = pieces(c).filter((p) => p.color === them && 'nbrq'.includes(p.type) && c.attackers(p.square, me).includes(m.to) && free(c, p.square, me)); if (hit.length && !free(c, m.to, them)) add('attackPiece', `It attacks the ${NAME[hit[0].type]} on ${hit[0].square}.`);
  if (!before.inCheck()) { const saved = pieces(before).filter((p) => p.color === me && 'nbrq'.includes(p.type) && free(before, p.square, them)); const s = saved.find((p) => (p.square === m.from ? !free(c, m.to, them) : c.get(p.square)?.color === me && !free(c, p.square, them))); if (s) add('defend', s.square === m.from ? `It takes the ${NAME[s.type]} out of danger.` : `It protects the ${NAME[s.type]} on ${s.square}, which was in danger.`); }
  return out;
}
/** Material won by the side to move over a line, counted once captures have calmed down. */
export function swing(fen: string, pv: string[]) { const c = new Chess(fen); const me = c.turn(); const m0 = material(c, me); let last = m0; for (const [i, u] of pv.slice(0, 8).entries()) { let m; try { m = c.move(split(u)); } catch { break; } if (i > 5 && !m.captured) break; last = material(c, me); } return last - m0; }
const won = (n: number) => (n >= 8 ? 'the queen' : n >= 5 ? 'a rook' : n >= 3 ? 'a piece' : n === 2 ? 'the exchange or two pawns' : 'a pawn');
const mateText = (m: string | null) => (m === 'backRankMate' ? 'mate on the back rank' : 'checkmate');
/** What the opponent (to move in `fen`) does to you with `pv`. */
export function punish(fen: string, pv: string[]): string {
  const c = new Chess(fen); let m; try { m = c.move(split(pv[0])); } catch { return ''; } if (c.isCheckmate()) return `${m.san} is checkmate.`;
  const mt = detectMotif(fen, pv); const n = swing(fen, pv); if (mt === 'mateIn2' || mt === 'mateIn3' || mt === 'backRankMate') return `${m.san} forces ${mateText(mt)}.`;
  if (m.captured && VAL[m.captured] >= 3 && n >= 2) { const guarded = c.attackers(m.to, opp(m.color)).length > 0; return `${m.san} takes your ${NAME[m.captured]}${guarded ? ', and even if you take back you lose material' : ', and nothing takes back'}.`; }
  if (mt === 'fork' && n >= 1) return `${m.san} attacks two things at once (a fork), and you lose ${won(n)}.`; if (mt === 'pin' && n >= 1) return `${m.san} uses a pin, and you lose ${won(n)}.`; if (mt === 'skewer' && n >= 1) return `${m.san} is a skewer: when the first piece moves, the one behind it falls.`; if (mt === 'discoveredAttack' && n >= 1) return `${m.san} opens an attack from the piece behind it, and you lose ${won(n)}.`;
  if (n >= 1) return `After ${m.san} you lose ${won(n)} by force.`; const f = facts(fen, pv[0])[0]; return f ? `Your opponent answers ${m.san}. ${f.text}` : '';
}
/** What `uci` achieves for the player who plays it. */
export function praise(fen: string, uci: string, pv: string[] = [uci]): string {
  const c = new Chess(fen); let m; try { m = c.move(split(uci)); } catch { return ''; } if (c.isCheckmate()) return `${m.san} is checkmate.`;
  const mt = pv.length > 1 && pv[0] === uci ? detectMotif(fen, pv) : null; const n = pv.length > 1 ? swing(fen, pv) : 0;
  if (mt?.startsWith('mate') || mt === 'backRankMate') return `${m.san} starts a forced ${mt === 'backRankMate' ? 'back-rank mate' : 'mate'}.`; if (mt === 'hangingPiece') return `${m.san} takes a ${NAME[m.captured ?? 'p']} that nothing protects.`;
  if (mt === 'fork' && n >= 1) return `${m.san} makes a double attack and wins ${won(n)}.`; if (mt === 'pin' && n >= 1) return `The pinned piece cannot run away, so ${m.san} wins ${won(n)}.`; if (mt === 'skewer' && n >= 1) return `${m.san} attacks one piece through another and wins ${won(n)}.`; if (mt === 'discoveredAttack' && n >= 1) return `${m.san} opens a line for the piece behind it and wins ${won(n)}.`;
  const f = facts(fen, uci); if (n >= 2) return `${m.san} wins ${won(n)} by force.` + (f[0] ? ` ${f[0].text}` : ''); return f.length ? f.slice(0, 2).map((x) => x.text).join(' ') : '';
}
/** Full coach comment on a wrong move: what it allows, then what was missed. */
export function whyBad(fen: string, uci: string, reply: string[] | undefined, best?: string, bestPv?: string[]): { what: string; missed: string } {
  const c = new Chess(fen); const m = c.move(split(uci)); let what = ''; if (c.isStalemate()) what = 'That is stalemate: your opponent has no legal move and is not in check, so the game is a draw.'; else if (c.isDraw()) what = 'That makes the game a draw at once.'; else if (reply?.length) what = punish(c.fen(), reply);
  const p = best && best !== uci ? praise(fen, best, bestPv?.length ? bestPv : [best]) : ''; const s = best && best !== uci ? new Chess(fen).move(split(best)).san : '';
  if (!what) what = `${m.san} does not lose anything at once, but it lets your opponent get the better game.`; return { what, missed: s ? (p ? (p.startsWith(s) ? p : `Better is ${s}. ${p}`) : `Better is ${s}.`) : '' };
}
