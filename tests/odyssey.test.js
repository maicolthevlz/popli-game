// Odyssey: rondas deterministas, mejoras con límites, expedición que paga una sola vez y repeticiones exactas.
const test = require('node:test'), assert = require('node:assert/strict');
require('../js/core.js'); require('../js/evolution-legacy.js'); require('../js/evolution.js'); require('../js/sim.js');
const P = global.P, O = P.odyssey;
const tap = (G, x, y) => P.step(G, [{ k: 'd', x, y, id: 1 }, { k: 'u', x, y, id: 1 }]);
const u = (round, perks = {}, seed = 9) => ({ v: O.REV, seed, round, perks });
const game = (cfg, seed = 4) => P.createGame({ mode: 'odyssey', seed, cfg, events: true });
const orb = (G, x, color, extra) => { const o = { id: G.nid++, type: 'normal', x, y: 450, px: x, py: 450, vx: 0, vy: 0, r: 45, age: 0.5, life: 9, color, hp: 1, vis: 1, phase: 0, colorT: G.t, spawnT: G.t, validT: 0, dead: false, color2: -1, mutAt: 0, ...extra }; G.orbs.push(o); return o; };

test('round configs are validated: unknown perks, levels over the max or more perks than rounds won are refused', () => {
  assert.ok(O.validUser(u(0))); assert.ok(O.validUser(u(3, { storm: 2, gild: 1 })));
  for (const bad of [u(0, { storm: 1 }), u(2, { storm: 3 }), u(2, { laser: 1 }), u(7), { ...u(1), v: 99 }, { ...u(1), extra: 1 }, u(1, { storm: 0 }), null, [], u(-1)]) assert.equal(O.validUser(bad), false, JSON.stringify(bad));
});

test('rounds are deterministic and grow: more types, then challenging orbs, then shifts; the 7th is a boss', () => {
  assert.deepEqual(O.cfg(u(2)), O.cfg(u(2)));
  assert.equal(O.cfg(u(0)).behaviors, undefined);
  let prev = 0;
  for (let r = 0; r < 6; r++) { const c = O.cfg(u(r)); assert.ok(c.types.length >= prev); prev = c.types.length; assert.equal(c.target, O.TARGET[r]); assert.ok(c.powers.length === 3); if (r >= 1) assert.ok(c.behaviors.length >= 1); }
  const boss = O.cfg(u(6)); assert.ok(P.BOSSES[boss.boss]); assert.equal(boss.target, undefined);
  for (let s = 1; s < 20; s++) assert.equal(O.cfg(u(1, {}, s)).shifts, undefined, 'sin alteraciones al principio');
  assert.ok([...Array(20)].some((_, s) => O.cfg(u(4, {}, s)).shifts), 'las alteraciones llegan más tarde');
});

test('arcade modes never see Odyssey perks; Odyssey without config plays the default first round', () => {
  for (const m of ['classic', 'rush', 'survival', 'zen', 'daily']) assert.equal(P.createGame({ mode: m, seed: 1 }).cfg.perks, undefined);
  const G = P.createGame({ mode: 'odyssey', seed: 1 }); assert.equal(G.cfg.target, O.TARGET[0]); assert.equal(G.boss, undefined);
});

test('the expedition: offers 3 different perks not at their max, a lost round ends it, coins are paid once and capped', () => {
  const run = O.newRun(77), fake = (score, why = 'time', boss) => ({ score, overWhy: why, cfg: boss ? { boss: 'void' } : { target: O.TARGET[run.round] } });
  assert.equal(O.record(run, fake(O.TARGET[0] + 1)), 'pick'); assert.equal(run.offer.length, 3); assert.equal(new Set(run.offer).size, 3);
  assert.equal(O.pick(run, 'nope'), false); const id = run.offer[0]; assert.ok(O.pick(run, id)); assert.equal(run.perks[id], 1); assert.equal(O.pick(run, id), false, 'una mejora por ronda');
  run.perks = { storm: 2, cryo: 2, burst: 2, aegis: 2, sand: 2, gild: 2 }; run.round = 5; run.offer = O.offer(run); assert.deepEqual(run.offer, ['luck']);
  run.perks = { storm: 1 }; run.round = 1;
  assert.equal(O.record(run, fake(10, 'quit')), 'lost'); assert.equal(run.over, true); assert.equal(O.record(run, fake(1e6)), 'lost', 'terminada no cambia');
  let banked = 0; const keep = P.bank; P.bank = { add: (n) => { banked += n; } };
  try { const a = O.payout(run), b = O.payout(run); assert.equal(a, O.coins(run)); assert.equal(b, 0); assert.equal(banked, a); } finally { P.bank = keep; }
  const win = O.newRun(5); win.round = 6; win.log = [1, 2, 3, 4, 5, 6].map((r) => ({ passed: true })); assert.equal(O.record(win, fake(0, 'victory', true)), 'won'); assert.ok(O.coins(win) <= O.COIN_CAP);
});

