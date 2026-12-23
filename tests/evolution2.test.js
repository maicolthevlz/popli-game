const test=require('node:test'),assert=require('node:assert/strict');
require('../js/core.js');require('../js/sim.js');const P=global.P,E=P.evolution;
const make=(seed=25)=>P.createGame({mode:'evolution',seed,events:true});
const orb=(id,color,x,y,extra={})=>({id,color,type:'normal',x,y,px:x,py:y,vx:0,vy:0,r:40,age:0,life:12,phase:0,hp:1,vis:1,spawnT:0,colorT:0,validT:0,dead:false,color2:-1,mutAt:0,...extra});
const input=(k,p,id=1)=>({k,x:Math.round(p[0]),y:Math.round(p[1]),id});
const at=o=>[o.x,o.y],tap=(G,o)=>P.step(G,[input('d',at(o)),input('u',at(o))]);
function drag(G,pts){P.step(G,[input('d',pts[0]),...pts.slice(1,-1).map(p=>input('m',p)),input('u',pts.at(-1))]);}
const find=G=>G.orbs.find(o=>o.hybrid&&!o.dead);
test('all four base recipes create persistent hybrid state and preserve inherited colors',()=>{
 for(const [key,r] of Object.entries(E.recipes)){
  const g=make(),[a,b]=key.split(':').map(Number);
  g.orbs=[orb(101,a,300,350,{vx:50}),orb(102,b,600,350,{vx:100})];
  drag(g,[[300,350],[600,350]]);
  const h=find(g);assert.ok(h,r.id);assert.equal(h.hybrid.kind,r.id);assert.deepEqual(h.hybrid.elements,[a,b]);assert.equal(h.hybrid.level,1);assert.equal(h.life,12);assert.ok(h.vx>0);assert.equal(g.score,r.score);
  assert.deepEqual(g.evo.discoveries,[r.id]);assert.equal(g.evo.fusions,1);
  for(let i=0;i<60;i++)P.step(g,[]);assert.ok(g.orbs.includes(h));
 }
});
test('catalyst promotes hybrid and inherited traits; incompatible base produces unstable hybrid; cap level two',()=>{
 const g=make();g.orbs=[orb(101,3,300,350),orb(102,4,600,350)];
 drag(g,[[300,350],[600,350]]);let h=find(g);g.orbs.push(orb(103,5,700,350,{catalyst:true}));
 drag(g,[at(h),[700,350]]);h=find(g);assert.equal(h.hybrid.kind,'vortex');assert.equal(h.hybrid.level,2);assert.deepEqual(h.hybrid.traits,['singularity']);assert.equal(g.evo.level2,1);assert.equal(E.previewRecipe(h,orb(104,3,900,350)),null);
 const z=make();z.orbs=[orb(101,0,300,350),orb(102,1,600,350)];drag(z,[[300,350],[600,350]]);
 let a=find(z);z.orbs.push(orb(103,5,700,350));drag(z,[at(a),[700,350]]);a=find(z);
 assert.ok(a.hybrid.unstable);assert.equal(a.life,4.5);
 a.age=4.49;P.step(z,[]);assert.ok(z.events.some(e=>e.t==='reaction'&&e.why==='expiry'));
});
test('singularity attracts continuously and different hybrid pairs exchange charge once per cooldown',()=>{
 const g=make();g.orbs=[orb(101,3,300,350),orb(102,4,600,350)];drag(g,[[300,350],[600,350]]);
 const h=find(g),z=orb(103,2,h.x+195,h.y);g.orbs.push(z);P.step(g,[]);assert.ok(z.vx<0);
 g.orbs.push(orb(104,0,h.x,h.y+140,{hybrid:{kind:'steam',level:1,elements:[0,1],traits:['steam'],charge:0,lastInteract:0}}));
 g.tick=65;P.step(g,[]);assert.equal(h.hybrid.charge,1);P.step(g,[]);assert.equal(h.hybrid.charge,1);
});
test('trace rejects empty origin, arbitrary mixed open paths and self-crossing circuit; precision yields mono and containment',()=>{
 const g=make(),c=P.validColors(g.rule)[0];g.orbs=[orb(101,0,300,300),orb(102,5,650,300),orb(103,1,475,650)];
 drag(g,[[100,150],[300,300],[650,300],[475,650]]);
 assert.equal(g.evo.traces,0);drag(g,[[300,300],[650,300],[475,650]]);assert.equal(g.evo.traces,0);
 g.orbs=[orb(101,c,300,300),orb(102,c,650,300),orb(103,c,475,650)];
 drag(g,[[300,300],[650,300],[475,650]]);assert.equal(g.evo.circuits.mono,1);
 g.orbs=[orb(101,c,300,300),orb(102,c,650,300),orb(103,c,650,650),orb(104,c,300,650),orb(105,c,475,400)];
 drag(g,[[300,300],[650,300],[650,650],[300,650],[300,300]]);
 assert.equal(g.evo.circuits.containment,1);assert.ok(!g.orbs.some(o=>o.id===105));assert.ok(g.evo.precisionTotal>1.6);
 const x=make();x.orbs=[orb(101,c,300,300),orb(102,c,650,650),orb(103,c,650,300),orb(104,c,300,650)];
 drag(x,[[300,300],[650,650],[650,300],[300,650],[300,300]]);assert.equal(x.evo.traces,0);
});
test('all six shifts are announced; actual vector, portal cooldown, age scale and inverse gravity',()=>{
 const g=make();const names=E.phenomena;
 for(let i=0;i<names.length;i++){
  const warn=600+i*960;while(g.tick<warn)P.step(g,[]);
  assert.equal(g.evo.shift,'warning');assert.equal(g.evo.nextShift,names[i]);
  while(g.tick<warn+120)P.step(g,[]);
  assert.equal(g.evo.shift,names[i]);
 }
 const f={x:440,y:470,r:260,ax:370,ay:330,bx:1230,by:640,portalR:68};
 const a=orb(999,5,400,450);g.evo.field=f;
 for(const [kind,check] of [['lateral',o=>assert.ok(o.vx<0)],['inverted',o=>assert.ok(o.vy<0)],['singularity',o=>assert.ok(o.vx>0)],['magnetic',o=>assert.ok(o.vx>0)]]){
  g.evo.shift=kind;const q={...a};E.fieldStep(g,q);check(q);
 }
 g.evo.shift='portals';const q={...a,x:f.ax,y:f.ay};E.fieldStep(g,q);assert.ok(q.x>f.bx);const old=q.x;E.fieldStep(g,q);assert.equal(q.x,old);assert.ok(q.portalUntil>g.tick);
 g.evo.shift='temporal';assert.equal(E.fieldStep(g,{...a,x:f.ax,y:f.ay}),.48);assert.equal(E.fieldStep(g,{...a,x:f.bx,y:f.by}),1.32);
});
test('Overdrive circuit discharges hybrid chains in bounded area and records a synergy',()=>{
 const g=make(),c=P.validColors(g.rule)[0];g.orbs=[orb(101,3,300,300),orb(102,4,650,300)];
 drag(g,[[300,300],[650,300]]);const h=find(g);
 g.orbs.push(orb(103,c,800,300),orb(104,c,650,620),orb(105,c,640,430),orb(106,3,500,460));
 E.charge(g,100);drag(g,[at(h),[800,300],[650,620],at(h)]);
 assert.equal(g.evo.circuits.resonant,1);assert.ok(g.evo.reactions>=1);assert.ok(g.evo.synergies>=1);assert.ok(g.evo.perfectMoments.some(x=>x.type==='synergy'));
});
test('Leviathan cannot be tapped through shields; damage once per opening; final lock requires a level-2 Overdrive discharge',()=>{
 const g=make();while(g.tick<1200)P.step(g,[]);
 const b=g.evo.boss;assert.equal(b.phase,1);
 for(let i=0;i<12;i++)tap(g,{x:b.weakX,y:b.weakY});
 assert.equal(b.hp,3);
 while(b.stage!=='exposed')P.step(g,[]);
 tap(g,{x:b.weakX,y:b.weakY});assert.equal(b.hp,2);
 for(let i=0;i<12;i++)tap(g,{x:b.weakX,y:b.weakY});assert.equal(b.hp,2);
 assert.ok(g.tick>1440);
});
// Build a read-only gesture preview using only the candidate path and current state.
function projected(G,pts){
 const e={...G.evo,gestures:Object.create(null)},q={...G,evo:e};
 E.input(q,input('d',pts[0]),{});for(const p of pts.slice(1))E.input(q,input('m',p),{});
 return e.gestures[1];
}
const playable=o=>!o.dead&&!['bomb','frozen','hold','link'].includes(o.type)&&(o.type!=='ghost'||o.vis>=.35);
function pair(G,filter){
 const os=G.orbs.filter(playable);
 for(const a of os)for(const b of os){
  if(a===b)continue;const r=E.previewRecipe(a,b);
  if(!r||!filter(r,a,b))continue;
  const pts=[at(a),at(b)],g=projected(G,pts);
  if(g.ids.length===2&&g.ids[0]===a.id&&g.ids[1]===b.id)return pts;
 }return null;
}
function circle(G,hybrid){
 const os=G.orbs.filter(playable).sort((a,b)=>Number(!!b.summon)-Number(!!a.summon)).slice(0,22);
 const candidate=[];
 for(let i=0;i<os.length;i++)for(let j=i+1;j<os.length;j++)for(let k=j+1;k<os.length;k++){
  const a=os[i],b=os[j],c=os[k];
  if(hybrid&&![a,b,c].some(o=>o.hybrid?.elements.includes(G.evo.boss.weakColor)))continue;
  if(!hybrid&&![a,b,c].some(o=>o.color===G.evo.boss.weakColor||o.hybrid?.elements.includes(G.evo.boss.weakColor)))continue;
  const pts=[at(a),at(b),at(c),at(a)];
  const area=Math.abs((b.x-a.x)*(c.y-a.y)-(c.x-a.x)*(b.y-a.y))/2;
  if(area<25000)continue;
  const center=G.evo.boss;
  const side=(u,v,p)=>(v.x-u.x)*(p.y-u.y)-(v.y-u.y)*(p.x-u.x);
  const sides=[side(a,b,center),side(b,c,center),side(c,a,center)],contains=sides.every(x=>x>=0)||sides.every(x=>x<=0);
  if(!hybrid&&!contains)continue;
  candidate.push({pts,area});
 }
 candidate.sort((a,b)=>b.area-a.area);
 for(const {pts} of candidate.slice(0,80)){
  const g=projected(G,pts),info=E.previewTrace(G,g);
  if(info?.closed&&(!hybrid||info.kind==='resonant'))return pts;
 }
 return null;
}
function play(seed){
 const G=P.createGame({mode:'evolution',seed,events:false}),b=G.evo.boss;
 while(!G.over&&G.tick<7200){
  const t=G.tick;
  if(t%17!==0){P.step(G,[]);continue;}
  if((b.phase===1&&b.stage==='exposed')||(b.phase===3&&b.stage==='final')){tap(G,{x:b.weakX,y:b.weakY});continue;}
  let pts=null;
  if(b.phase===2){
    if(b.stage==='exposed')pts=circle(G,b.hp===1);
    if(!pts&&b.hp===1&&!G.orbs.some(o=>o.hybrid?.elements.includes(b.weakColor)))pts=pair(G,r=>r.level===1&&r.elements.includes(b.weakColor));
  }
  if(b.phase===3&&!b.finalReady){
    const h=G.orbs.find(o=>o.hybrid?.level===2&&!o.hybrid.unstable&&Math.hypot(o.x-b.x,o.y-b.y)<625);
    if(h&&E.active(G)){tap(G,h);continue;}
    if(!h)pts=pair(G,r=>r.level===2&&!r.unstable)||pair(G,r=>r.level===1);
    else if(!E.active(G))pts=pair(G,r=>r.level===1);
  }
  if(pts){drag(G,pts);continue;}
  const o=G.orbs.find(o=>!o.hybrid&&!o.catalyst&&playable(o)&&P.judge(G,o)==='ok');
  if(o)tap(G,o);else P.step(G,[]);
 }
 return G;
}
test('seeded strategy beats redesigned encounter and replays exact complete state; previous ruleset remains compatible',()=>{
 for(const seed of [9,25,192]){
  const G=play(seed);console.log('v2 seed',seed,'sec',G.t.toFixed(2),'phase',G.evo.boss.phase,'HP',G.evo.boss.hp,'fusions',G.evo.fusions,'trace',G.evo.traces,'OD',G.evo.until,'why',G.overWhy);
  assert.equal(G.overWhy,'victory');assert.ok(G.t>=40);assert.ok(G.evo.level2>0);assert.ok(G.evo.circuits.resonant>0);assert.ok(G.evo.circuits.containment>0);
  const rep=P.makeReplay(G),R=P.runReplay(rep);
  assert.deepEqual(P.summary(R),P.summary(G));assert.deepEqual(R.evo,G.evo);assert.deepEqual(R.orbs,G.orbs);
  assert.equal(rep.ruleset,2);assert.equal(rep.version,3);
 }
 const old=P.createGame({mode:'evolution',seed:9,ruleset:1,events:false});for(let i=0;i<1300;i++)P.step(old,[]);
 const r=P.makeReplay(old),v2={...r,version:2};delete v2.ruleset;
 assert.deepEqual(P.summary(P.runReplay(v2)),P.summary(old));
});

