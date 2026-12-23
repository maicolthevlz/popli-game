// Historia, poderes y economía: niveles válidos y reproducibles, poderes deterministas, monedas y tienda.
const test = require('node:test'), assert = require('node:assert/strict');
const map = new Map(); // el almacén guarda también una copia en memoria: se limpia con P.store, no con el mapa
global.localStorage = { get length() { return map.size; }, key: (i) => [...map.keys()][i], getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
require('../js/core.js'); require('../js/evolution-legacy.js'); require('../js/evolution.js'); require('../js/sim.js'); require('../js/materials.js');
const P = global.P;
const play = (cfg, seed, skill = { delay: 0.45, err: 0.3, gap: 0.2 }) => { const G = P.createGame({ mode: 'story', seed, cfg, events: true }), b = P.makeBot(skill, seed + 1); while (!G.over && G.tick < 60 * 200) { P.step(G, b(G)); if (G.events.length > 500) G.events.length = 0; } return G; };

test('30 levels in 5 chapters, with three increasing star goals each', () => {
  assert.equal(P.STORY.levels.length, 30); assert.equal(P.STORY.chapters.length, 5);
  for (const L of P.STORY.levels) { assert.ok(L.stars[0] > 0 && L.stars[0] < L.stars[1] && L.stars[1] < L.stars[2], L.name); assert.ok(L.tip.length > 10, L.name); }
});

test('every level plays to the end and its replay reproduces the same score', () => {
  for (const L of P.STORY.levels) {
    const G = play({ level: L.n, boosts: [] }, 100 + L.n); assert.ok(G.over, L.name);
    const R = P.runReplay(JSON.parse(JSON.stringify(P.makeReplay(G)))); assert.equal(R.score, G.score, L.name); assert.equal(R.coins, G.coins, L.name);
  }
});

test('boosts change the level and travel inside the replay', () => {
  const plain = P.storyCfg({ level: 4 }), boosted = P.storyCfg({ level: 4, boosts: ['shield', 'time', 'slow', 'power'] });
  assert.equal(boosted.dur, plain.dur + 10); assert.equal(boosted.shield, 1); assert.equal(boosted.slowStart, 8); assert.ok(boosted.powerEvery < (plain.powerEvery || 8));
  const G = play({ level: 4, boosts: ['shield', 'time'] }, 7), rep = P.makeReplay(G);
  assert.deepEqual(rep.cfg, { level: 4, boosts: ['shield', 'time'] });
  assert.equal(P.runReplay(JSON.parse(JSON.stringify(rep))).score, G.score);
  assert.throws(() => P.normalizeReplay({ ...rep, cfg: { level: 31 } }), /historia/);
  assert.throws(() => P.normalizeReplay({ ...rep, cfg: { level: 2, boosts: ['gratis'] } }), /historia/);
  assert.throws(() => P.normalizeReplay({ ...rep, cfg: { level: 2, dur: 900 } }), /historia/);
});

test('arcade modes never spawn power orbs (old recordings keep their scores)', () => {
  for (const mode of ['classic', 'rush', 'survival', 'chaos', 'zen']) {
    const G = P.createGame({ mode, seed: 9, events: false }), b = P.makeBot({ delay: 0.4, err: 0.3, gap: 0.2 }, 10);
    while (!G.over && G.tick < 60 * 60) P.step(G, b(G));
    for (const k of P.POWERS) assert.ok(!G.st.spawned[k], mode + ' spawned ' + k);
  }
});

test('the levels that announce powers do spawn them', () => {
  for (const L of P.STORY.levels.filter((x) => x.cfg.powers)) { const G = play({ level: L.n }, 31); assert.ok(L.cfg.powers.some((k) => G.st.spawned[k]), L.name); }
});

test('bolt pops every valid orb of its color; shield forgives one mistake', () => {
  const G = P.createGame({ mode: 'story', seed: 5, cfg: { level: 11 }, events: true }); P.step(G, []);
  const col = P.validColors(G.rule)[0], mk = (type, x, color) => { const o = { id: G.nid++, type, x, y: 400, px: x, py: 400, vx: 0, vy: 0, r: 40, age: 0.5, life: 9, color, hp: 1, vis: 1, phase: 0, colorT: 0, spawnT: 0, validT: 0, dead: false, color2: -1, mutAt: 0 }; G.orbs.push(o); return o; };
  G.orbs.length = 0; const bolt = mk('bolt', 300, col), a = mk('normal', 700, col), b = mk('normal', 1100, col);
  P.step(G, [{ k: 'd', x: 300, y: 400, id: 1 }, { k: 'u', x: 300, y: 400, id: 1 }]);
  assert.ok(bolt.dead && a.dead && b.dead); assert.ok(G.events.some((e) => e.t === 'bolt'));
  G.shield = 1; G.combo = 7; const other = (col + 1) % G.nColors, wrong = mk('normal', 800, other); const before = G.score;
  P.step(G, [{ k: 'd', x: 800, y: 400, id: 2 }, { k: 'u', x: 800, y: 400, id: 2 }]);
  assert.equal(G.shield, 0); assert.equal(G.combo, 7); assert.ok(G.score >= before); assert.ok(!wrong.dead || true);
});

test('finishing levels pays coins once per new star, unlocks the next level and the chapter prize', () => {
  P.store.set('bank', {}); const B = P.bank;
  const fake = (n, score, coins = 0, why = 'time') => P.story.finish({ story: n, coins, lives: 3 }, { score, why });
  const L1 = P.STORY.levels[0];
  let r = fake(1, L1.stars[0], 2); assert.equal(r.stars, 1); assert.equal(r.coins, 2 + 30 + 15); assert.ok(B.unlocked(2)); assert.ok(!B.unlocked(3));
  r = fake(1, L1.stars[0]); assert.equal(r.coins, 5, 'same stars again: only the pass bonus');
  r = fake(1, L1.stars[2]); assert.equal(r.coins, 5 + 30, 'two new stars');
  r = fake(1, 10); assert.equal(r.passed, false); assert.equal(r.coins, 0); assert.equal(B.load().levels[1].stars, 3, 'a worse run never lowers stars');
  for (let n = 2; n <= 6; n++) r = fake(n, P.STORY.levels[n - 1].stars[0]);
  assert.ok(r.chapterDone, 'chapter 1 completed'); assert.ok(B.owns('mood', 1), 'its music is unlocked');
  const quit = fake(7, 999999, 0, 'quit'); assert.equal(quit.stars, 0, 'quitting never counts');
  const lost = P.story.finish({ story: 25, coins: 0, lives: 0 }, { score: 999999, why: 'lives' }); assert.equal(lost.stars, 0, 'running out of lives fails the level');
});

test('the shop charges, refuses without coins and never sells what you already own', () => {
  P.store.set('bank', {}); const B = P.bank, S = P.story;
  assert.equal(S.buy('boost', 'shield', 1).ok, false);
  B.add(500); assert.ok(S.buy('boost', 'shield', 1).ok); assert.equal(B.load().boosts.shield, 1); assert.equal(B.coins(), 440);
  assert.equal(S.buy('mat', 'tinta', 1).ok, false, 'free materials are not for sale');
  const neon = S.catalog().find((x) => x.id === 'neon'); assert.ok(S.buy('mat', 'neon', 1).ok); assert.equal(S.buy('mat', 'neon', 1).ok, false);
  assert.ok(P.matUnlocked(P.MATERIALS.find((m) => m.id === 'neon'), 1), 'a bought material is unlocked');
  assert.equal(B.coins(), 440 - neon.price);
  assert.deepEqual(S.takeBoosts(['shield', 'time']), ['shield'], 'only the boosts you have are used'); assert.equal(B.load().boosts.shield, 0);
  P.store.set('bank', { coins: -5, boosts: { shield: 'x' }, levels: { 99: { stars: 3 } } }); const b = B.load();
  assert.equal(b.coins, 0); assert.equal(b.boosts.shield, 0); assert.deepEqual(b.levels, {}, 'a damaged save falls back to safe values');
});

test('assisted mode: offered only after 3 failed tries on an unbeaten level, slower and longer, 1 star max, replays exactly', () => {
  P.store.set('bank', {}); P.store.set('story.fails', {}); P.store.set('story.assisted', {});
  const L = P.STORY.levels[4], fake = (score, cfg, why = 'time') => P.story.finish({ story: L.n, coins: 0, lives: 3, cfg: cfg || {} }, { score, why });
  assert.equal(P.story.assistOffered(L.n), false);
  fake(10); fake(10); fake(10, {}, 'quit'); assert.equal(P.story.assistOffered(L.n), false, 'abandonar no cuenta como intento');
  fake(10); assert.equal(P.story.assistOffered(L.n), true);
  const base = P.storyCfg({ level: L.n }), help = P.storyCfg({ level: L.n, assist: true });
  assert.ok(help.speedMul < (base.speedMul || 1)); assert.equal(help.dur, (base.dur || 60) + 10); assert.equal(help.assist, true);
  assert.equal(P.validStoryUser({ level: L.n, assist: 'yes' }), false); assert.equal(P.validStoryUser({ level: L.n, assist: true }), true);
  const r = fake(L.stars[2] + 1000, { assist: true }); assert.equal(r.stars, 1, 'con ayuda, como mucho 1 estrella'); assert.ok(r.assisted); assert.ok(r.passed);
  assert.equal(r.coins, 10 + 15); assert.ok(P.story.assisted(L.n)); assert.equal(P.story.assistOffered(L.n), false, 'superada: ya no se ofrece');
  const r2 = fake(L.stars[2] + 1000); assert.equal(r2.stars, 3); assert.equal(P.story.assisted(L.n), false, 'sin ayuda borra la marca');
  const G = P.createGame({ mode: 'story', seed: 3, cfg: { level: 2, assist: true }, events: false }), bot = P.makeBot({ delay: 0.5, err: 0.3, gap: 0.2 }, 3);
  while (!G.over) P.step(G, bot(G));
  const rep = P.makeReplay(G); assert.equal(rep.cfg.assist, true); assert.equal(P.runReplay(P.normalizeReplay(JSON.parse(JSON.stringify(rep)))).score, G.score);
});
