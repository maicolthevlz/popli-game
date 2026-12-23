#!/usr/bin/env node
// Structural and simulation validation. This is NOT an authenticated competitive backend.
// Ranked validation requires a complete canonical run; server must additionally issue seed/session and enforce submissions.
require('../js/core.js'); require('../js/sim.js'); const P = globalThis.P;
try {
  const file = process.argv[2];
  if (!file) throw new Error('Uso: node tools/verify-replay.js replay.json [--ranked]');
  const fs = require('fs');
  if (fs.statSync(file).size > 8 * 1024 * 1024) throw new Error('Archivo demasiado grande');
  const ranked = process.argv.includes('--ranked');
  const rep = P.normalizeReplay(JSON.parse(fs.readFileSync(file, 'utf8')), { ranked });
  const G = P.runReplay(rep);
  const taps = rep.inputs.filter(i => i.t === 'd').length;
  const checks = { scoreMatches: rep.claimedScore == null ? !ranked : G.score === rep.claimedScore,
    exactTicks: G.tick === rep.ticks, reasonMatches: !rep.why || G.overWhy === rep.why,
    tapRateHeuristic: taps / Math.max(1,G.t) <= 14,
    completed: !ranked || (G.over && ['time','lives','cap'].includes(G.overWhy)) };
  const valid = Object.values(checks).every(Boolean);
  console.log(JSON.stringify({score:G.score,ticks:G.tick,why:G.overWhy,taps,ranked,checks,valid},null,2));
  process.exitCode = valid ? 0 : 2;
} catch (e) { console.error(e.message); process.exitCode = 2; }
