// Renders the app icons from src/knight.svg.
import { webkit } from '@playwright/test'; import fs from 'node:fs';
const svg = fs.readFileSync('src/knight.svg', 'utf8'); const b = await webkit.launch(); const p = await b.newPage();
for (const n of [180, 192, 512]) { await p.setViewportSize({ width: n, height: n }); await p.setContent(`<body style="margin:0;background:#0d2145;height:100vh;display:grid;place-items:center">${svg.replace('<svg', '<svg width="64%"')}`); await p.screenshot({ path: `public/icon-${n}.png` }); } await b.close();
