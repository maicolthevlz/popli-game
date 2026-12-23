const test = require('node:test'), assert = require('node:assert/strict');
require('../js/core.js'); const P = global.P;
test('a corrupt saved value falls back to the default without flagging storage as broken', () => {
  const map = new Map([['popli.bad', '{"x":'], ['popli.list', '{"not":"array"}'], ['popli.obj', '[1,2]'], ['other.key', '1']]);
  global.localStorage = { get length() { return map.size; }, key: (i) => [...map.keys()][i], getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) };
  let flagged = null; const stop = P.store.subscribe((e) => (flagged = e)); flagged = null; // ignora el aviso previo de node sin localStorage
  assert.equal(P.store.get('bad', 'def'), 'def'); assert.equal(flagged, null);
  assert.deepEqual(P.store.arr('list'), []); assert.deepEqual(P.store.obj('obj'), {}); assert.deepEqual(P.store.arr('missing'), []);
  assert.deepEqual(P.store.keys().sort(), ['bad', 'list', 'obj']);
  P.store.del('bad'); assert.ok(!P.store.keys().includes('bad'));
  stop(); delete global.localStorage;
});
