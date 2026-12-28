// Levels, spaced repetition and the level test. Pure code, shared by the app and the tests.

export type BandId = 0 | 1 | 2 | 3 | 4 | 5;
export interface Band { name: string; low: number; top: number; themes: string[]; maxBlunders: number }

export const BANDS: Band[] = [
  { name: '0-800', low: 400, top: 800, themes: ['hangingPiece', 'mateIn1', 'fork', 'pin'], maxBlunders: 4 },
  { name: '800-1100', low: 800, top: 1100, themes: ['mateIn2', 'skewer', 'discoveredAttack', 'backRankMate', 'deflection', 'attackingF2F7'], maxBlunders: 3 },
  { name: '1100-1400', low: 1100, top: 1400, themes: ['mateIn3', 'attraction', 'sacrifice', 'trappedPiece', 'capturingDefender', 'doubleCheck'], maxBlunders: 2 },
  { name: '1400-1700', low: 1400, top: 1700, themes: ['intermezzo', 'defensiveMove', 'clearance', 'kingsideAttack', 'exposedKing', 'long'], maxBlunders: 1.5 },
  { name: '1700-2000', low: 1700, top: 2000, themes: ['quietMove', 'interference', 'xRayAttack', 'zugzwang', 'veryLong'], maxBlunders: 1 },
  { name: '2000+', low: 2000, top: 2400, themes: [], maxBlunders: 0 },
];
export const ALL_THEMES = BANDS.flatMap((b) => b.themes);
export const bandOfTheme = (t: string) => BANDS.findIndex((b) => b.themes.includes(t));
export const bandOfRating = (r: number) => { const i = BANDS.findIndex((b) => r < b.top); return (i < 0 ? 5 : i) as BandId; };

// Difficulty of exercises. Measuring uses one fixed difficulty per level; training follows the player.
export const T = { gateBelowTop: 240, trainGap: 147 };

export const expected = (skill: number, puzzle: number) => 1 / (1 + 10 ** ((puzzle - skill) / 400));
export const median = (a: number[]) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
// ---- Spaced repetition ---------------------------------------------------------------------------
export const STEPS = [1, 3, 7, 14, 30, 90];
export const addDays = (day: string, n: number) => { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
export interface Srs { step: number; due: string; done: boolean }
export const newSrs = (day: string): Srs => ({ step: 0, due: addDays(day, STEPS[0]), done: false });
export function reviewSrs(s: Srs, ok: boolean, day: string): Srs {
  if (!ok) return newSrs(day);
  const step = s.step + 1;
  return step >= STEPS.length ? { ...s, done: true } : { step, due: addDays(day, STEPS[step]), done: false };
}
// ---- Placement test: Bayesian, 12-15 puzzles -----------------------------------------------------
export class Placement {
  grid = Array.from({ length: 45 }, (_, i) => 300 + i * 50);
  p = this.grid.map((g) => Math.exp(-((g - 1000) ** 2) / (2 * 400 ** 2)));
  n = 0;
  constructor() { this.norm(); }
  private norm() { const s = this.p.reduce((a, b) => a + b, 0); this.p = this.p.map((x) => x / s); }
  get mean() { return this.grid.reduce((a, g, i) => a + g * this.p[i], 0); }
  get sd() { const m = this.mean; return Math.sqrt(this.grid.reduce((a, g, i) => a + (g - m) ** 2 * this.p[i], 0)); }
  answer(rating: number, ok: boolean) { this.p = this.p.map((x, i) => { const e = expected(this.grid[i], rating); return x * (ok ? e : 1 - e); }); this.n++; this.norm(); }
  get done() { return this.n >= 15 || (this.n >= 12 && this.sd < 130); }
  /** Start a little low: too easy is fixed in days, too hard kills motivation. */
  get start() { return Math.round(this.mean - 0.5 * this.sd); }
}
