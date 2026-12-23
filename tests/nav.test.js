const test = require('node:test'), assert = require('node:assert/strict');
require('../js/nav.js'); const P = global.P;
test('Android back never ends a live run and walks menus back to home before exiting', () => {
  assert.equal(P.backAction('game'), 'pause');
  assert.equal(P.backAction('pause'), 'resume');
  assert.equal(P.backAction('replay'), 'exitReplay');
  assert.equal(P.backAction('training'), 'go:modes');
  for (const s of ['modes', 'profile', 'collection', 'settings', 'results']) assert.equal(P.backAction(s), 'go:home');
  assert.equal(P.backAction('home'), 'exit');
  assert.equal(P.backAction('home', { onboardOpen: true }), 'closeOnboard');
  assert.equal(P.backAction('game', { onboardOpen: true }), 'closeOnboard');
});
test('every screen in index.html has a defined back action', () => {
  const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
  const screens = [...html.matchAll(/<section class="screen[^"]*" id="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(screens.length >= 8);
  for (const s of screens) assert.ok(P.backAction(s) !== 'exit' || s === 'home', s + ' would close the app');
});
