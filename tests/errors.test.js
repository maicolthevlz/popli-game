// Punto 10: registro local de errores, acotado y sin datos del jugador.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const handlers = {};
global.addEventListener = (type, fn) => { handlers[type] = fn; };
const disk = new Map();
global.localStorage = { get length() { return disk.size; }, key: (i) => [...disk.keys()][i] ?? null, getItem: (k) => (disk.has(k) ? disk.get(k) : null), setItem: (k, v) => disk.set(k, String(v)), removeItem: (k) => disk.delete(k) };
require('../js/errors.js'); require('../js/core.js');
const P = global.P;
const saved = () => JSON.parse(disk.get('popli.errors') || '[]');

test('index.html loads the error log before any other script, and the game loop reports to it', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.equal([...html.matchAll(/<script src="([^"]+)"/g)][0][1], 'js/errors.js');
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'js', 'main.js'), 'utf8'), /\w+\.errors\.record\(\w+, ?["']bucle["']\)/);
});

test('a window error is stored with file name and line only, without URLs or quoted player text', () => {
  P.errors.clear();
  const err = new SyntaxError('Unexpected token \'x\', "Ana López ana@example.com" is not valid JSON');
  err.stack = 'SyntaxError: boom\n    at parse (https://appassets.androidplatform.net/game/js/main.js?v=2#frag:12:5)\n    at x (file:///data/user/0/com.voran.popli/js/ui.js:3:1)\n    at /data/user/0/com.voran.popli/cache/core.js:7:2';
  handlers.error({ error: err, message: err.message, filename: 'https://appassets.androidplatform.net/game/js/main.js?token=abc', lineno: 12, colno: 5 });
  const [e] = saved();
  assert.equal(e.kind, 'error'); assert.equal(e.src, 'main.js'); assert.equal(e.line, 12); assert.equal(e.col, 5); assert.equal(e.n, 1);
  assert.match(e.msg, /^SyntaxError: Unexpected token/);
  const all = JSON.stringify(e);
  for (const leak of ['Ana', 'López', 'example.com', 'androidplatform', 'token=', 'abc', 'frag', 'v=2', 'com.voran.popli', '/data/user']) assert.ok(!all.includes(leak), 'leaks ' + leak + ': ' + all);
  assert.deepEqual(e.stack, ['parse (main.js:12:5)', 'x (ui.js:3:1)', 'core.js:7:2']); // solo archivo:línea
  assert.ok(!Number.isNaN(Date.parse(e.at)));
});

test('unhandled rejections are recorded and e-mails are masked; resource load errors are ignored', () => {
  P.errors.clear();
  handlers.unhandledrejection({ reason: 'sin red para jugador@correo.com' });
  handlers.error({ target: { tagName: 'IMG' }, message: '' });
  const list = P.errors.list();
  assert.equal(list.length, 1); assert.equal(list[0].kind, 'promesa'); assert.equal(list[0].msg, 'sin red para …@…');
  handlers.unhandledrejection({ reason: undefined }); assert.equal(P.errors.list()[1].msg, 'Error sin mensaje');
});

test('the same error repeated every frame becomes one entry with a counter and is written at most once per second', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  P.errors.clear();
  for (let i = 0; i < 300; i++) P.errors.record(new TypeError('x is undefined'), 'bucle');
  assert.equal(P.errors.list().length, 1); assert.equal(P.errors.list()[0].n, 300);
  assert.equal(saved()[0].n, 1, 'repeats wait for the throttled write');
  t.mock.timers.tick(1000);
  assert.equal(saved()[0].n, 300);
  t.mock.timers.reset();
});

test('the log keeps only the last 20 entries and long messages are cut', () => {
  P.errors.clear();
  for (let i = 0; i < 45; i++) P.errors.record(new Error('fallo ' + i + ' ' + 'z'.repeat(400)));
  const list = saved();
  assert.equal(list.length, P.errors.MAX); assert.equal(P.errors.MAX, 20);
  assert.match(list[0].msg, /^fallo 25 /); assert.match(list[19].msg, /^fallo 44 /);
  assert.ok(list.every((e) => e.msg.length <= 160));
});

test('"Borrar progreso y datos" also clears the log, and broken storage never throws', () => {
  P.errors.clear(); P.errors.record(new Error('antes'));
  for (const k of P.store.keys()) P.store.del(k); // lo que hace el botón de Ajustes
  P.errors.record(new Error('después'));
  assert.deepEqual(saved().map((e) => e.msg), ['después']);
  const real = global.localStorage;
  global.localStorage = { getItem() { throw new Error('denegado'); }, setItem() { throw new Error('lleno'); }, removeItem() { throw new Error('denegado'); } };
  assert.doesNotThrow(() => { P.errors.record(new Error('sin disco')); P.errors.clear(); });
  global.localStorage = real;
});
