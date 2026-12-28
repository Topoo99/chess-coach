import fs from 'node:fs'; import { detectMotif, split, type Motif } from '../src/core/motifs.ts'; import { Chess } from 'chess.js';
const rows = JSON.parse(fs.readFileSync('tests/fixtures/motifs.json', 'utf8')) as [string, string, string, number, string[]][];
export function measure() {
  const s: Record<string, { tp: number; fp: number; fn: number }> = {}; let unknown = 0;
  for (const [, fen, moves, , tags] of rows) {
    const m = moves.split(' '); const c = new Chess(fen); const p = c.move(split(m[0]));
    const got = detectMotif(c.fen(), m.slice(1), { to: p.to, captured: !!p.captured }); if (!got) unknown++;
    if (got) { s[got] ??= { tp: 0, fp: 0, fn: 0 }; s[got][tags.includes(got) ? 'tp' : 'fp']++; }
    for (const t of tags) if (['mateIn1', 'mateIn2', 'mateIn3', 'backRankMate', 'hangingPiece', 'fork', 'skewer', 'pin', 'discoveredAttack'].includes(t) && t !== got) { s[t] ??= { tp: 0, fp: 0, fn: 0 }; s[t].fn++; }
  }
  return { n: rows.length, unknown, s: Object.fromEntries(Object.entries(s).map(([k, v]) => [k as Motif, { ...v, precision: v.tp / Math.max(1, v.tp + v.fp), recall: v.tp / Math.max(1, v.tp + v.fn) }])) };
}
if (process.argv[1].endsWith('motif-report.ts')) { const r = measure(); console.log('puzzles', r.n, 'unknown', r.unknown); console.table(r.s); }
