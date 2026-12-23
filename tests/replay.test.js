const test = require('node:test'), assert = require('node:assert/strict');
require('../js/core.js'); require('../js/sim.js'); const P = global.P;
test('legacy object and tuple replay reproduce canonical score and manual finish', () => {
  const G=P.createGame({mode:'classic',seed:43,events:false}), bot=P.makeBot({delay:.3},45);
  for(let i=0;i<900;i++) P.step(G,bot(G)); P.endGame(G,'quit');
  const rep=P.makeReplay(G), legacy={...rep,version:undefined,inputs:rep.inputs.map(i=>[i.k,i.t,i.x,i.y,i.id])};
  for(const r of [rep,legacy]) {const h=P.runReplay(r); assert.equal(h.score,G.score); assert.equal(h.tick,G.tick); assert.equal(h.overWhy,'quit');}
});
test('reject configuration tampering, malformed actions, excessive ticks, unordered events', () => {
  const r={version:2,mode:'classic',seed:42,ticks:90,inputs:[]};
  for(const bad of [{cfg:{dur:0}},{mode:'voice'},{ticks:999999},{seed:-1},{version:99},{inputs:[{k:1,t:'x',x:2,y:3,id:1}]},{inputs:[{k:2,t:'d',x:2,y:3,id:1},{k:1,t:'u',x:2,y:3,id:1}]},{inputs:[{k:1,t:'d',x:Infinity,y:0,id:1}]}]) assert.throws(()=>P.normalizeReplay({...r,...bad}),/Replay inválido/);
  assert.throws(()=>P.normalizeReplay({...r,mode:'training'},{ranked:true}),/no clasificable/);
  assert.throws(()=>P.normalizeReplay({...r,mode:'training',cfg:{dur:90,spawnMul:999}}),/configuración/);
});
test('storage fallback reads latest value and respects deletion after write failure', () => {
  const map=new Map([['popli.test','{"old":1}']]); global.localStorage={getItem:k=>map.get(k)??null,setItem(){throw Error('quota')},removeItem(){throw Error('denied')}};
  let notified=false;const stop=P.store.subscribe(()=>notified=true);
  assert.deepEqual(P.store.get('test'),{old:1}); assert.equal(P.store.set('test',{new:2}),false);
  assert.deepEqual(P.store.get('test'),{new:2}); assert.equal(P.store.del('test'),false); assert.equal(P.store.get('test','gone'),'gone'); assert.ok(notified); stop(); delete global.localStorage;
});
