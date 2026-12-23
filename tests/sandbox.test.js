// Modo libre: inclinación (ejes, filtro, zona muerta, calibración, ciclo de vida del sensor) y física del sandbox
// (límites, fusión acotada, cadenas sin ciclos, materiales). La validación física final necesita un teléfono real.
const test = require('node:test'), assert = require('node:assert/strict');
require('../js/core.js'); require('../js/tilt.js'); require('../js/sandbox.js');
const P = global.P, T = P.tiltMath, near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;

test('axes: the phone held upright makes things fall down the screen in every orientation', () => {
  // accelerationIncludingGravity en reposo: reacción hacia "arriba" del aparato.
  const up0 = T.toScreen(0, 9.81, 0); assert.ok(near(up0.x, 0) && near(up0.y, 1));        // vertical natural
  const up90 = T.toScreen(9.81, 0, 90); assert.ok(near(up90.x, 0) && near(up90.y, 1));    // apaisado, arriba a la izquierda
  const up270 = T.toScreen(-9.81, 0, 270); assert.ok(near(up270.x, 0) && near(up270.y, 1)); // apaisado, arriba a la derecha
  const up180 = T.toScreen(0, -9.81, 180); assert.ok(near(up180.x, 0) && near(up180.y, 1));
  assert.ok(near(T.toScreen(0, 0, 90).x, 0) && near(T.toScreen(0, 0, 90).y, 0), 'plano sobre la mesa: sin gravedad en la pantalla');
});

test('axes: tilting right sends orbs right, tilting left sends them left (landscape)', () => {
  // Apaisado con la parte de arriba a la izquierda (90): el borde derecho de la pantalla es el lado "abajo" del aparato.
  // Al bajar el borde derecho, la parte de abajo del aparato queda más baja: la reacción tiene componente +y.
  const right = T.toScreen(0, 4, 90), left = T.toScreen(0, -4, 90);
  assert.ok(right.x > 0 && left.x < 0, JSON.stringify({ right, left }));
  assert.ok(T.toScreen(0, 4, 90, true).x < 0, 'invertir cambia el signo');
});

test('dead zone, sensitivity, calibration and the 1 g cap', () => {
  assert.deepEqual(T.deadzone({ x: 0.03, y: 0.02 }, 0.06), { x: 0, y: 0 });
  const out = T.deadzone({ x: 0.5, y: 0 }, 0.1); assert.ok(near(out.x, (0.5 - 0.1) / 0.9));
  const st = T.create({ dz: 0, sens: 3 }); T.feed(st, 0, -9.81 * 0.6, 90, 0.016); const o = T.output(st);
  assert.ok(Math.hypot(o.x, o.y) <= 1 + 1e-9, 'nunca más de 1 g');
  const st2 = T.create({ dz: 0.05 }); T.feed(st2, 4, 3, 90, 0.016); T.calibrate(st2); const c = T.output(st2);
  assert.ok(near(c.x, 0) && near(c.y, 0), 'la posición calibrada es la neutra');
});

test('smoothing: a sudden jolt is limited and the filter converges without overshoot', () => {
  const st = T.create({ tau: 0.12, maxJump: 0.35, dz: 0 }); T.feed(st, 0, 0, 0, 0.016);
  T.feed(st, 0, 9.81 * 3, 0, 0.016); assert.ok(Math.hypot(st.fx, st.fy) <= 0.35 + 1e-9, 'un golpe no mueve más de maxJump de una vez');
  const st2 = T.create({ tau: 0.12, dz: 0 }); T.feed(st2, 0, 0, 0, 0.016); let prev = 0;
  for (let i = 0; i < 200; i++) { T.feed(st2, -4.9, 0, 0, 0.016); assert.ok(st2.fx >= prev - 1e-12 && st2.fx <= 0.5 + 1e-9); prev = st2.fx; }
  assert.ok(near(st2.fx, 0.5, 1e-3));
  T.feed(st2, NaN, 1, 0, 0.016); assert.ok(Number.isFinite(st2.fx), 'ignora datos no numéricos');
});

function fakeWin(opts = {}) {
  const L = new Map(); const w = {
    performance: { now: () => 0 }, screen: { orientation: { angle: opts.angle ?? 90 } },
    addEventListener: (t, f) => { (L.get(t) || L.set(t, new Set()).get(t)).add(f); },
    removeEventListener: (t, f) => { L.get(t)?.delete(f); },
    emit: (t, e) => { for (const f of L.get(t) || []) f(e); }, count: (t) => (L.get(t) || new Set()).size,
  };
  if (opts.motion !== false) w.DeviceMotionEvent = function () {};
  if (opts.permission) w.DeviceMotionEvent.requestPermission = async () => opts.permission;
  return w;
}

