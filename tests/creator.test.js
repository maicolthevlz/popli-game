// Taller: validación de retos personalizados, códigos compartibles, lista guardada y repeticiones exactas.
const test = require('node:test'), assert = require('node:assert/strict');
require('../js/core.js'); require('../js/evolution-legacy.js'); require('../js/evolution.js'); require('../js/sim.js'); require('../js/creator.js');
const P = global.P, C = P.creator;
const mem = () => { const m = {}; return { get: (k, d) => (k in m ? JSON.parse(m[k]) : d), set: (k, v) => { m[k] = JSON.stringify(v); } }; };
const cfg = (extra) => ({ ...C.DEFAULT(), ...extra });

test('validation: out-of-range values, unknown names, too many challenging orbs and unfair combinations are refused', () => {
  assert.ok(C.validate(cfg()).ok);
  for (const bad of [cfg({ colors: 9 }), cfg({ dur: 10 }), cfg({ types: [] }), cfg({ types: ['laser'] }), cfg({ powers: ['nuke'] }), cfg({ behaviors: ['evasive', 'magnet', 'pulse', 'ninja'] }), cfg({ types: ['bomb'] }),
    cfg({ sizeMul: 0.6, speedMul: 2, behaviors: ['ninja'] }), cfg({ gravity: 'yes' }), null, []]) assert.equal(C.validate(bad).ok, false, JSON.stringify(bad));
  assert.ok(C.validate(cfg({ sizeMul: 1, speedMul: 2, behaviors: ['ninja'] })).ok, 'rápidas pero de tamaño normal sí');
  assert.ok(C.validate(cfg({ gravity: true, behaviors: ['magnet'] })).warnings.length > 0);
});

test('codes round-trip exactly (options and seed), and tampered, foreign or newer codes are refused', () => {
  const c = cfg({ fixedD: 0.55, colors: 4, sizeMul: 1.2, speedMul: 1.4, spawnMul: 0.8, dur: 90, lives: 3, types: ['normal', 'ghost', 'bomb'], powers: ['bolt', 'shield'], behaviors: ['ninja', 'echo'], gravity: true });
  const code = C.encode(c, 123456789), d = C.decode(code.toLowerCase());
  assert.deepEqual(d.cfg, C.normalize(c)); assert.equal(d.seed, 123456789); assert.equal(d.rev, P.ARCADE_REV);
  const parts = code.split('-'); parts[3] = parts[3] === '0' ? '1' : '0';
  assert.throws(() => C.decode(parts.join('-')), /copiado entero/);
  assert.throws(() => C.decode('PPL1-1-2-3-4-ABCD'), /taller/); assert.throws(() => C.decode('x'.repeat(200)), /largo/); assert.throws(() => C.decode(42), /vacío/);
  assert.throws(() => C.encode(cfg({ types: ['bomb'] }), 1), /bombas/);
  // Un código "más nuevo" (rev mayor) bien firmado también se rechaza.
  const p2 = code.split('-').slice(0, 14); p2[1] = (P.ARCADE_REV + 1).toString(36).toUpperCase(); const body = p2.join('-');
  const sum = (P.hashStr(body) % 1679616).toString(36).toUpperCase().padStart(4, '0'); assert.throws(() => C.decode(body + '-' + sum), /más nueva/);
});

test('saved list: save, edit in place, duplicate, remove; names are cleaned and the list is capped', () => {
  const st = mem(); const a = C.save(st, { name: '  <b>Mi reto</b>  ', cfg: cfg({ dur: 30 }) });
  assert.equal(a.name, 'bMi reto/b'); assert.equal(C.list(st).length, 1);
  const a2 = C.save(st, { id: a.id, name: 'Rápido', cfg: cfg({ dur: 60 }), seed: a.seed }); assert.equal(C.list(st).length, 1); assert.equal(C.list(st)[0].cfg.dur, 60); assert.equal(a2.seed, a.seed);
  const dup = C.duplicate(st, a.id); assert.equal(C.list(st).length, 2); assert.equal(dup.seed, a.seed); assert.match(dup.name, /copia/);
  assert.ok(C.remove(st, a.id)); assert.equal(C.list(st).length, 1);
  assert.throws(() => C.save(st, { name: 'x', cfg: cfg({ types: [] }) }));
  for (let i = C.list(st).length; i < C.MAX_SAVED; i++) C.save(st, { name: 'r' + i, cfg: cfg() });
  assert.throws(() => C.save(st, { name: 'uno más', cfg: cfg() }), /borra/);
  st.set('creations', [{ id: 'x', name: 'roto', cfg: { types: ['laser'] }, seed: 1 }, 'basura']); assert.equal(C.list(st).length, 0, 'lo corrupto no se lista');
});

test('a workshop challenge plays with its options, gives no coins, and its replay reproduces the same score', () => {
  const g = C.gameCfg(cfg({ dur: 30, lives: 2, behaviors: ['echo'], powers: ['coin', 'shield'], gravity: true, types: ['normal', 'fast'] }));
  const G = P.createGame({ mode: 'training', seed: 77, cfg: g, events: false }), bot = P.makeBot({ delay: 0.45, err: 0.35, gap: 0.2 }, 3);
  G.cfgUser = g; assert.equal(G.lives, 2); assert.equal(G.cfg.gravity, true);
  while (!G.over) P.step(G, bot(G));
  assert.ok(G.st.spawned.echo || G.st.spawned.coin || G.st.spawned.shield, 'salen sus bolitas o poderes');
  const r = P.runReplay(P.normalizeReplay(JSON.parse(JSON.stringify(P.makeReplay(G))))); assert.equal(r.score, G.score);
  assert.throws(() => P.normalizeReplay({ ...P.makeReplay(G), cfg: { ...g, behaviors: ['evasive', 'magnet', 'pulse', 'ninja'] } }), /behaviors/);
  assert.throws(() => P.normalizeReplay({ ...P.makeReplay(G), cfg: { ...g, lives: 9 } }), /vidas/);
  global.P.bank = global.P.bank || { add() {} }; if (P.story) assert.equal(P.story.arcadeCoins(G, { score: 1e6, why: 'time' }), 0, 'el taller no da monedas');
});

test('the same code gives the same game to two players', () => {
  const code = C.encode(cfg({ behaviors: ['ninja'], dur: 30 }), 4242), a = C.decode(code), b = C.decode(code);
  const run = (d) => { const G = P.createGame({ mode: 'training', seed: d.seed, cfg: C.gameCfg(d.cfg) }); for (let i = 0; i < 600; i++) P.step(G, null); return G.orbs.map((o) => [o.type, Math.round(o.x), Math.round(o.y), o.color]); };
  assert.deepEqual(run(a), run(b));
});
