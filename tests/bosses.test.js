// Ninja, Eco y Tragona; jefes de la historia (Solaris, Prisma, Void, Leviatán); alteraciones del entorno; versión de las láminas.
// Todo determinista: mismas semillas y entradas, misma puntuación.
const test = require('node:test'), assert = require('node:assert/strict');
require('../js/core.js'); require('../js/evolution-legacy.js'); require('../js/evolution.js'); require('../js/sim.js');
const P = global.P;
const tap = (G, x, y) => P.step(G, [{ k: 'd', x, y, id: 1 }, { k: 'u', x, y, id: 1 }]);
const run = (G, n) => { for (let i = 0; i < n && !G.over; i++) P.step(G, null); };
const story = (level, seed = 5, cfgExtra) => P.createGame({ mode: 'story', seed, cfg: { level }, events: true });
function withOrb(type, extra) { // una partida de la lámina 20 con una bolita del tipo pedido colocada a mano
  const G = story(20, 3); run(G, 30); G.orbs.length = 0;
  const o = { id: 900, type, x: 800, y: 500, px: 800, py: 500, vx: 0, vy: 0, r: 55, age: 0, life: 9, color: P.validColors(G.rule)[0], hp: 1, vis: 1, phase: 0.3, colorT: G.t, spawnT: G.t, validT: 0, dead: false, color2: -1, mutAt: 0, ...extra };
  G.orbs.push(o); return { G, o };
}

test('ninja: smoke warning first, untouchable (and harmless) while hidden, at most 2 jumps, never in its last second', () => {
  const B = P.BEHAVIORS.ninja, { G, o } = withOrb('ninja', { tpAt: 0.6, jumps: 0, hideT: 0, life: 7 });
  const outs = [], ins = []; let hiddenTapChecked = false;
  while (!o.dead && o.age < o.life - 0.05 && !G.over) {
    G.events.length = 0; P.step(G, null);
    for (const e of G.events) { if (e.t === 'ninjaOut') outs.push(o.age); if (e.t === 'ninjaIn') ins.push(Math.hypot(e.x - 800, e.y - 500)); }
    if (o.hideT > 0 && !hiddenTapChecked) { hiddenTapChecked = true; const s0 = G.score, w0 = G.st.wrongs, l0 = G.lives; G.events.length = 0; tap(G, o.x, o.y);
      assert.equal(o.dead, false, 'no se puede reventar escondida'); assert.equal(G.st.wrongs, w0); assert.equal(G.score, s0); assert.equal(G.lives, l0); assert.ok(G.events.some((e) => e.t === 'whiff')); }
  }
  assert.ok(hiddenTapChecked); assert.equal(outs.length, B.maxJumps); assert.equal(o.jumps, B.maxJumps);
  for (const a of outs) assert.ok(o.life - a > 1.0 - 1e-9, 'no salta en su último segundo');
  assert.ok(ins.length === 2 && ins[0] > 150, 'reaparece lejos: ' + ins);
});

test('echo: comes back once, smaller and in the same place; the replica never echoes and never punishes', () => {
  const { G, o } = withOrb('echo'); tap(G, o.x, o.y); assert.equal(o.dead, true);
  run(G, Math.ceil(P.BEHAVIORS.echo.delay * 60) + 2);
  const rep = G.orbs.find((q) => q.type === 'echo' && !q.dead); assert.ok(rep, 'sale la réplica');
  assert.equal(rep.gen, 1); assert.ok(Math.abs(rep.r - 55 * P.BEHAVIORS.echo.scale) < 1e-9);
  const m0 = G.st.misses; tap(G, rep.x, rep.y); run(G, 120); assert.equal(G.orbs.filter((q) => q.type === 'echo').length, 0, 'la réplica no deja otra');
  const { G: G2, o: o2 } = withOrb('echo'); tap(G2, o2.x, o2.y); run(G2, 60 + 130); assert.equal(G2.st.misses, 0, 'dejar escapar la réplica no castiga'); assert.ok(m0 >= 0);
});

test('glutton: eats only smaller orbs, never more than its limit, grows within bounds, and releases what it ate', () => {
  const B = P.BEHAVIORS.glutton, { G, o } = withOrb('glutton', { r: 60, r0: 60, eaten: [], life: 30 });
  for (let i = 0; i < 7; i++) G.orbs.push({ id: 950 + i, type: 'normal', x: 800 + 40 + i * 4, y: 500, px: 0, py: 0, vx: 0, vy: 0, r: 30, age: 0, life: 9, color: i % 4, hp: 1, vis: 1, phase: 0, colorT: 0, spawnT: 0, validT: 0, dead: false, color2: -1 });
  G.orbs.push({ id: 990, type: 'normal', x: 860, y: 500, px: 0, py: 0, vx: 0, vy: 0, r: 70, age: 0, life: 9, color: 1, hp: 1, vis: 1, phase: 0, colorT: 0, spawnT: 0, validT: 0, dead: false, color2: -1 });
  const m0 = G.st.misses; run(G, 60);
  assert.equal(o.eaten.length, B.maxEat); assert.ok(o.r <= 60 * B.maxGrow + 1e-9); assert.equal(G.st.misses, m0, 'tragar no castiga');
  assert.ok(G.orbs.some((q) => q.id === 990 && !q.dead), 'no traga bolitas más grandes');
  tap(G, o.x, o.y); assert.equal(G.orbs.filter((q) => q.type === 'mini' && !q.dead && q.noPenalty).length, B.maxEat);
});