test('sensor lifecycle: start adds listeners, stop releases them, restarting does not duplicate', async () => {
  const w = fakeWin(), seen = []; const s = P.makeTiltSensor(w, { onStatus: (x) => seen.push(x), timeout: 50 });
  await s.start(); await s.start(); assert.equal(w.count('devicemotion'), 1); assert.equal(s.status, 'waiting');
  w.emit('devicemotion', { accelerationIncludingGravity: { x: 0, y: -5, z: 8 } }); assert.equal(s.status, 'live');
  s.stop(); assert.equal(w.count('devicemotion'), 0); assert.equal(w.count('deviceorientation'), 0); assert.equal(s.status, 'off');
  await s.start(); assert.equal(w.count('devicemotion'), 1); s.stop(); assert.equal(w.count('devicemotion'), 0);
  assert.deepEqual(seen.slice(0, 2), ['waiting', 'live']);
});

test('sensor: no data → unavailable (and listeners are freed); no API → unavailable; permission denied → denied', async () => {
  const w = fakeWin(); const s = P.makeTiltSensor(w, { timeout: 20 }); await s.start();
  await new Promise((r) => setTimeout(r, 60)); assert.equal(s.status, 'unavailable'); assert.equal(w.count('devicemotion'), 0);
  assert.deepEqual(s.output(), { x: 0, y: 0 });
  const w2 = fakeWin({ motion: false }); const s2 = P.makeTiltSensor(w2); await s2.start(); assert.equal(s2.status, 'unavailable');
  const w3 = fakeWin({ permission: 'denied' }); const s3 = P.makeTiltSensor(w3); await s3.start(); assert.equal(s3.status, 'denied'); assert.equal(w3.count('devicemotion'), 0);
  const w4 = fakeWin({ permission: 'granted' }); const s4 = P.makeTiltSensor(w4, { timeout: 30 }); await s4.start(); assert.equal(s4.status, 'waiting'); s4.stop();
});

test('sensor output follows the real reading and respects the screen rotation', async () => {
  const w = fakeWin({ angle: 90 }); const s = P.makeTiltSensor(w, { filter: { dz: 0, tau: 0.001 }, timeout: 100 }); await s.start();
  for (let i = 0; i < 30; i++) w.emit('devicemotion', { accelerationIncludingGravity: { x: 0, y: 4, z: 8 } });
  assert.ok(s.output().x > 0.3, 'inclinado a la derecha');
  w.screen.orientation.angle = 270; for (let i = 0; i < 400; i++) w.emit('devicemotion', { accelerationIncludingGravity: { x: 0, y: 4, z: 8 } });
  assert.ok(s.output().x < -0.3, 'girado 180°: la misma lectura es hacia el otro lado'); s.stop();
});

const mats = Object.keys(P.MAT_PHYS);
function world(set, n = 30, seed = 3) { const w = P.sandbox.create(set, P.mulberry32(seed)); P.sandbox.fill(w, n, (i) => mats[i % mats.length]); return w; }
const inside = (w) => w.orbs.every((o) => o.x >= o.r - 0.5 && o.x <= P.W - o.r + 0.5 && o.y >= o.r - 0.5 && o.y <= P.H - o.r + 0.5);

test('every material has physical properties in range; elements only reference existing materials', () => {
  for (const m of P.MATERIALS || mats) { const id = m.id || m; const ph = P.MAT_PHYS[id]; assert.ok(ph, id); assert.ok(ph.m > 0 && ph.e >= 0 && ph.e < 1 && ph.f >= 0 && ph.damp >= 0, id); }
  for (const k of Object.keys(P.ELEMENTS)) assert.ok(P.MAT_PHYS[k], k);
  assert.ok(P.MAT_PHYS.metal.m > P.MAT_PHYS.bubble.m * 4, 'el metal pesa mucho más que la burbuja');
});

test('tilting around for a minute: orbs stay inside, speeds bounded, nothing becomes NaN', () => {
  const w = world({ fusion: 0, chains: 0 }, 40);
  for (let i = 0; i < 60 * 60; i++) {
    const a = i / 60 * 1.3; P.sandbox.setGravity(w, { x: Math.cos(a), y: Math.sin(a) }); P.sandbox.step(w, 1 / 60);
    for (const o of w.orbs) { assert.ok(Number.isFinite(o.x) && Number.isFinite(o.vx)); assert.ok(Math.hypot(o.vx, o.vy) <= P.SANDBOX.maxSpeed + 1e-6); }
  }
  assert.ok(inside(w)); assert.equal(w.orbs.length, 40);
});

