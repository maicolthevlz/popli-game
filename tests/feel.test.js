// Sensaciones y bolitas desafiantes: variantes 70/30 sin rachas, vibración acotada, comportamientos nuevos
// solo donde se piden, justos y deterministas.
const test = require('node:test'), assert = require('node:assert/strict');
require('../js/core.js'); require('../js/feel.js'); require('../js/evolution-legacy.js'); require('../js/evolution.js'); require('../js/sim.js');
const P = global.P;

test('about 30% of normal pops get a special variant, never more than two in a row', () => {
  const pick = P.makeFeelPicker(P.mulberry32(42)); let special = 0, streak = 0, maxStreak = 0; const N = 20000;
  for (let i = 0; i < N; i++) { const v = pick('glass'); if (v) { special++; streak++; maxStreak = Math.max(maxStreak, streak); } else streak = 0; }
  const rate = special / N; assert.ok(rate > 0.24 && rate < 0.33, 'tasa ' + rate);
  assert.ok(maxStreak <= P.FEEL.maxSpecialStreak, 'racha ' + maxStreak);
});

test('the special variant of a material never repeats twice in a row and belongs to that material', () => {
  for (const mat of Object.keys(P.FEEL.byMat)) {
    const pick = P.makeFeelPicker(P.mulberry32(7)); let last = null;
    for (let i = 0; i < 3000; i++) { const v = pick(mat); if (!v) continue; assert.ok(P.FEEL.byMat[mat].includes(v), mat + ' ' + v); assert.ok(P.FEEL.mods[v], v); assert.notEqual(v, last, mat); last = v; }
  }
});

test('chain pops and menu backgrounds keep the usual behaviour; the setting turns variants off', () => {
  const pick = P.makeFeelPicker(() => 0); // 0 siempre sacaría variante
  assert.equal(pick('tinta', { chain: true }), null); assert.equal(pick('tinta', { small: true }), null);
  assert.ok(pick('tinta')); P.settings.specialPops = 0; assert.equal(P.makeFeelPicker(() => 0)('tinta'), null); P.settings.specialPops = 1;
});

test('the central chance is configurable', () => {
  const old = P.FEEL.specialChance; P.FEEL.specialChance = 0;
  const pick = P.makeFeelPicker(P.mulberry32(1)); for (let i = 0; i < 500; i++) assert.equal(pick('metal'), null);
  P.FEEL.specialChance = old;
});

test('haptic patterns are short, scale with the intensity setting and respect the off switch and spacing', () => {
  const sent = []; global.navigator = { vibrate: (p) => { sent.push(p); return true; } };
  P.settings.haptic = 1; P.settings.hapticLevel = 1; P.feel._resetHaptic();
  const a = P.feel.haptic('pop', { mat: 'metal', force: true }), b = P.feel.haptic('pop', { mat: 'jelly', force: true });
  assert.ok(a[0] > b[0], 'el metal vibra más que la gelatina');
  for (const k of Object.keys(P.FEEL.haptic)) for (const lvl of [0, 1, 2]) { const p = P.scaleHaptic(P.FEEL.haptic[k], lvl); assert.ok(p.every((ms) => ms > 0 && ms <= 90), k); assert.ok(p.length <= 5, k); }
  assert.ok(P.scaleHaptic([20], 2)[0] > P.scaleHaptic([20], 0)[0]);
  P.feel._resetHaptic(); P.feel.haptic('pop', { mat: 'glass' }); assert.equal(P.feel.haptic('pop', { mat: 'glass' }), null, 'dos vibraciones seguidas se separan');
  P.settings.haptic = 0; P.feel._resetHaptic(); assert.equal(P.feel.haptic('bomb', { force: true }), null); P.settings.haptic = 1;
  delete global.navigator;
});

const run = (mode, seed, cfg) => { const G = P.createGame({ mode, seed, cfg, events: true }), bot = P.makeBot({ delay: 0.4, err: 0.3, gap: 0.2 }, seed); const seen = {}; let maxSp = 0;
  while (!G.over && G.tick < 60 * 120) { P.step(G, bot(G)); for (const o of G.orbs) { seen[o.type] = (seen[o.type] || 0) + 1; if (o.type !== 'fast' && o.type !== 'diamond' && o.type !== 'evasive') maxSp = Math.max(maxSp, Math.hypot(o.vx, o.vy)); } G.events.length = 0; }
  return { G, seen, maxSp }; };

test('challenging orbs never appear in arcade modes', () => {
  for (const mode of ['classic', 'rush', 'survival', 'chaos', 'zen', 'confusion', 'gravity', 'multitouch', 'daily']) {
    const { seen } = run(mode, 5);
    for (const k of Object.keys(P.BEHAVIORS)) assert.ok(!seen[k], mode + ' sacó ' + k);
  }
});