const BOSS_LEVELS = { 12: 'solaris', 18: 'prisma', 24: 'void', 30: 'leviathan' };
// Espera a que la tanda de guardianes termine de brotar del núcleo.
const ready = (G) => { for (let i = 0; i < 60 * 10 && G.boss.queue.length && !G.over; i++) P.step(G, null); };
// Rompe los guardianes verdaderos (en orden si hace falta) tocándolos donde están.
function breakGuards(G) {
  ready(G);
  for (let n = 0; n < 30; n++) {
    const gs = G.orbs.filter((q) => q.type === 'guard' && !q.dead && !q.fake); if (!gs.length) return;
    gs.sort((a, b) => (a.ord || 0) - (b.ord || 0)); tap(G, gs[0].x, gs[0].y);
  }
}

test('every chapter finale from 2 to 5 has its boss; normal levels and arcade modes do not', () => {
  for (const [lv, kind] of Object.entries(BOSS_LEVELS)) { const G = story(+lv); assert.equal(G.boss.kind, kind); assert.equal(G.boss.hp, 9); assert.ok(G.boss.queue.length > 0); ready(G); assert.ok(G.orbs.some((o) => o.type === 'guard')); }
  for (const lv of [1, 6, 11, 13, 29]) assert.equal(story(lv).boss, undefined);
  for (const m of ['classic', 'rush', 'survival', 'chaos', 'daily']) { const G = P.createGame({ mode: m, seed: 4 }); run(G, 600); assert.equal(G.boss, undefined); assert.ok(!G.orbs.some((o) => o.type === 'guard')); assert.equal(G.cfg.shifts, undefined); }
});

test('a shielded boss ignores taps without punishing; breaking the guards opens a window; 3 hits per phase, 9 to win', () => {
  for (const lv of Object.keys(BOSS_LEVELS)) {
    const G = story(+lv, 7); run(G, 10); const b = G.boss;
    const s0 = G.score, w0 = G.st.wrongs; G.events.length = 0; tap(G, b.x, b.y);
    assert.equal(b.hp, 9); assert.equal(G.score, s0); assert.equal(G.st.wrongs, w0); assert.ok(G.events.some((e) => e.t === 'bossBlock'), lv);
    for (let phase = 0; phase < 3; phase++) {
      breakGuards(G); P.step(G, null); assert.ok(b.vulnT > 0, 'ventana abierta en la fase ' + (phase + 1));
      for (let h = 0; h < 3; h++) tap(G, b.x, b.y);
      if (phase < 2) { assert.equal(b.phase, phase + 1); assert.equal(b.hp, 9 - 3 * (phase + 1)); assert.ok(b.vulnT <= 0); }
    }
    assert.equal(b.down, true); assert.equal(G.over, true); assert.equal(G.overWhy, 'victory');
  }
});

test('the window closes on its own and the boss shields again with new guards', () => {
  const G = story(12, 2); run(G, 5); breakGuards(G); P.step(G, null); const b = G.boss; assert.ok(b.vulnT > 0);
  run(G, Math.ceil(P.BOSSES.solaris.window[0] * 60) + 5); assert.equal(b.vulnT, 0); assert.equal(b.hp, 9); ready(G);
  assert.equal(G.orbs.filter((o) => o.type === 'guard' && !o.dead).length, P.BOSSES.solaris.guards[0]);
});

test('Prisma: fake copies are wrong to tap and vanish when the window opens', () => {
  const G = story(18, 4); ready(G); const fake = G.orbs.find((o) => o.type === 'guard' && o.fake); assert.ok(fake);
  assert.equal(P.judge(G, fake), 'wrong'); breakGuards(G); P.step(G, null);
  assert.equal(G.orbs.filter((o) => o.type === 'guard' && !o.dead).length, 0); assert.ok(G.boss.vulnT > 0);
});

test('Leviatán: a guard out of order neither pops nor punishes', () => {
  const G = story(30, 4); ready(G); const gs = G.orbs.filter((o) => o.type === 'guard').sort((a, b) => a.ord - b.ord);
  assert.deepEqual(gs.map((o) => o.ord), [...Array(P.BOSSES.leviathan.guards[0])].map((_, i) => i + 1)); const s0 = G.score, w0 = G.st.wrongs; G.events.length = 0;
  tap(G, gs[2].x, gs[2].y); assert.equal(gs[2].dead, false); assert.equal(G.score, s0); assert.equal(G.st.wrongs, w0); assert.ok(G.events.some((e) => e.t === 'bossOrder' && e.next === 1));
  tap(G, gs[0].x, gs[0].y); assert.equal(gs[0].dead, true);
});

