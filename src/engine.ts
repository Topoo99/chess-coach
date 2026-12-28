import type { Line, Score } from './core/analysis.ts';
/** One Stockfish worker, one job at a time. A new urgent job stops the running background one. */
export class Engine {
  private w: Worker | null = null; private lines: Line[] = []; private cur: { res: (l: Line[]) => void; rej: (e: Error) => void } | null = null;
  private chain: Promise<unknown> = Promise.resolve(); private multi = 1; private limited = false; private ready: Promise<void> | null = null;
  constructor(private url = 'engine/stockfish-19-lite-single.js') {}
  private send(s: string) { this.w!.postMessage(s); }
  start(): Promise<void> {
    return (this.ready ??= new Promise((res, rej) => {
      const w = new Worker(new URL(this.url, document.baseURI)); this.w = w;
      const t = setTimeout(() => fail(new Error('Stockfish did not answer')), 30000);
      const fail = (e: Error) => { clearTimeout(t); w.terminate(); this.w = null; this.ready = null; this.cur?.rej(e); this.cur = null; rej(e); };
      w.onerror = (e) => fail(new Error('Stockfish: ' + (e.message || 'error')));
      w.onmessage = (e) => {
        const s = String(e.data);
        if (s === 'uciok') { this.send('setoption name Hash value 16'); this.send('isready'); }
        else if (s === 'readyok') { clearTimeout(t); res(); }
        else this.parse(s);
      };
      this.send('uci');
    }));
  }
  private parse(s: string) {
    if (s.startsWith('info') && s.includes(' pv ') && !/ (upper|lower)bound /.test(s)) {
      const sc = s.match(/ score (cp|mate) (-?\d+)/); if (!sc) return;
      const score: Score = sc[1] === 'cp' ? { cp: +sc[2] } : { mate: +sc[2] };
      const k = +(s.match(/ multipv (\d+)/)?.[1] ?? 1);
      this.lines[k - 1] = { score, depth: +s.match(/ depth (\d+)/)![1], pv: s.split(' pv ')[1].trim().split(' ') };
    } else if (s.startsWith('bestmove')) {
      const best = s.split(' ')[1]; const l = this.lines.filter(Boolean);
      if (this.limited && l[0]) l[0] = { ...l[0], pv: [best] };
      const c = this.cur; this.cur = null; c?.res(l);
    }
  }
  /** `elo` weakens the engine for practice games. The position must not be finished. */
  go(fen: string, ms: number, opt: { multi?: number; elo?: number; moves?: string[] } = {}): Promise<Line[]> {
    const job = async () => {
      await this.start();
      const multi = opt.multi ?? 1; if (multi !== this.multi) { this.send(`setoption name MultiPV value ${multi}`); this.multi = multi; }
      const lim = opt.elo !== undefined; if (lim || this.limited) { this.send(`setoption name UCI_LimitStrength value ${lim}`); if (lim) this.send(`setoption name UCI_Elo value ${Math.max(1320, opt.elo!)}`); this.limited = lim; }
      this.lines = [];
      return new Promise<Line[]>((res, rej) => {
        this.cur = { res, rej }; this.send('position fen ' + fen);
        this.send(`go movetime ${Math.round(ms)}` + (opt.moves ? ' searchmoves ' + opt.moves.join(' ') : ''));
      });
    };
    const p = this.chain.then(job, job); this.chain = p.catch(() => {}); return p;
  }
}
export const engine = new Engine();
