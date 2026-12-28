# Chess Coach

A personal, offline chess coach for iPhone: Learn, Practice, Play, Review, Progress.

```
npm install
npm run build     # dist/
npm test          # coach rules, PGN, backup, content, engine
npm run e2e       # the whole app in WebKit with the server switched off
npm run days      # two weeks of training in one go
npm run verify    # every puzzle and position with Stockfish -> content/REPORT.md
npm run counts    # content by area and level -> content/COUNTS.md
```

Written content is in `content/*.txt`; `tools/openings.ts`, `tools/endgames.ts`, `tools/masters.ts` and `tools/content.ts` check it and write `src/data`.

Licence: GPL-3.0-or-later (`public/LICENSE.txt`). Stockfish.js 19.0.2 (GPL-3.0): https://github.com/nmrugg/stockfish.js · chessground (GPL-3.0-or-later): https://github.com/lichess-org/chessground · chess.js (BSD-2-Clause) · Lichess puzzles and games (CC0) · Lichess tablebase results · master game moves from pgnmentor.com collections · cburnett pieces (GPLv2+) · Bricolage Grotesque (OFL-1.1)

App: https://topoo99.github.io/chess-coach/ (branch gh-pages holds the built app; keep this address, phone data belongs to it)
