// Builds public/data/puzzles.json (5,000 CC0 puzzles) and tests/fixtures/motifs.json from the Lichess CSV.
// node tools/pack.ts <lichess_db_puzzle.csv.zst>
import fs from 'node:fs'; import zlib from 'node:zlib';
import { Chess } from 'chess.js';
import { BANDS, T, ALL_THEMES, bandOfTheme } from '../src/core/rules.ts';
const PER = 178, MIX = 5000 - ALL_THEMES.length * PER;
type Row = [string, string, string, number, string[]];
const pool: Record<string, { gate: Row[]; train: Row[]; seenG: number; seenT: number }> = {};
for (const t of [...ALL_THEMES, 'mix']) pool[t] = { gate: [], train: [], seenG: 0, seenT: 0 };
let seed = 20261227; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const CAP = 900;
const keep = (a: Row[], seen: number, r: Row) => { if (a.length < CAP) a.push(r); else { const i = Math.floor(rnd() * seen); if (i < CAP) a[i] = r; } };
const motif: Record<string, Row[]> = {}; let motifSeen = 0; let rows = 0;
function line(l: string) {
  const f = l.split(','); if (f.length < 8 || f[0] === 'PuzzleId') return; rows++;
  const r = +f[3]; if (!(+f[4] <= 90 && +f[5] >= 85 && +f[6] >= 500)) return;
  const th = f[7].split(' '); const row: Row = [f[0], f[1], f[2], r, th];
  if (rnd() < 0.004 && motifSeen < 6000) { motifSeen++; (motif.all ??= []).push(row); }
  for (const t of th) {
    const p = pool[t]; if (!p) continue; const b = BANDS[bandOfTheme(t)]; const g = b.top - T.gateBelowTop;
    if (Math.abs(r - g) <= T.gateWindow) keep(p.gate, ++p.seenG, row);
    else if (r >= b.low - 200 && r <= b.top + 150) keep(p.train, ++p.seenT, row);
  }
  if (r >= 2000 && r <= 2500) keep(pool.mix.train, ++pool.mix.seenT, row);
}
const d = fs.readFileSync(process.argv[2]); let o = 0, tail = '', frames = 0;
while (o + 12 <= d.length && d.readUInt32LE(o) === 0x184d2a50) {
  const n = d.readUInt32LE(o + 8); o += 12; if (o + n > d.length) throw new Error('truncated file');
  const s = tail + zlib.zstdDecompressSync(d.subarray(o, o + n), { params: { [zlib.constants.ZSTD_d_windowLogMax]: 27 } }).toString('latin1'); o += n; frames++;
  const a = s.split('\n'); tail = a.pop()!; a.forEach(line);
}
if (tail) line(tail);
const used = new Set<string>(); const out: unknown[] = []; const report: string[] = [];
const legal = (r: Row) => { try { const c = new Chess(r[1]); for (const m of r[2].split(' ')) c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] }); return true; } catch { return false; } };
function take(a: Row[], n: number, t: string) { let k = 0; for (const r of a) { if (k >= n) break; if (used.has(r[0]) || !legal(r)) continue; used.add(r[0]); out.push([r[0], r[1], r[2], r[3], t]); k++; } return k; }
// rarest themes choose first
for (const t of [...ALL_THEMES].sort((a, b) => pool[a].seenG - pool[b].seenG)) {
  const p = pool[t]; const g = take(p.gate, 70, t); const tr = take(p.train, PER - g, t); report.push(`${BANDS[bandOfTheme(t)].name} ${t}: gate ${g} (dataset ${p.seenG}), train ${tr}`);
}
report.push(`mix 2000+: ${take(pool.mix.train, MIX + (ALL_THEMES.length * PER - out.length), 'mix')}`);
fs.mkdirSync('public/data', { recursive: true }); fs.mkdirSync('tests/fixtures', { recursive: true });
fs.writeFileSync('public/data/puzzles.json', JSON.stringify({ source: 'https://database.lichess.org/#puzzles', licence: 'CC0-1.0', dataset: '2026-12', columns: ['id', 'fen', 'moves', 'rating', 'theme'], puzzles: out }));
fs.writeFileSync('tests/fixtures/motifs.json', JSON.stringify(motif.all.filter((r) => !used.has(r[0]) && legal(r)).slice(0, 4000)));
fs.writeFileSync('docs/puzzle-pack.txt', `rows ${rows}, frames ${frames}, pack ${out.length}\n` + report.sort().join('\n') + '\n');
