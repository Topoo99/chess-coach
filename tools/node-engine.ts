// Runs the shipped Stockfish build under Node (copied outside this ESM package so Node loads it as CommonJS).
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import type { Line } from '../src/core/analysis.ts';
export function nodeEngine() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-')); for (const x of ['js', 'wasm']) fs.copyFileSync(`public/engine/stockfish-19-lite-single.${x}`, path.join(d, `stockfish-19-lite-single.${x}`));
  const p = spawn(process.execPath, [path.join(d, 'stockfish-19-lite-single.js')]); let b = ''; let cb: ((l: Line[]) => void) | null = null; let ls: Line[] = [];
  p.stdout.on('data', (x) => { b += x; const a = b.split('\n'); b = a.pop()!; for (const l of a) {
    const m = l.match(/ depth (\d+) .*?score (cp|mate) (-?\d+).* pv (.+)/); if (m) ls[+(l.match(/ multipv (\d+)/)?.[1] ?? 1) - 1] = { depth: +m[1], score: m[2] === 'cp' ? { cp: +m[3] } : { mate: +m[3] }, pv: m[4].trim().split(' ') };
    if (l.startsWith('bestmove') && cb) { const f = cb; cb = null; f(ls); } } });
  return { go: (fen: string, limit: string, multi = 1) => new Promise<Line[]>((r) => { ls = []; cb = r; p.stdin.write(`setoption name MultiPV value ${multi}\nposition fen ${fen}\ngo ${limit}\n`); }), quit: () => { p.kill(); } };
}