test('Tormenta: every 5th direct hit (4th at level 2) zaps the nearest valid orb; what it pops never triggers another perk', () => {
  for (const [lvl, every] of [[1, 5], [2, 4]]) {
    const G = game(u(2, { storm: lvl })); P.step(G, null); G.orbs.length = 0; const col = P.validColors(G.rule)[0]; let zaps = 0;
    for (let i = 1; i <= every * 2; i++) { const a = orb(G, 200 + i * 60, col), far = orb(G, 200 + i * 60, col, { y: 700, py: 700 }); G.events.length = 0; tap(G, a.x, a.y); zaps += G.events.filter((e) => e.t === 'perkStorm').length; G.orbs = G.orbs.filter((o) => !o.dead); }
    assert.equal(zaps, 2, 'nivel ' + lvl);
  }
});

test('Combustión pops at most its level of nearby valid orbs on a perfect hit; Criogenia slows at combo 10; Tinta dorada adds 10 % per level', () => {
  const G = game(u(3, { burst: 2, cryo: 1 })); P.step(G, null); G.orbs.length = 0; const col = P.validColors(G.rule)[0];
  const a = orb(G, 800, col); const n = [orb(G, 900, col), orb(G, 700, col), orb(G, 800, col, { y: 560, py: 560 })]; G.events.length = 0; tap(G, a.x, a.y);
  assert.equal(n.filter((o) => o.dead).length, 2); assert.ok(G.events.some((e) => e.t === 'perkBurst' && e.n === 2));
  G.orbs.length = 0; G.combo = 9; const c = orb(G, 300, col); tap(G, c.x + 30, c.y); assert.equal(G.combo, 10); assert.ok(G.slowT > 2.9, 'lento ' + G.slowT);
  const pts = (perks) => { const H = game(u(2, perks)); P.step(H, null); H.orbs.length = 0; const k = P.validColors(H.rule)[0], o = orb(H, 800, k); H.events.length = 0; tap(H, o.x, o.y); return H.events.find((e) => e.t === 'pop').pts; };
  const base = pts({}), gold = pts({ gild: 2 }); assert.ok(Math.abs(gold / base - 1.2) < 0.02, base + ' → ' + gold);
});

test('Égida and Arena extra change the round start; Buena estrella brings powers sooner', () => {
  assert.equal(game(u(2, { aegis: 2 })).shield, 2); assert.equal(game(u(1, { sand: 1 })).cfg.dur, 40);
  assert.ok(O.cfg(u(2, { luck: 2 })).powerEvery < O.cfg(u(2)).powerEvery);
});

test('Odyssey rounds replay to the same score with their perks; replays from other Odyssey rules are refused', () => {
  const cfg = u(5, { storm: 2, burst: 1, cryo: 1, gild: 1 }), G = game(cfg, 12), bot = P.makeBot({ delay: 0.4, err: 0.3, gap: 0.15 }, 12);
  G.cfgUser = cfg; while (!G.over) P.step(G, bot(G));
  const rep = P.makeReplay(G); assert.equal(P.runReplay(P.normalizeReplay(JSON.parse(JSON.stringify(rep)))).score, G.score);
  assert.throws(() => P.normalizeReplay({ ...rep, cfg: { ...cfg, v: 0 } }), /Odyssey/); assert.throws(() => P.normalizeReplay({ ...rep, cfg: { ...cfg, perks: { storm: 9 } } }), /Odyssey/);
  assert.throws(() => P.normalizeReplay(rep, { ranked: true }), /clasificable/);
});

test('bot calibration: a beginner clears little, an expert finishes; nobody is paid more than the cap', () => {
  // Las mismas expediciones que tools/odyssey-calibrate.js, sin depender de tools/ (esta prueba también corre sobre el JS minificado).
  const expedition = (seed, skill) => { const run = O.newRun(seed); for (;;) { const G = P.createGame({ mode: 'odyssey', seed: (run.seed + run.round * 7919) >>> 0, cfg: O.userCfg(run) }), b = P.makeBot(skill, seed + run.round);
    while (!G.over) P.step(G, b(G)); const st = O.record(run, G); if (st === 'pick') O.pick(run, run.offer[0]); if (st === 'won' || st === 'lost') return run; } };
  const beg = expedition(11, { delay: 1.15, err: 0.7, gap: 0.6 }), exp = expedition(11, { delay: 0.32, err: 0.25, gap: 0.14 });
  assert.ok(!beg.won && O.cleared(beg) < O.cleared(exp), 'principiante ' + O.cleared(beg) + ' · experto ' + O.cleared(exp)); assert.ok(O.cleared(exp) >= 5, 'experto ' + O.cleared(exp));
  assert.ok(O.coins(exp) <= O.COIN_CAP);
});
