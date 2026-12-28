// Rule-based motif detection on a tactical line. Returns null when unclear: "unclear".
// Precision per motif is measured on labelled Lichess puzzles in tests/motifs.test.ts.
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';

export type Motif = 'mateIn1' | 'mateIn2' | 'mateIn3' | 'backRankMate' | 'hangingPiece' | 'fork' | 'skewer' | 'pin' | 'discoveredAttack';
export const MOTIF_NAMES: Record<Motif, string> = {
  mateIn1: 'mate in 1', mateIn2: 'mate in 2', mateIn3: 'mate in 3', backRankMate: 'back-rank mate', hangingPiece: 'hanging piece',
  fork: 'fork', skewer: 'skewer', pin: 'pin', discoveredAttack: 'discovered attack',
};
export const VAL: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
export const split = (u: string) => ({ from: u.slice(0, 2) as Square, to: u.slice(2, 4) as Square, promotion: u[4] });
const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
const all = (c: Chess) => c.board().flat().filter((x) => x !== null);

const DIRS: Record<string, [number, number][]> = { b: [[1, 1], [1, -1], [-1, 1], [-1, -1]], r: [[1, 0], [-1, 0], [0, 1], [0, -1]], q: [] };
DIRS.q = [...DIRS.b, ...DIRS.r];
/** For a slider: along each ray, the first two pieces met. */
function rays(c: Chess, sq: Square, type: PieceSymbol) {
  const out: { first: Square; second?: Square }[] = [];
  for (const [dx, dy] of DIRS[type] ?? []) {
    let x = sq.charCodeAt(0) - 97 + dx, y = +sq[1] + dy; const hit: Square[] = [];
    while (x >= 0 && x < 8 && y >= 1 && y <= 8 && hit.length < 2) { const s = (String.fromCharCode(97 + x) + y) as Square; if (c.get(s)) hit.push(s); x += dx; y += dy; }
    if (hit[0]) out.push({ first: hit[0], second: hit[1] });
  }
  return out;
}

/** `pv` is the winning line in UCI, played by the side to move in `fen`. `prev` is the move that led to `fen`. */
export function detectMotif(fen: string, pv: string[], prev?: { to: string; captured: boolean }): Motif | null {
  const c = new Chess(fen); const me = c.turn(); const opp = other(me);
  const found: { ply: number; motif: Motif }[] = [];
  for (let i = 0; i < pv.length; i++) {
    const m = split(pv[i]); const before = new Chess(c.fen()); let mv;
    try { mv = c.move(m); } catch { break; }
    if (c.isCheckmate()) {
      if (i % 2) return null;
      const k = all(c).find((p) => p.type === 'k' && p.color === opp)!.square; const rank = opp === 'w' ? '1' : '8';
      if (k[1] === rank && mv.to[1] === rank && 'rq'.includes(c.get(mv.to)!.type)) {
        const up = opp === 'w' ? '2' : '7';
        const front = [-1, 0, 1].map((d) => String.fromCharCode(k.charCodeAt(0) + d) + up).filter((s) => /^[a-h]/.test(s)) as Square[];
        if (front.every((s) => c.get(s)?.color === opp && !c.attackers(s, me).length)) return 'backRankMate';
      }
      const n = i / 2 + 1; return n <= 3 ? (`mateIn${n}` as Motif) : null;
    }
    if (i % 2) continue;
    const reply = pv[i + 1] ? split(pv[i + 1]) : null; const follow = pv[i + 2] ? split(pv[i + 2]) : null;
    // hanging piece: first move takes a real, undefended piece that did not just capture
    if (i === 0 && mv.captured && VAL[mv.captured] >= 3 && !c.attackers(mv.to, opp).length && !(prev?.captured && prev.to === mv.to) && !before.inCheck()) found.push({ ply: i, motif: 'hangingPiece' });
    if (!follow) continue;
    const target = (() => { const t = new Chess(c.fen()); if (reply) { try { t.move(reply); } catch { return null; } } return t.get(follow.to) ? { sq: follow.to, type: t.get(follow.to)!.type } : null; })();
    if (!target || VAL[target.type] < 3) continue;
    const wasThere = c.get(target.sq)?.color === opp; // the piece won later was already on that square
    const piece = c.get(mv.to)!;
    if (follow.from === mv.to && wasThere) {
      const hits = all(c).filter((p) => p.color === opp && p.type !== 'p' && c.attackers(p.square, me).includes(mv.to)
        && (p.type === 'k' || VAL[p.type] > VAL[piece.type] || !c.attackers(p.square, opp).length));
      const ray = rays(c, mv.to, piece.type).find((r) => r.second === target.sq && reply?.from === r.first && c.get(r.first)?.color === opp);
      if (ray && VAL[c.get(ray.first)!.type] > VAL[target.type]) found.push({ ply: i, motif: 'skewer' });
      else if (hits.length >= 2 && hits.some((h) => h.square === target.sq)) found.push({ ply: i, motif: 'fork' });
    }
    if (follow.from !== mv.to && wasThere && !c.attackers(target.sq, me).includes(mv.to)) {
      const slider = before.get(follow.from);
      if (slider && 'brq'.includes(slider.type) && !before.attackers(target.sq, me).includes(follow.from) && c.attackers(target.sq, me).includes(follow.from)) found.push({ ply: i, motif: 'discoveredAttack' });
    }
    // pin: the piece that is won was standing in front of its king (or a bigger piece) on our slider's line
    if (wasThere) for (const s of all(c).filter((p) => p.color === me && 'brq'.includes(p.type))) {
      const r = rays(c, s.square, s.type).find((x) => x.first === target.sq && x.second && c.get(x.second)?.color === opp);
      if (r && c.get(r.second!)!.type === 'k' && target.type !== 'q' ) { found.push({ ply: i, motif: 'pin' }); break; }
    }
  }
  found.sort((a, b) => a.ply - b.ply);
  return found[0]?.motif ?? null;
}

/** Only motifs with measured precision >= 0.8 on the labelled set may steer a training week (checked by the tests). */
export const DRIVABLE: Motif[] = ['fork', 'hangingPiece', 'discoveredAttack', 'mateIn1', 'mateIn2', 'mateIn3', 'backRankMate'];