test('guards sprout one by one (never all at once), and Leviatán numbers do not follow the release order', () => {
  for (const lv of Object.keys(BOSS_LEVELS)) {
    const G = story(+lv, 9), n = G.boss.queue.length; let maxNew = 0, prev = 0;
    for (let i = 0; i < 60 * 10 && G.boss.queue.length; i++) { P.step(G, null); const c = G.orbs.filter((o) => o.type === 'guard' && !o.dead).length; maxNew = Math.max(maxNew, c - prev); prev = c; }
    assert.equal(maxNew, 1, 'de uno en uno'); assert.ok(n >= 4);
  }
  let shuffled = 0;
  for (let seed = 1; seed <= 6; seed++) { const ords = story(30, seed).boss.queue.map((q) => q.ord); if (ords.some((v, i) => v !== i + 1)) shuffled++; }
  assert.ok(shuffled >= 4, 'el orden de salida no regala el orden de los números: ' + shuffled);
});

test('Void pulls within its range and swallows without counting misses; Solaris pushes with bounded speed', () => {
  const G = story(24, 6); const m0 = G.st.misses; let absorbed = 0;
  for (let i = 0; i < 60 * 20 && !G.over; i++) { G.events.length = 0; P.step(G, null); absorbed += G.events.filter((e) => e.t === 'bossAbsorb').length; for (const o of G.orbs) assert.ok(Number.isFinite(o.x) && Number.isFinite(o.vx)); }
  assert.ok(absorbed > 0, 'llega a tragar alguna'); assert.ok(G.st.misses - m0 <= 40, 'las tragadas no cuentan como fallos: ' + (G.st.misses - m0));
  const S = story(12, 6); let waves = 0;
  for (let i = 0; i < 60 * 12 && !S.over; i++) { S.events.length = 0; P.step(S, null); waves += S.events.filter((e) => e.t === 'bossWave').length; for (const o of S.orbs) if (o.type !== 'guard') assert.ok(Math.hypot(o.vx, o.vy) <= 440); }
  assert.ok(waves >= 3);
});

test('boss levels replay to the same score, and a good bot can beat the boss', () => {
  let beaten = 0;
  for (const lv of Object.keys(BOSS_LEVELS)) {
    const G = P.createGame({ mode: 'story', seed: 31, cfg: { level: +lv }, events: false }), bot = P.makeBot({ delay: 0.32, err: 0.25, gap: 0.12 }, 31);
    while (!G.over) P.step(G, bot(G));
    const r = P.runReplay(P.normalizeReplay(P.makeReplay(G))); assert.equal(r.score, G.score, 'lámina ' + lv); if (G.overWhy === 'victory') beaten++;
  }
  assert.ok(beaten >= 1, 'el bot experto vence al menos a un jefe: ' + beaten);
});

test('environment shifts: announced before, never overlapping, back to normal afterwards, only where declared', () => {
  const G = story(26, 8); let warnAt = null, active = 0, starts = 0, ends = 0; // sin vidas: dura entera aunque nadie toque
  for (let i = 0; i < 60 * 70 && !G.over; i++) {
    G.events.length = 0; P.step(G, null);
    for (const e of G.events) { if (e.t === 'shiftWarn') warnAt = G.t; if (e.t === 'shift') { assert.ok(warnAt != null && G.t - warnAt >= 1.1, 'aviso previo'); active++; starts++; assert.equal(active, 1, 'nunca dos a la vez'); } if (e.t === 'shiftEnd') { active--; ends++; warnAt = null; assert.equal(G.shiftSpeed, 1); assert.equal(G.sizeK, 1); assert.equal(G.wind, 0); } }
  }
  assert.ok(starts >= 2 && ends >= 1, starts + ' / ' + ends);
  const N = story(25, 8); run(N, 60 * 30); assert.equal(N.shiftN, undefined);
});

test('story replays carry the level-rules version; replays from older level rules are refused, not replayed wrongly', () => {
  const G = P.createGame({ mode: 'story', seed: 2, cfg: { level: 3 }, events: false }), bot = P.makeBot({ delay: 0.5, err: 0.3, gap: 0.2 }, 2);
  while (!G.over) P.step(G, bot(G));
  const rep = P.makeReplay(G); assert.equal(rep.srev, P.STORY_REV);
  assert.equal(P.runReplay(P.normalizeReplay(rep)).score, G.score);
  assert.throws(() => P.normalizeReplay({ ...rep, srev: undefined }), /versión de las láminas/);
  assert.throws(() => P.normalizeReplay({ ...rep, srev: P.STORY_REV - 1 }), /versión de las láminas/);
  const arc = P.createGame({ mode: 'classic', seed: 2 }); run(arc, 60); assert.equal(P.makeReplay(arc).srev, undefined);
});
