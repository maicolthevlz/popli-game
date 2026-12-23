const test=require('node:test'), assert=require('node:assert/strict');
require('../js/core.js');require('../js/sim.js');const P=global.P;
const make=()=>P.createGame({mode:'evolution',ruleset:1,seed:25,events:true});
const orb=(id,color,x,y,type='normal')=>({id,color,type,x,y,px:x,py:y,vx:0,vy:0,r:44,age:0,life:9,phase:0,hp:1,vis:1,spawnT:0,colorT:0,validT:0,dead:false,color2:-1,mutAt:0});
const input=(k,x,y,id=1)=>({k,x,y,id});
const drag=(g,pts)=>P.step(g,[input('d',...pts[0]),...pts.slice(1).map(p=>input('m',...p)),input('u',...pts.at(-1))]);
test('four real fusion recipes, discovery, deterministic consequences',()=>{
 for(const [pair,recipe] of Object.entries(P.evolutionLegacy.recipes)){
  const g=make(),[a,b]=pair.split(':').map(Number);g.orbs=[orb(101,a,300,350),orb(102,b,600,350)];const near=orb(103,P.validColors(g.rule)[0],450,490);near.vx=100;g.orbs.push(near);
  drag(g,[[300,350],[600,350]]);
  assert.equal(g.evo.fusions,1);assert.deepEqual(g.evo.discoveries,[recipe.id]);assert.ok(g.score>=recipe.score);
  assert.ok(!g.orbs.some(o=>o.id===101||o.id===102));
  if(recipe.id==='steam')assert.ok(near.vx<50&&near.life>9);
  if(recipe.id==='singularity')assert.ok(near.vy<0);
  if(['conductor','resonance'].includes(recipe.id))assert.ok(near.dead);
 }
});
test('trace circuit captures valid orb inside, and charge changes score only during Overdrive',()=>{
 const g=make(),c=P.validColors(g.rule)[0];g.orbs=[orb(101,c,300,300),orb(102,c,650,300),orb(103,c,475,650),orb(104,c,475,420)];
 drag(g,[[300,300],[650,300],[475,650],[300,300]]);
 assert.equal(g.evo.traces,1);assert.ok(g.events.some(x=>x.t==='trace'&&x.closed));assert.ok(!g.orbs.some(o=>o.id===104));
 P.evolutionLegacy.charge(g,100);assert.equal(g.evo.until,g.tick+480);assert.ok(P.evolutionLegacy.active(g));
 for(let i=0;i<480;i++)P.step(g,[]);
 assert.ok(!P.evolutionLegacy.active(g));
});
test('gravity announces before applying lateral field, boss attack announces and repels',()=>{
 const g=make();while(g.tick<600)P.step(g,[]);
 assert.equal(g.evo.shift,'warning');assert.ok(g.events.some(x=>x.t==='shift'&&x.state==='warning'));
 while(g.tick<720)P.step(g,[]);
 const o=orb(1000,0,1300,700);g.orbs.push(o);P.step(g,[]);assert.ok(o.vx<0);
 while(g.tick<1200)P.step(g,[]);const b=g.evo.boss;assert.equal(b.phase,1);
 while(g.tick<b.attackAt-120)P.step(g,[]);assert.ok(b.warning);
 const pulseAt=b.attackAt;while(g.tick<pulseAt)P.step(g,[]);assert.ok(g.events.some(x=>x.t==='titanPulse'));
});
test('cancellation does not pop, invalid two-orb recipe does not consume',()=>{
 const g=make();g.orbs=[orb(101,0,300,350),orb(102,5,600,350)];P.step(g,[input('d',300,350),input('c',300,350)]);assert.equal(g.score,0);
 drag(g,[[300,350],[600,350]]);assert.equal(g.evo.fusions,0);assert.equal(g.score,0);assert.ok(g.orbs.some(x=>x.id===101));
});
function play(seed){
 const g=P.createGame({mode:'evolution',ruleset:1,seed,events:false}),b=g.evo.boss;
 for(let i=0;i<5400&&!g.over;i++){
   let q=[];
   if(i%15===0){
    if(b.phase===1)q=[input('d',b.x,b.y),input('u',b.x,b.y)];
    else if(b.phase===3)q=[input('d',b.weakX,b.weakY),input('u',b.weakX,b.weakY)];
    else if(b.phase===2){
     const candidates=g.orbs.filter(o=>!['bomb','frozen','link','hold'].includes(o.type)&&!o.dead&&o.vis>=.5);
     if(candidates.length>=3){
      const p=candidates.slice(0,3).map(o=>[Math.round(o.x),Math.round(o.y)]);
      q=[input('d',...p[0]),input('m',...p[1]),input('u',...p[2])];
     }
    }else{
      const o=g.orbs.find(o=>P.judge(g,o)==='ok'&&!['bomb','ghost','frozen'].includes(o.type));
      if(o)q=[input('d',o.x,o.y),input('u',o.x,o.y)];
    }
   }
   P.step(g,q);
 }
 return g;
}
test('three seeded complete runs beat all three phases and reproduce full gameplay summary',()=>{
 for(const seed of [9,25,192]){
  const g=play(seed),rep=P.makeReplay(g),r=P.runReplay(rep);
  assert.equal(g.overWhy,'victory','seed '+seed);assert.ok(g.evo.traces>=3);assert.ok(g.evo.boss.defeated);
  assert.equal(r.tick,g.tick);assert.deepEqual(P.summary(r),P.summary(g));assert.deepEqual(r.evo,g.evo);
  console.log('Evolution seed',seed,'ticks',g.tick,'score',g.score,'traces',g.evo.traces);
 }
});
