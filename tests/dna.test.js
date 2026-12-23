// ADN de juego: solo datos reales, muestra explícita y "faltan datos" en vez de valores inventados.
const test = require('node:test'), assert = require('node:assert/strict');
require('../js/dna.js');
const P = global.P;
const game = (o) => Object.assign({ t: 0, mode: 'classic', score: 20000, rt: 520, acc: 0.82, combo: 14, hits: 60, wr: 8, ms: 4 }, o);

test('with no or few games it reports how many are missing and gives no style', () => {
  const none = P.skillProfile([]); assert.equal(none.enough, false); assert.equal(none.style, null); assert.equal(none.need, P.SKILL_REF.minGames);
  for (const k of ['speed', 'precision', 'combo', 'consistency']) assert.equal(none.metrics[k].value, null);
  const few = P.skillProfile([game(), game(), game()]); assert.equal(few.enough, false); assert.equal(few.need, P.SKILL_REF.minGames - 3); assert.equal(few.style, null);
  assert.equal(P.skillProfile(null).games, 0); assert.equal(P.skillProfile([null, 5, 'x']).games, 0);
});

test('reaction time ignores modes without a clear appearance instant, and training is ignored entirely', () => {
  const h = [...Array(6)].map(() => game({ mode: 'memory', rt: 90 })).concat([...Array(6)].map(() => game({ mode: 'training', rt: 80, score: 1 })), [game({ rt: 600 }), game({ rt: 620 })]);
  const d = P.skillProfile(h); assert.equal(d.metrics.speed.n, 2); assert.equal(d.metrics.speed.value, 610); assert.equal(d.games, 8);
});

test('precision only counts games with enough taps', () => {
  const d = P.skillProfile([game({ acc: 1, hits: 3, wr: 0 }), game({ acc: 0.8 }), game({ acc: 0.9 })]);
  assert.equal(d.metrics.precision.n, 2); assert.equal(d.metrics.precision.value, 0.85);
});

test('a clearly fast but imprecise player is a Velocista and is told to practise precision', () => {
  const h = [...Array(10)].map((_, i) => game({ rt: 380 + i, acc: 0.62, combo: 10, score: 20000 + i * 50 }));
  const d = P.skillProfile(h); assert.equal(d.enough, true); assert.equal(d.style, 'Velocista');
  assert.ok(d.strengths.includes('Velocidad de reacción')); assert.ok(d.improve.includes('Precisión'));
});

test('a player with no standout trait is balanced', () => {
  const h = [...Array(10)].map((_, i) => game({ rt: 590, acc: 0.78, combo: 15, score: 20000 + (i % 2) * 9000 }));
  assert.equal(P.skillProfile(h).style, 'Jugador equilibrado');
});

test('trend compares the last 5 games with the 5 before in the same mode only', () => {
  const h = [...Array(5)].map(() => game({ score: 10000 })).concat([...Array(5)].map(() => game({ score: 12000 })), [game({ mode: 'rush', score: 99999 })]);
  const d = P.skillProfile(h); assert.equal(d.trend.mode, 'classic'); assert.equal(d.trend.change, 0.2);
  assert.equal(P.skillProfile(h.slice(0, 9)).trend, null, 'con menos de 10 partidas en un modo no hay tendencia');
});
