const test = require('node:test'), assert = require('node:assert/strict');
require('../js/core.js'); require('../js/evolution-legacy.js'); require('../js/evolution.js'); require('../js/sim.js'); const P = global.P;
const MODES = P.MODE_ORDER.filter((m) => !P.MODES[m].locked && m !== 'evolution' && m !== 'training');
function run(mode, seed, rev, bot, ticks = 60 * 90) { const G = P.createGame({ mode, seed, rev, events: false }); const b = P.makeBot(bot, seed + 1);
  for (let i = 0; i < ticks && !G.over; i++) P.step(G, b(G)); return G; }
test('recordings without a rev field (made before rev 1) still replay with the original rules', () => {
  for (const m of MODES) { const G = run(m, 77, 0, { delay: .4, err: .4, gap: .2 }); const rep = P.makeReplay(G); delete rep.rev;
    const R = P.runReplay(JSON.parse(JSON.stringify(rep))); assert.equal(R.rev, 0, m); assert.equal(R.score, G.score, m); assert.equal(R.tick, G.tick, m); }
});
test('recordings made with rev 1 still replay with rev 1 rules', () => {
  for (const m of MODES) { const G = run(m, 79, 1, { delay: .3, err: .1, gap: .15 }); const R = P.runReplay(JSON.parse(JSON.stringify(P.makeReplay(G))));
    assert.equal(R.rev, 1, m); assert.equal(R.score, G.score, m); assert.equal(R.tick, G.tick, m); }
});
test('rev 2: the perfect-streak bonus is capped and orbs stay inside the arena', () => {
  const G = P.createGame({ mode: 'zen', seed: 3, events: true }); let worst = 0, outside = 0;
  for (let i = 0; i < 60 * 300; i++) { const o = G.orbs.find((q) => q.type !== 'bomb'); const before = G.score;
    P.step(G, o ? [{ k: 'd', x: o.x, y: o.y, id: 1 }, { k: 'u', x: o.x, y: o.y, id: 1 }] : []);
    for (const e of G.events) if (e.t === 'perfectStreak') worst = Math.max(worst, e.n); G.events.length = 0;
    for (const q of G.orbs) if (q.type !== 'link' && q.type !== 'hold' && (q.x - q.r < 0 || q.x + q.r > P.W || q.y + q.r > P.H)) outside++; }
  assert.ok(worst >= 50, 'needs a long streak to be meaningful (' + worst + ')');
  const G0 = P.createGame({ mode: 'zen', seed: 3, rev: 1, events: false }); for (let i = 0; i < 60 * 300; i++) { const o = G0.orbs.find((q) => q.type !== 'bomb'); P.step(G0, o ? [{ k: 'd', x: o.x, y: o.y, id: 1 }, { k: 'u', x: o.x, y: o.y, id: 1 }] : []); }
  assert.ok(G.score < G0.score, 'rev 2 caps the quadratic bonus (' + G.score + ' < ' + G0.score + ')');
  assert.equal(outside, 0, 'orbs outside the screen');
});
test('new recordings carry the current rev and replay exactly', () => {
  for (const m of MODES) { const G = run(m, 78, undefined, { delay: .4, err: .4, gap: .2 }); assert.equal(G.rev, P.ARCADE_REV, m);
    const R = P.runReplay(JSON.parse(JSON.stringify(P.makeReplay(G)))); assert.equal(R.score, G.score, m); assert.equal(R.tick, G.tick, m); }
  assert.throws(() => P.normalizeReplay({ version: 3, mode: 'classic', seed: 1, ticks: 1, inputs: [], rev: 9 }), /reglas/);
});
test('rev 1: Rush ends for a strong player', () => {
  for (const seed of [1, 2, 3]) { const G = run('rush', seed, 1, { delay: .3, err: 0, gap: .18 }, 60 * 60 * 20); assert.ok(G.over && G.overWhy === 'time' && G.t < 240, 'rush seed ' + seed + ' lasted ' + G.t.toFixed(0) + ' s'); }
});
test('rev 1: lives never go negative and nothing scores after game over', () => {
  for (const m of MODES) for (const seed of [1, 2]) { const G = P.createGame({ mode: m, seed, events: true });
    for (let i = 0; i < 60 * 120 && !G.over; i++) { P.step(G, G.orbs.length ? [{ k: 'd', x: G.orbs[0].x, y: G.orbs[0].y, id: 1 }, { k: 'u', x: G.orbs[0].x, y: G.orbs[0].y, id: 1 }] : []); G.events.length = 0; }
    if (G.cfg.lives) assert.ok(G.lives >= 0, m + ' lives ' + G.lives);
    const s = G.score; P.step(G, [{ k: 'd', x: 800, y: 500, id: 2 }, { k: 'u', x: 800, y: 500, id: 2 }]); assert.equal(G.score, s, m + ' scored after over'); }
});
