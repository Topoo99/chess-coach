// The coach: which topic, when to stop, when to move on. Pure rules, no DOM and no storage; tests/coach.test.ts runs exactly this code.
import { addDays, daysBetween, type BandId } from './rules.ts';
export type Domain = 'thinking' | 'tactics' | 'calculation' | 'strategy' | 'openings' | 'endgames' | 'masters';
export const DOMAINS: Domain[] = ['thinking', 'tactics', 'calculation', 'strategy', 'openings', 'endgames', 'masters'];
export interface TopicInfo { id: string; domain: Domain; band: number; as?: 'w' | 'b'; src?: string }
/** locked, learn (lesson next), practice (new exercises), apply (show it in games), retest (surprise check a week later), done (light upkeep), parked (set aside with a date). */
export type Status = 'locked' | 'learn' | 'practice' | 'apply' | 'retest' | 'done' | 'parked';
export interface TopicState { id: string; status: Status; rating: number; lessonFails: number; un: number[]; unDays: string[]; rounds: number; applied: number; repeats: number; due: string | null; last: string; form: number; why?: string; assumed?: boolean; since: string }
export type States = Record<string, TopicState>;
export const C = { un: 10, unWins: 8, unDays: 2, rounds: 7, applyNeed: 2, retestDays: 7, retestN: 5, retestNeed: 4, parkDays: 14, maxOpen: 4, unitSize: 5, unitNeed: 7, unitN: 10, lessonFails: 3 };
/** What counts as success in practice. Openings and endings are whole tasks, so fewer of them are needed. */
export const NEED = ({ domain: d, src }: { domain: Domain; src?: string }) => (d === 'openings' ? { un: 2, wins: 2, days: 2 } : src?.startsWith('play:') ? { un: 3, wins: 2, days: 2 } : d === 'endgames' && src === 'ending' ? { un: 4, wins: 3, days: 2 } : { un: C.un, wins: C.unWins, days: C.unDays });
/** Share of the work per domain and level. */
export const SHARE: Record<Domain, number>[] = [
  { thinking: 26, tactics: 28, calculation: 6, strategy: 10, openings: 14, endgames: 12, masters: 4 }, { thinking: 20, tactics: 27, calculation: 8, strategy: 13, openings: 14, endgames: 13, masters: 5 },
  { thinking: 15, tactics: 24, calculation: 11, strategy: 17, openings: 13, endgames: 14, masters: 6 }, { thinking: 12, tactics: 20, calculation: 14, strategy: 19, openings: 13, endgames: 15, masters: 7 },
  { thinking: 11, tactics: 17, calculation: 17, strategy: 19, openings: 12, endgames: 16, masters: 8 }, { thinking: 10, tactics: 15, calculation: 20, strategy: 20, openings: 11, endgames: 15, masters: 9 }];
