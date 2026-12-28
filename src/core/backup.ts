export const FORMAT = 'chess-coach-backup'; export const VERSION = 2;
export const PARTS = ['kv', 'themes', 'attempts', 'games', 'cards', 'sessions', 'endgames', 'lessons', 'topics'] as const;
export type Part = (typeof PARTS)[number];
export type Backup = { format: string; version: number; exportedAt: string; data: Record<Part, Record<string, unknown>[]> };
const KEY: Partial<Record<Part, string>> = { kv: 'k', themes: 'theme' };
/** Full validation happens before any stored data is touched. */
export function readBackup(text: string): { ok: true; backup: Backup } | { ok: false; error: string } {
  let j: Backup; try { j = JSON.parse(text); } catch { return { ok: false, error: 'This file is not valid JSON.' }; }
  if (j?.format !== FORMAT) return { ok: false, error: 'This file is not a backup from this app.' };
  if (!(j.version >= 1 && j.version <= VERSION)) return { ok: false, error: `Version ${j.version} is newer than this app. Update the app first.` };
  if (j.version === 1 && j.data) j.data.topics ??= []; // made before the coach existed
  for (const p of PARTS) {
    const a = j.data?.[p]; const k = KEY[p] ?? 'id';
    if (!Array.isArray(a) || a.some((r) => !r || typeof r !== 'object' || typeof r[k] !== 'string')) return { ok: false, error: `The backup is incomplete or damaged (${p}).` };
  }
  if (j.data.themes.some((t) => typeof t.rating !== 'number' || !Array.isArray(t.gates))) return { ok: false, error: 'The backup is damaged (themes).' };
  if (j.data.topics.some((t) => typeof t.status !== 'string' || !Array.isArray(t.un))) return { ok: false, error: 'The backup is damaged (topics).' };
  if (j.data.cards.some((c) => typeof c.fen !== 'string' || !c.srs)) return { ok: false, error: 'The backup is damaged (cards).' };
  return { ok: true, backup: j };
}
