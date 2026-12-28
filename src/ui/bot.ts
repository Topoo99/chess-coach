import { Chess } from 'chess.js'; import { engine } from '../engine.ts'; import { winPct } from '../core/analysis.ts';
/** A human-like opponent: it looks at several moves and picks a weaker one more often the lower its level, and now and then it simply overlooks something. */
export async function botMove(fen: string, level: number): Promise<string> {
  const c = new Chess(fen); const all = c.moves({ verbose: true }); if (all.length === 1) return all[0].lan; const x = Math.max(0, Math.min(1, (level - 400) / 1800)); if (level >= 2300) return (await engine.go(fen, 600))[0].pv[0];
  const ls = await engine.go(fen, 160 + 300 * x, { multi: level < 1000 ? 10 : level < 1600 ? 7 : 5 }); const best = winPct(ls[0].score); const mate = all.find((m) => m.san.includes('#')); if (mate && Math.random() < 0.35 + 0.65 * x) return mate.lan;
  if (Math.random() < 0.16 * (1 - x) ** 2) { const m = all.filter((q) => q.piece !== 'k' || all.length < 8); return (m[Math.floor(Math.random() * m.length)] ?? all[0]).lan; }
  const tau = 1.2 + 13 * (1 - x) ** 1.5; const w = ls.map((l) => { const m = all.find((q) => q.lan === l.pv[0]); return Math.exp(-(best - winPct(l.score)) / tau) * (m?.captured ? 1.35 : 1); }); let r = Math.random() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) return ls[i].pv[0]; } return ls[0].pv[0];
}