test('gravity really moves things: left tilt piles orbs on the left, zero gravity leaves them floating', () => {
  const w = world({ fusion: 0, chains: 0 }, 16); P.sandbox.setGravity(w, { x: -1, y: 0 });
  for (let i = 0; i < 60 * 6; i++) P.sandbox.step(w, 1 / 60);
  const avgX = w.orbs.reduce((s, o) => s + o.x, 0) / w.orbs.length; assert.ok(avgX < P.W * 0.3, 'promedio x ' + avgX);
  const z = world({ fusion: 0, chains: 0 }, 10); P.sandbox.setGravity(z, { x: 0, y: 0 }); const y0 = z.orbs.map((o) => o.y);
  for (let i = 0; i < 60; i++) P.sandbox.step(z, 1 / 60); assert.ok(z.orbs.every((o, i) => Math.abs(o.y - y0[i]) < 80));
});

test('fusion merges same-colour orbs, conserves momentum and never grows past the size cap', () => {
  const w = P.sandbox.create({ fusion: 1, chains: 0 }, P.mulberry32(1)); P.sandbox.setGravity(w, { x: 0, y: 0 });
  const a = P.sandbox.add(w, { x: 600, y: 450, r: 50, color: 2, mat: 'tinta', vx: 400 }), b = P.sandbox.add(w, { x: 720, y: 450, r: 50, color: 2, mat: 'tinta', vx: -400 });
  const px = a.m * a.vx + b.m * b.vx; for (let i = 0; i < 30; i++) P.sandbox.step(w, 1 / 60);
  assert.equal(w.orbs.length, 1); const f = w.orbs[0]; assert.ok(near(f.r, Math.sqrt(50 * 50 * 2), 1e-6)); assert.ok(Math.abs(f.m * f.vx - px) < 1e-6 + Math.abs(px) * 0.05);
  // Muchas del mismo color apretadas: ninguna supera el máximo.
  const g = P.sandbox.create({ fusion: 1, chains: 0 }, P.mulberry32(2)); for (let i = 0; i < 40; i++) P.sandbox.add(g, { color: 1, r: 50, mat: 'tinta' });
  P.sandbox.setGravity(g, { x: 0, y: 1 }); for (let i = 0; i < 60 * 10; i++) P.sandbox.step(g, 1 / 60);
  assert.ok(g.orbs.every((o) => o.r <= P.SANDBOX.maxR + 1e-6)); assert.ok(inside(g));
  const off = P.sandbox.create({ fusion: 0 }, P.mulberry32(1)); P.sandbox.setGravity(off, { x: 0, y: 0 }); P.sandbox.add(off, { x: 600, y: 450, r: 50, color: 2, vx: 400 }); P.sandbox.add(off, { x: 720, y: 450, r: 50, color: 2, vx: -400 });
  for (let i = 0; i < 30; i++) P.sandbox.step(off, 1 / 60); assert.equal(off.orbs.length, 2, 'sin la opción no se fusionan');
});

test('chain reactions are limited in depth and count and never loop', () => {
  const w = P.sandbox.create({ chains: 1, fusion: 0, elements: 0 }, P.mulberry32(5)); P.sandbox.setGravity(w, { x: 0, y: 0 });
  for (let i = 0; i < 40; i++) P.sandbox.add(w, { x: 100 + (i % 10) * 70, y: 150 + Math.floor(i / 10) * 70, r: 34, color: 0, mat: 'tinta' });
  P.sandbox.pop(w, w.orbs[0], { cause: 'tap' }); w.events.length = 0; let pops = 1, maxDepth = 0;
  for (let i = 0; i < 120; i++) { P.sandbox.step(w, 1 / 60); for (const e of w.events) if (e.t === 'pop') { pops++; maxDepth = Math.max(maxDepth, e.depth); } w.events.length = 0; }
  assert.ok(pops - 1 <= P.SANDBOX.chainMax, 'cadena ' + pops); assert.ok(maxDepth <= P.SANDBOX.chainDepth); assert.equal(w.queue.length, 0);
});

