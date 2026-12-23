// Duelo local: dos turnos con la misma partida, ganador justo, abandono = 0 y revancha que alterna quién empieza.
const test = require('node:test'), assert = require('node:assert/strict');
require('../js/core.js'); require('../js/evolution-legacy.js'); require('../js/evolution.js'); require('../js/sim.js'); require('../js/duel.js');
const P = global.P, D = P.duel;
const fakeG = (score, hits, wrongs, combo = 3) => ({ score, maxCombo: combo, st: { hits, wrongs } });

test('both players get the same starting game: same mode, seed and rules', () => {
  const d = D.create('rush', ['Ana', 'Luis'], 555);
  const start = () => { const G = P.createGame({ mode: d.mode, seed: d.seed, rev: d.rev }); for (let i = 0; i < 90; i++) P.step(G, null); return G.orbs.map((o) => [o.type, o.color, Math.round(o.x), Math.round(o.y)]); };
  assert.deepEqual(start(), start()); assert.equal(d.rev, P.ARCADE_REV);
  assert.throws(() => D.create('story', [], 1)); assert.throws(() => D.create('zen', [], 1));
});

test('turns go in order, the higher score wins, ties break on accuracy, full ties are a draw', () => {
  const d = D.create('classic', ['Ana', 'Luis'], 1); assert.equal(D.current(d), 0);
  assert.ok(D.begin(d)); D.record(d, fakeG(5000, 40, 10)); assert.equal(D.current(d), 1); assert.equal(D.winner(d), -2);
  D.begin(d); D.record(d, fakeG(7000, 50, 5)); assert.ok(D.done(d)); assert.equal(D.winner(d), 1); assert.deepEqual(d.wins, [0, 1]);
  assert.equal(D.begin(d), false, 'terminado no empieza otro turno'); D.record(d, fakeG(1e9, 1, 0)); assert.equal(d.results[0].score, 5000, 'terminado no cambia');
  const t = D.create('classic', [], 1); D.record(t, fakeG(4000, 30, 10)); D.record(t, fakeG(4000, 30, 2)); assert.equal(D.winner(t), 1, 'empate a puntos: gana la precisión');
  const e = D.create('classic', [], 1); D.record(e, fakeG(4000, 30, 10)); D.record(e, fakeG(4000, 30, 10)); assert.equal(D.winner(e), -1); assert.deepEqual(e.wins, [0, 0]);
});

test('an abandoned turn scores 0; names are cleaned; the rematch swaps who starts and keeps the series', () => {
  const d = D.create('chaos', ['  <i>Ana</i> ', ''], 9); assert.equal(d.names[0], 'iAna/i'); assert.equal(d.names[1], 'Jugador 2');
  D.begin(d); D.record(d, null); assert.equal(d.results[0].score, 0); assert.ok(d.results[0].abandoned);
  D.record(d, fakeG(100, 2, 0)); assert.equal(D.winner(d), 1);
  const r = D.rematch(d, 77); assert.deepEqual(r.order, [1, 0]); assert.equal(D.current(r), 1); assert.equal(r.round, 2); assert.deepEqual(r.wins, [0, 1]); assert.equal(r.seed, 77); assert.equal(r.turn, 0);
  assert.deepEqual(d.order, [0, 1], 'la revancha no modifica el duelo anterior');
  const second = D.create('rush', [], 3, 1); assert.equal(D.current(second), 1, 'puede empezar el segundo jugador');
});