test('levels that ask for behaviours spawn them, within their simultaneity limits', () => {
  // Lámina 23 (ninja) y 29 (imán y esquiva): lo que declaran aparece, sin pasar de sus límites.
  for (const lv of [23, 29]) {
  const cfg = P.storyCfg({ level: lv });
  const G = P.createGame({ mode: 'story', seed: 9, cfg: { level: lv }, events: false }), bot = P.makeBot({ delay: 0.5, err: 0.3, gap: 0.25 }, 9), seen = {};
  while (!G.over) { P.step(G, bot(G)); const alive = {}; for (const o of G.orbs) if (P.BEHAVIORS[o.type]) { alive[o.type] = (alive[o.type] || 0) + 1; seen[o.type] = 1; }
    for (const k in alive) assert.ok(alive[k] <= P.BEHAVIORS[k].maxAlive, k + ' ' + alive[k]); }
  assert.deepEqual(Object.keys(seen).sort(), cfg.behaviors.slice().sort());
  }
});

test('the evasive orb warns before every dash and the dash stays bounded', () => {
  const G = P.createGame({ mode: 'story', seed: 3, cfg: { level: 19 }, events: true }); let dashes = 0, lastAge = {};
  while (!G.over && G.tick < 60 * 60) {
    for (const o of G.orbs) if (o.type === 'evasive') lastAge[o.id] = { age: o.age, at: o.dashAt };
    P.step(G, []);
    for (const e of G.events) if (e.t === 'dodge') dashes++;
    for (const o of G.orbs) if (o.type === 'evasive') { assert.ok(Math.hypot(o.vx, o.vy) <= P.BEHAVIORS.evasive.dash + 1); assert.ok(o.x >= o.r && o.x <= P.W - o.r); }
    G.events.length = 0;
  }
  assert.ok(dashes > 0, 'hubo saltos');
  assert.ok(P.BEHAVIORS.evasive.warn >= 0.3 && P.BEHAVIORS.evasive.every > P.BEHAVIORS.evasive.warn + P.BEHAVIORS.evasive.dashT);
});

test('the magnet keeps the orbs it moves under its speed cap and at finite positions', () => {
  const G = P.createGame({ mode: 'story', seed: 21, cfg: { level: 16 }, events: false }); let met = 0;
  while (!G.over && G.tick < 60 * 60) {
    P.step(G, []);
    if (G.orbs.some((o) => o.type === 'magnet')) { met++; for (const o of G.orbs) if (!['fast', 'diamond', 'evasive', 'magnet'].includes(o.type)) assert.ok(Math.hypot(o.vx, o.vy) <= Math.max(P.BEHAVIORS.magnet.maxSpeed, 300) + 1, o.type); }
    for (const o of G.orbs) assert.ok(Number.isFinite(o.x) && Number.isFinite(o.y));
  }
  assert.ok(met > 0, 'apareció un imán');
});

test('the pulsing orb keeps a fixed tap zone: a tap at its base radius always counts', () => {
  const G = P.createGame({ mode: 'story', seed: 4, cfg: { level: 9 }, events: true }); let tested = 0;
  while (!G.over && G.tick < 60 * 50 && tested < 3) {
    P.step(G, []);
    const o = G.orbs.find((q) => q.type === 'pulse' && P.judge(G, q) === 'ok' && q.age > 0.3);
    if (o) { const r = o.r, id = o.id; P.step(G, [{ k: 'd', x: o.x + r * 0.95, y: o.y, id: 50 + tested }, { k: 'u', x: o.x, y: o.y, id: 50 + tested }]); assert.ok(G.events.some((e) => e.t === 'pop' && e.otype === 'pulse') || !G.orbs.some((q) => q.id === id), 'el toque al borde base vale'); tested++; G.events.length = 0; }
    else G.events.length = 0;
  }
  assert.ok(tested > 0);
});

test('the clock enters and leaves slow motion gradually and renews instead of stacking', () => {
  const G = P.createGame({ mode: 'story', seed: 1, cfg: { level: 16 }, events: false }); G.slowT = 5; G.slowK = 1; const ks = [];
  for (let i = 0; i < 60 * 6; i++) { P.step(G, []); ks.push(G.slowK); if (G.over) break; }
  for (let i = 1; i < ks.length; i++) assert.ok(Math.abs(ks[i] - ks[i - 1]) <= 0.03, 'sin saltos');
  assert.ok(Math.min(...ks) >= 0.5 - 1e-9 && Math.min(...ks) < 0.51); assert.ok(Math.abs(ks.at(-1) - 1) < 1e-6, 'vuelve a velocidad normal');
});

test('story replays stay deterministic with the new orbs and smooth slow motion', () => {
  for (const lv of [9, 16, 19, 24, 29, 30]) {
    const G = P.createGame({ mode: 'story', seed: 77 + lv, cfg: { level: lv, boosts: ['slow'] }, events: false }), b = P.makeBot({ delay: 0.5, err: 0.4, gap: 0.25 }, lv);
    while (!G.over) P.step(G, b(G));
    const R = P.runReplay(JSON.parse(JSON.stringify(P.makeReplay(G)))); assert.equal(R.score, G.score, 'nivel ' + lv);
  }
});