export const newTopic = (id: string, day: string, rating: number, status: Status = 'locked'): TopicState => ({ id, status, rating, lessonFails: 0, un: [], unDays: [], rounds: 0, applied: 0, repeats: 0, due: null, last: '', form: 0, since: day });
/** Objectives: small groups of topics that mix all domains. The order inside a level is fixed, the coach may pull a topic forward. */
export function units(topics: TopicInfo[], band: number): TopicInfo[][] {
  const mine = topics.filter((t) => t.band === band); const at = DOMAINS.flatMap((d, k) => { const l = mine.filter((t) => t.domain === d); return l.map((t, i) => ({ t, p: i / l.length + k / 1000 })); }).sort((a, b) => a.p - b.p).map((x) => x.t);
  const n = Math.max(1, Math.round(at.length / C.unitSize)); return Array.from({ length: n }, (_, i) => at.slice(Math.round((i * at.length) / n), Math.round(((i + 1) * at.length) / n)));
}
export const unitId = (band: number, i: number) => `u${band}-${i}`;
export const open = (s: Status) => s === 'learn' || s === 'practice';
/** A topic no longer blocks the road once it is being applied, waiting for the retest, finished or parked. */
export const passed = (s: Status) => s === 'apply' || s === 'retest' || s === 'done' || s === 'parked';
export function initTopics(topics: TopicInfo[], band: number, day: string, rating: number, known: string[] = []): States { const o: States = {}; for (const t of topics) { o[t.id] = newTopic(t.id, day, rating); if (t.band < band) Object.assign(o[t.id], { status: 'done', assumed: true, due: addDays(day, 3 + (o[t.id].id.length % 20)) }); else if (known.includes(t.id)) o[t.id].why = 'You said you know this one by heart. Show it once and we go on.'; } return o; }
export interface Leak { id: string; weight: number; /** the mistake happened in this game */ game: string; day: string }
/** Share of the lost points per topic, 0 to 1. Old games weigh little: half of them were experiments. */
export function leakScore(leaks: Leak[], today: string): Map<string, number> { const m = new Map<string, number>(); let sum = 0; for (const l of leaks) { const w = l.weight * Math.max(0.3, 1 - Math.max(0, daysBetween(l.day, today)) / 90); m.set(l.id, (m.get(l.id) ?? 0) + w); sum += w; } if (sum) for (const [k, v] of m) m.set(k, v / Math.max(sum, 3)); return m; }
/** Opens topics: the current objective first, and any topic of this level that costs many points now. */
export function refresh(st: States, topics: TopicInfo[], band: number, unitsDone: string[], leaks: Map<string, number>, day: string): { states: States; unit: number; events: { id: string; what: 'open' | 'again' }[] } {
  const s: States = { ...st }; const ev: { id: string; what: 'open' | 'again' }[] = []; const us = units(topics, band); let u = us.findIndex((_, i) => !unitsDone.includes(unitId(band, i))); if (u < 0) u = us.length;
  for (const t of topics) { const x = s[t.id]; if (x.status === 'parked' && x.due && x.due <= day && t.band <= band) { s[t.id] = { ...x, status: x.lessonFails >= C.lessonFails ? 'learn' : 'practice', rounds: 0, lessonFails: 0, un: [], unDays: [], form: x.form + 1, due: null, why: 'It was set aside. Now is a good time for a new try, in another form.' }; ev.push({ id: t.id, what: 'again' }); } }
  const count = () => topics.filter((t) => open(s[t.id].status)).length; const unlock = (t: TopicInfo, why: string) => { s[t.id] = { ...s[t.id], status: 'learn', since: day, why: s[t.id].why ?? why }; ev.push({ id: t.id, what: 'open' }); };
  const busy = (d: Domain) => topics.some((t) => t.domain === d && open(s[t.id].status));
  const hot = topics.filter((t) => t.band === band && s[t.id].status === 'locked' && (leaks.get(t.id) ?? 0) >= 0.15).sort((a, b) => leaks.get(b.id)! - leaks.get(a.id)!)[0]; if (hot && count() < C.maxOpen + 1) unlock(hot, 'It costs you the most points in your games right now.');
  if (u < us.length) for (const free of [true, false]) for (const t of us[u]) if (s[t.id].status === 'locked' && count() < C.maxOpen && (!free || !busy(t.domain))) unlock(t, 'It is the next step of your current objective.');
  return { states: s, unit: u, events: ev };
}
export function onLesson(t: TopicState, passed: boolean, day: string, domain: Domain): TopicState {
  if (passed) return { ...t, status: domain === 'masters' ? 'done' : 'practice', last: day, lessonFails: 0, why: undefined }; const f = t.lessonFails + 1;
  return f >= C.lessonFails ? { ...t, status: 'parked', lessonFails: f, last: day, due: addDays(day, C.parkDays), why: 'Too hard for now. It comes back in two weeks, in another form.' } : { ...t, lessonFails: f, form: t.form + 1, last: day, why: 'The idea was not clear yet. We look at it again with other positions.' };
}
/** The player showed the idea before the lesson: straight to practice evidence, no beginner lesson. */
export const onShown = (t: TopicState, r: number[], day: string): TopicState => (r.filter(Boolean).length >= r.length - 1 ? { ...t, status: 'apply', un: r, unDays: [day], last: day, why: 'You already know this one. Now it has to show in your games.' } : { ...t, last: day });
/** A round of practice. Only new exercises at the fixed difficulty count for moving on. */
export function onPractice(t: TopicState, unseen: number[], day: string, info: { domain: Domain; src?: string }): TopicState {
  const k = NEED(info); const un = [...t.un, ...unseen].slice(-k.un); const unDays = unseen.length && !t.unDays.includes(day) ? [...t.unDays, day] : t.unDays; const n: TopicState = { ...t, un, unDays, rounds: t.rounds + 1, last: day, why: undefined };
  if (un.length >= k.un && un.filter(Boolean).length >= k.wins && unDays.length >= k.days) return { ...n, status: 'apply', applied: 0, repeats: 0 };
  if (n.rounds >= C.rounds) return { ...n, status: 'parked', due: addDays(day, C.parkDays), why: 'You worked on it long enough for now. It comes back in two weeks, in another form.' }; return n;
}
/** One piece of evidence from a game (or an ending played out). A topic the games cannot show within three weeks is tested anyway: missing games never block learning. */
export function onApply(t: TopicState, good: boolean, day: string): TopicState {
  if (t.status === 'done' && !good) return t; if (t.status !== 'apply') return t;
  if (good) { const applied = t.applied + 1; return applied >= C.applyNeed ? { ...t, applied, status: 'retest', due: addDays(day, C.retestDays), why: undefined } : { ...t, applied }; }
  const repeats = t.repeats + 1; return repeats >= 2 ? { ...t, status: 'practice', applied: 0, repeats: 0, rounds: 0, un: [], unDays: [], form: t.form + 1, why: 'The mistake came back in your games, so we train it again in another form.' } : { ...t, applied: 0, repeats };
}
export const onRetest = (t: TopicState, right: number, n: number, day: string): TopicState => (right >= Math.ceil((n * C.retestNeed) / C.retestN) ? { ...t, status: 'done', assumed: false, due: addDays(day, t.status === 'done' ? 45 : 30), last: day, why: undefined } : { ...t, status: 'practice', un: [], unDays: [], rounds: 0, form: t.form + 1, due: null, last: day, why: 'Part of it was forgotten. That is normal: we train it once more, differently.' });
/** Objective passed, or level finished. */
export const unitReady = (st: States, unit: TopicInfo[]) => unit.every((t) => passed(st[t.id].status));
export const bossReady = (st: States, topics: TopicInfo[], band: number, unitsDone: string[]) => units(topics, band).every((_, i) => unitsDone.includes(unitId(band, i))) && topics.filter((t) => t.band === band && ['retest', 'done'].includes(st[t.id].status)).length >= 0.6 * topics.filter((t) => t.band === band).length;
export type Step = { type: 'warm' | 'learn' | 'practice' | 'retest' | 'play' | 'unit' | 'boss' | 'ending'; topic?: string; n?: number; why: string; ok?: number; of?: number };
export interface PlanInput { states: States; topics: TopicInfo[]; band: BandId; unitsDone: string[]; leaks: Map<string, number>; day: string; due: number; recent: Domain[]; sinceGame: number; unitWait: boolean; bossWait: boolean }
/** Today's session: warm-up, the main thing, one or two small doses from other domains, and a game every second session. */
export function plan(i: PlanInput): Step[] {
  const { states: s, topics, band, day } = i; const out: Step[] = []; const info = new Map(topics.map((t) => [t.id, t])); if (i.due) out.push({ type: 'warm', n: Math.min(6, i.due), why: 'Your old mistakes come back at the right moment, so they stay in memory.' });
  const us = units(topics, band); const u = us.findIndex((_, k) => !i.unitsDone.includes(unitId(band, k)));
  const share = SHARE[band]; const have = (d: Domain) => i.recent.filter((x) => x === d).length / Math.max(1, i.recent.length); const need = (d: Domain) => share[d] / 100 - have(d);
  const score = (t: TopicInfo) => (i.leaks.get(t.id) ?? 0) * 2 + need(t.domain) + (s[t.id].status === 'practice' ? 0.12 : 0) + Math.min(0.2, s[t.id].last ? daysBetween(s[t.id].last, day) * 0.03 : 0.05); const best = (a: TopicInfo[]) => [...a].sort((x, y) => score(y) - score(x) || x.id.localeCompare(y.id));
  const boss = bossReady(s, topics, band, i.unitsDone); let main = 0;
  if (boss && !i.bossWait) return [...out, { type: 'boss', why: 'Everything in this level is ready. Two games without help open the next one.' }];
  if (u >= 0 && unitReady(s, us[u]) && !i.unitWait) { out.push({ type: 'unit', topic: unitId(band, u), n: C.unitN, why: 'You finished every topic of this objective. A short test, then the chest.' }); main++; }
  const checks = topics.filter((t) => ['retest', 'done'].includes(s[t.id].status) && s[t.id].due && s[t.id].due! <= day && t.domain !== 'masters').sort((a, b) => s[a.id].due!.localeCompare(s[b.id].due!));
  if (checks[0]) out.push({ type: 'retest', topic: checks[0].id, n: s[checks[0].id].status === 'done' ? 3 : C.retestN, why: 'A surprise check: is it still there after some time?' });
  const used = new Set<Domain>(); const cand = best(topics.filter((t) => open(s[t.id].status) && s[t.id].last !== day)); const add = (t: TopicInfo) => { used.add(t.domain); const l = i.leaks.get(t.id) ?? 0; out.push({ type: s[t.id].status === 'learn' ? 'learn' : 'practice', topic: t.id, n: 6, why: s[t.id].why ?? (l >= 0.15 ? 'It costs you the most points in your games right now.' : s[t.id].status === 'learn' ? 'It is the next step of your objective.' : 'New positions, to see if the idea holds.') }); main++; };
  for (const t of cand) { if (main >= 3) break; if (!used.has(t.domain)) add(t); }
  const end = topics.find((t) => t.src === 'ending' && s[t.id].status === 'apply' && s[t.id].last !== day); if (end && main < 3) { out.push({ type: 'ending', topic: end.id, why: 'You know the idea. Now play it out against Stockfish.' }); main++; }
  if (main < 2) for (const t of best(topics.filter((t) => ['apply', 'done', 'retest'].includes(s[t.id].status) && t.band <= band && s[t.id].last !== day && !used.has(t.domain) && t.domain !== 'masters' && !out.some((o) => o.topic === t.id)))) { if (main >= 2) break; used.add(t.domain); out.push({ type: 'practice', topic: t.id, n: 5, why: 'A small dose to keep it sharp.' }); main++; }
  const waiting = topics.filter((t) => s[t.id].status === 'apply' && t.src !== 'ending'); if (i.sinceGame >= 1 || (waiting.length && main < 3)) { const o = waiting.find((t) => t.domain === 'openings'); out.push({ type: 'play', topic: o?.id, why: waiting.length ? 'Now show in a game what you learned.' : 'Training counts only when it shows in a game.' }); } void info;
  return out;
}
// ---- Motivation: streak with freezes, experience, quest. A missed day costs nothing. -------------------------------------
export interface Game { xp: number; streak: number; best: number; days: number; freezes: number; last: string; chests: number; quest: { day: string; kind: number; have: number; done: boolean }; sound: boolean; log: { day: string; xp: number }[] }
export const newGame = (): Game => ({ xp: 0, streak: 0, best: 0, days: 0, freezes: 2, last: '', chests: 0, quest: { day: '', kind: 0, have: 0, done: false }, sound: true, log: [] });
/** Called once a session is finished. Freezes cover missed days; without freezes the flame rests and goes on from where it was. */
export function dayDone(g: Game, day: string): { game: Game; froze: number; rested: boolean } { if (g.last === day) return { game: g, froze: 0, rested: false }; const gap = g.last ? daysBetween(g.last, day) - 1 : 0; const froze = gap > 0 && gap <= g.freezes ? gap : 0; const streak = g.streak + 1; const days = g.days + 1; const freezes = Math.min(3, g.freezes - froze + (days % 5 === 0 ? 1 : 0)); return { game: { ...g, streak, best: Math.max(g.best, streak), days, freezes, last: day }, froze, rested: gap > 0 && !froze }; }
export const flame = (g: Game, day: string): 'on' | 'waiting' | 'resting' => (g.last === day ? 'on' : !g.last || daysBetween(g.last, day) - 1 <= g.freezes ? 'waiting' : 'resting');
export const addXp = (g: Game, n: number, day: string): Game => { const l = g.log.at(-1); return { ...g, xp: g.xp + n, log: (l?.day === day ? [...g.log.slice(0, -1), { day, xp: l.xp + n }] : [...g.log, { day, xp: n }]).slice(-60) }; };
export const XP = { lesson: 20, practice: 15, moveOn: 30, applied: 25, retest: 30, unit: 60, boss: 200, session: 10, clean: 20, quest: 15 };
export const QUESTS = [{ text: 'Finish today’s session', need: 1 }, { text: 'Solve 5 new exercises on the first try', need: 5 }, { text: 'Pass a lesson, a test or a surprise check', need: 1 }, { text: 'Play a game and keep all your pieces safe', need: 1 }] as const;
export const questOf = (day: string) => [...day].reduce((a, c) => a + c.charCodeAt(0) * 7, 0) % QUESTS.length;
export function quest(g: Game, day: string, kind: number, n = 1): { game: Game; won: boolean } { const q = g.quest.day === day ? g.quest : { day, kind: questOf(day), have: 0, done: false }; if (q.done || q.kind !== kind) return { game: { ...g, quest: q }, won: false }; const have = Math.max(0, q.have + n); const done = have >= QUESTS[kind].need; const game = { ...g, quest: { ...q, have, done } }; return { game: done ? addXp(game, XP.quest, day) : game, won: done }; }
