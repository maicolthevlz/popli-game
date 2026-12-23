const test = require('node:test'), assert = require('node:assert/strict');
require('../js/core.js'); require('../js/evolution-legacy.js'); require('../js/evolution.js'); require('../js/sim.js'); require('../js/challenge.js'); const P = global.P;
test('challenge codes round-trip and are short enough to type', () => {
  for (const c of [{ mode: 'classic', seed: 0, rules: 0, score: 0 }, { mode: 'evolution', seed: 4294967295, rules: 2, score: 9007199254740991 }, { mode: 'rush', seed: 123456, rules: P.ARCADE_REV, score: 98765 }]) {
    const code = P.challenge.encode(c); assert.ok(code.length <= 40, code); assert.deepEqual(P.challenge.decode(' ' + code.toLowerCase() + ' '), c); }
});
test('decoding rejects typos, unknown modes, newer rules and modes that cannot be challenged', () => {
  const code = P.challenge.encode({ mode: 'classic', seed: 42, rules: 1, score: 500 });
  const flip = code.slice(0, 8) + (code[8] === 'A' ? 'B' : 'A') + code.slice(9);
  assert.throws(() => P.challenge.decode(flip), /no válido/);
  assert.throws(() => P.challenge.decode('PPL1-1-16-9-DW-0000'), /no válido/);
  assert.throws(() => P.challenge.decode('hola'), /formato/);
  assert.throws(() => P.challenge.decode('x'.repeat(200)), /largo/);
  for (const mode of ['training', 'zen', 'voice']) assert.throws(() => P.challenge.encode({ mode, seed: 1, rules: 0, score: 1 }));
  assert.throws(() => P.challenge.encode({ mode: 'classic', seed: 1, rules: P.ARCADE_REV + 1, score: 1 }), /reglas/);
  assert.throws(() => P.challenge.encode({ mode: 'evolution', seed: 1, rules: 3, score: 1 }), /reglas/);
});
test('a decoded challenge recreates the same game: same seed and rules give the same result for the same inputs', () => {
  for (const [mode, rules] of [['classic', 0], ['classic', P.ARCADE_REV], ['memory', 1], ['evolution', 1], ['evolution', 2]]) {
    const play = (opts) => { const G = P.createGame({ mode, seed: 99, events: false, ...opts }); const bot = P.makeBot({ delay: .35, err: .3, gap: .2 }, 5); for (let i = 0; i < 60 * 40 && !G.over; i++) P.step(G, bot(G)); return G; };
    const a = play(P.challenge.gameOpts({ mode, rules })), c = P.challenge.decode(P.challenge.encode({ mode, seed: 99, rules: P.challenge.rulesOfGame(a), score: a.score }));
    const b = play(P.challenge.gameOpts(c)); assert.equal(b.score, a.score, mode + ' rules ' + rules); assert.equal(c.score, a.score);
  }
});