test('multi-tick pointer travel handles moving targets, cancellation and lost ingredients without phantom score',()=>{
 const g=make();g.orbs=[orb(701,0,330,350,{vx:55}),orb(702,1,650,350,{vx:-35})];
 P.step(g,[input('d',[330,350],9)]);for(let i=0;i<9;i++)P.step(g,[input('m',[330+30*(i+1),350],9)]);
 const target=g.orbs.find(o=>o.id===702);P.step(g,[input('u',at(target),9)]);
 assert.equal(g.evo.fusions,1);assert.ok(find(g));
 const h=make();h.orbs=[orb(701,0,330,350),orb(702,1,650,350,{life:.01})];
 P.step(h,[input('d',[330,350],9)]);P.step(h,[input('m',[650,350],9)]);P.step(h,[input('u',[650,350],9)]);assert.equal(h.evo.fusions,0);
 P.step(h,[input('d',[330,350],7)]);P.step(h,[input('c',[330,350],7)]);P.step(h,[input('u',[330,350],7)]);assert.equal(h.evo.fusions,0);assert.equal(h.score,0);
});
test('click spam cannot win encounter, no replay drift on timeout',()=>{
 const g=P.createGame({mode:'evolution',seed:18,events:false}),b=g.evo.boss;
 while(!g.over){if(g.tick%12===0&&b.phase)tap(g,{x:b.weakX,y:b.weakY});else P.step(g,[]);}
 assert.equal(g.overWhy,'time');assert.ok(!b.defeated);assert.ok(b.phase<=2);
 const r=P.runReplay(P.makeReplay(g));assert.deepEqual(P.summary(r),P.summary(g));assert.deepEqual(r.evo,g.evo);
});
