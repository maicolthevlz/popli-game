const test=require('node:test'),assert=require('node:assert/strict');
require('../js/core.js');require('../js/sim.js');
const P=global.P;
// Command-recording canvas: verifies actual rendering code, finite coordinates, and cache bounds.
// It does not rasterize pixels; Chromium gate separately checks real screenshots.
let commands=[];
const g=()=>({addColorStop:(p,col)=>{assert.ok(p>=0&&p<=1);assert.equal(typeof col,'string');commands.push(['stop',p,col]);}});
function context(){
 const target={globalAlpha:1,createRadialGradient:(...a)=>{for(const n of a)assert.ok(Number.isFinite(n));assert.ok(a[2]>=0&&a[5]>=0);return g();},
 createLinearGradient:(...a)=>{for(const n of a)assert.ok(Number.isFinite(n));return g();},measureText:s=>({width:s.length*8}),drawImage:(...args)=>{commands.push(['tile',args[0].key,args[1],args[2],args[3],args[4]]);}};
 return new Proxy(target,{get(o,k){if(k in o)return o[k];return (...args)=>{for(const x of args)if(typeof x==='number')assert.ok(Number.isFinite(x),String(k));if(k==='arc')assert.ok(args[2]>=0);if(k==='ellipse')assert.ok(args[2]>=0&&args[3]>=0);commands.push([k,...args]);};},set(o,k,v){if(typeof v==='number')assert.ok(Number.isFinite(v),String(k));if(['fillStyle','strokeStyle','lineWidth'].includes(k))commands.push([k,typeof v==='object'?'gradient':v]);o[k]=v;return true;}});
}
global.OffscreenCanvas=class {constructor(w,h){this.width=w;this.height=h;this.key='tile';this.c=context();}getContext(){return this.c;}};
require('../js/materials.js');require('../js/fx.js');require('../js/evolution-render.js');
const orb={id:3,type:'normal',color:1,r:50,age:.5,life:4,vis:1,hp:1,vx:20,vy:10};
test('every material optical path differ and all cache entries stay bounded across sizes and palettes',()=>{
 const signatures=new Set(),c=context();
 for(const mat of P.MATERIALS){
  commands=[];P.drawOrb(c,orb,100,120,50,1.4,mat.id);const sig=JSON.stringify(commands.filter(x=>x[0]!=='tile'));signatures.add(sig);
  assert.ok(commands.length>20,mat.id);
 }
 assert.equal(signatures.size,P.MATERIALS.length);assert.ok(P.MATERIALS.length>=13);
 for(const cb of [0,1]){P.settings.colorblind=cb;for(let i=0;i<6;i++)for(const m of P.MATERIALS)for(const r of [40,120])P.drawOrb(c,{...orb,color:i},130,150,r,2,m.id);}
 const info=P.materialCacheInfo();assert.ok(info.entries<=96);assert.ok(info.bytes<=8*1024*1024);console.log('cache',info);
 P.settings.colorblind=0;
});
test('different impact recipes produce bounded effects, and FX releases all temporary objects',()=>{
 const c=context();P.fx.clear();for(let i=0;i<30;i++)for(const m of P.MATERIALS)P.fx.burst(m.id,200,250,P.colorHex(1),{r:50});
 assert.ok(P.fx.parts.length<=800);assert.ok(P.fx.shells.length<=48);assert.ok(P.fx.rings.length<=96);assert.ok(P.fx.stains.length>0&&P.fx.stains.length<=40);
 P.fx.drawUnder(c);P.fx.draw(c);for(let i=0;i<180;i++)P.fx.update(1/60);assert.equal(P.fx.stains.length,0);assert.equal(P.fx.parts.length,0);assert.equal(P.fx.shells.length,0);assert.equal(P.fx.rings.length,0);
});
test('new arena rendering handles every phenomenon, boss stage and hybrid without mutating game state',()=>{
 const G=P.createGame({mode:'evolution',seed:3,events:false}),c=context();
 G.orbs=[{...orb,x:300,y:400,hybrid:{kind:'singularity',level:1,elements:[3,4],traits:['singularity'],unstable:false}}];
 G.evo.field={x:440,y:470,r:260,ax:370,ay:330,bx:1230,by:640,portalR:68};G.evo.boss.phase=2;G.evo.boss.hp=2;G.evo.boss.max=2;
 for(const kind of P.evolution.phenomena)for(const stage of ['shield','warning','exposed','charge','final']){
  G.evo.shift=kind;G.evo.boss.stage=stage;G.evo.boss.warning=stage==='warning';G.evo.boss.attackAt=G.tick+60;
  const snapshot=JSON.stringify(G);P.evoRender.field(c,G,1.2);P.evoRender.foreground(c,G,1.2);assert.equal(JSON.stringify(G),snapshot);
 }
});