test('material interactions: glass splits once, magma heats, galaxy pulls, jelly absorbs', () => {
  const mk = () => { const w = P.sandbox.create({ chains: 0, fusion: 0, elements: 1 }, P.mulberry32(9)); P.sandbox.setGravity(w, { x: 0, y: 0 }); return w; };
  const g = mk(), glass = P.sandbox.add(g, { x: 800, y: 450, r: 60, mat: 'glass', color: 1 }); P.sandbox.pop(g, glass);
  assert.equal(g.orbs.length, 2); assert.ok(g.orbs.every((o) => o.gen === 1)); P.sandbox.pop(g, g.orbs[0]); assert.equal(g.orbs.length, 1, 'los trozos no se vuelven a partir');
  const m = mk(), lava = P.sandbox.add(m, { x: 800, y: 450, r: 50, mat: 'magma', color: 1 }), n = P.sandbox.add(m, { x: 880, y: 450, r: 40, mat: 'tinta', color: 3 }); P.sandbox.pop(m, lava); assert.ok(n.heat > 0.9);
  const ga = mk(), star = P.sandbox.add(ga, { x: 800, y: 450, r: 50, mat: 'galaxy', color: 1 }), q = P.sandbox.add(ga, { x: 990, y: 450, r: 30, mat: 'tinta', color: 4 }); P.sandbox.pop(ga, star); q.vx = 0;
  for (let i = 0; i < 20; i++) P.sandbox.step(ga, 1 / 60); assert.ok(q.vx < 0 || q.x < 990, 'el pozo atrae');
  const j = mk(), jel = P.sandbox.add(j, { x: 800, y: 450, r: 50, mat: 'jelly', color: 1 }), r = P.sandbox.add(j, { x: 870, y: 450, r: 30, mat: 'tinta', color: 4, vx: 0 }); P.sandbox.pop(j, jel);
  const k = mk(), tin = P.sandbox.add(k, { x: 800, y: 450, r: 50, mat: 'tinta', color: 1 }), s = P.sandbox.add(k, { x: 870, y: 450, r: 30, mat: 'tinta', color: 4, vx: 0 }); P.sandbox.pop(k, tin);
  assert.ok(Math.abs(r.vx) < Math.abs(s.vx), 'la gelatina absorbe parte del golpe');
  const off = P.sandbox.create({ chains: 0, fusion: 0, elements: 0 }, P.mulberry32(9)); const gl = P.sandbox.add(off, { x: 800, y: 450, r: 60, mat: 'glass' }); P.sandbox.pop(off, gl); assert.equal(off.orbs.length, 0, 'sin la opción no hay interacción');
});

test('crushing: a gentle squeeze recovers, a strong one pops; dragging flings with bounded speed', () => {
  const w = P.sandbox.create({ chains: 0 }, P.mulberry32(4)); P.sandbox.setGravity(w, { x: 0, y: 0 });
  const o = P.sandbox.add(w, { x: 800, y: 450, r: 50, mat: 'jelly' }); assert.equal(P.sandbox.squeeze(w, o, 0.3), false); P.sandbox.release(o);
  for (let i = 0; i < 30; i++) P.sandbox.step(w, 1 / 60); assert.ok(o.squeeze < 0.05, 'recupera la forma');
  assert.equal(P.sandbox.squeeze(w, o, 0.7), true); assert.equal(w.orbs.length, 0); assert.equal(w.events.at(-1).cause, 'crush');
  const b = P.sandbox.add(w, { x: 400, y: 450, r: 40 }); const hold = { x: 400, y: 450, ox: 0, oy: 0 }; b.held = hold;
  for (let i = 0; i < 6; i++) { hold.x += 120; P.sandbox.step(w, 1 / 60); } b.held = null; const sp = Math.hypot(b.vx, b.vy);
  assert.ok(sp > 300 && sp <= P.SANDBOX.maxSpeed, 'sale lanzada ' + sp);
});

test('the finger magnet attracts and repels within its radius only, with bounded effect', () => {
  const w = P.sandbox.create({ chains: 0, fusion: 0 }, P.mulberry32(6)); P.sandbox.setGravity(w, { x: 0, y: 0 });
  const nearO = P.sandbox.add(w, { x: 900, y: 450, r: 30 }), farO = P.sandbox.add(w, { x: 200, y: 450, r: 30 });
  P.sandbox.setTool(w, 1, { x: 700, y: 450, kind: 'magnet' }); for (let i = 0; i < 10; i++) P.sandbox.step(w, 1 / 60);
  assert.ok(nearO.vx < 0, 'la cercana va hacia el dedo'); assert.ok(near(farO.vx, 0, 1e-9), 'la lejana no se entera');
  P.sandbox.setTool(w, 1, { x: 700, y: 450, kind: 'repel' }); nearO.vx = 0; nearO.x = 820; for (let i = 0; i < 10; i++) P.sandbox.step(w, 1 / 60); assert.ok(nearO.vx > 0, 'repele');
  P.sandbox.setTool(w, 1, null); assert.equal(w.tools.size, 0);
});
