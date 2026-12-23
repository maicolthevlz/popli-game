/* Evolution ruleset 2. Simulation only. All timers are ticks; visuals are emitted as events. */
(function(root){
'use strict';
const P=root.P,E=P.evolution={};
const DT=P.DT, W=P.W, H=P.H;
E.elements=['Fuego','Hielo','Cristal','Electricidad','Gravedad','Metal'];
E.recipes=Object.freeze({
 '0:1':{id:'steam',name:'VAPOR',radius:210,score:220},
 '3:5':{id:'conductor',name:'CONDUCTOR',radius:310,score:260},
 '3:4':{id:'singularity',name:'SINGULARIDAD',radius:340,score:280},
 '2:3':{id:'resonance',name:'RESONANCIA',radius:260,score:240}
});
E.advanced=Object.freeze({
 nova:{name:'NOVA',radius:380},vortex:{name:'VÓRTICE',radius:440},
 lattice:{name:'TRAMA',radius:360},unstable:{name:'INESTABLE',radius:285}
});
E.phenomena=['lateral','singularity','portals','magnetic','temporal','inverted'];
E.shiftNames={lateral:'GRAVEDAD LATERAL',singularity:'SINGULARIDAD',portals:'PORTALES',magnetic:'CAMPO MAGNÉTICO',temporal:'ZONAS TEMPORALES',inverted:'GRAVEDAD INVERTIDA'};
const emit=(G,e)=>{if(G.wantEvents)G.events.push(e);};
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const eligible=o=>o&&!o.dead&&!['bomb','frozen','hold','link'].includes(o.type)&&(o.type!=='ghost'||o.vis>=.35);
const colors=o=>o.hybrid?o.hybrid.elements:o.catalyst?[]:[o.color];
const key=(a,b)=>[a,b].sort((x,y)=>x-y).join(':');
const highlight=(G,type,extra={})=>{if(G.evo.perfectMoments.length<100)G.evo.perfectMoments.push({tick:G.tick,type,...extra});};
E.init=G=>{G.evo={version:2,charge:0,until:0,shift:'normal',nextShift:null,field:null,gestures:Object.create(null),
 discoveries:[],fusions:0,level2:0,unstable:0,traces:0,circuits:{mono:0,elemental:0,containment:0,resonant:0},reactions:0,directReactions:0,synergies:0,precisionTotal:0,bossHits:0,bossTapHits:0,
 perfectMoments:[],boss:{phase:0,hp:0,max:0,x:800,y:482,r:94,weakX:800,weakY:482,weakColor:0,attackAt:0,warning:false,defeated:false,stage:'dormant',openUntil:0,openedAt:0,finalReady:false,finalAt:0,pattern:0,nextSummon:0,counterAt:0}};};
E.active=G=>!!G.evo&&G.evo.until>G.tick;
E.charge=(G,n)=>{
 if(!G.evo||E.active(G))return;const e=G.evo;e.charge=Math.min(100,e.charge+n);
 if(e.charge===100){e.charge=0;e.until=G.tick+480;emit(G,{t:'overdrive',on:true});}
};
function discover(G,id){if(!G.evo.discoveries.includes(id))G.evo.discoveries.push(id);}
function fieldFor(kind,i){
 const side=i%2===0?1:-1;
 return {kind,x:side===1?440:1160,y:470,r:260,ax:370,ay:330,bx:1230,by:640,portalR:68};
}
function updateShift(G){
 const e=G.evo,relative=G.tick-600;
 const i=Math.floor(Math.max(0,relative)/960),cycle=relative%960,kind=E.phenomena[i%E.phenomena.length];
 let state='normal',next=null,field=null;
 if(relative>=0&&cycle<120){state='warning';next=kind;field=fieldFor(kind,i);}
 else if(relative>=0&&cycle<600){state=kind;field=fieldFor(kind,i);}
 if(state!==e.shift||next!==e.nextShift){e.shift=state;e.nextShift=next;e.field=field;emit(G,{t:'shift',state,kind:next||state});}
}
function force(o,x,y,power,radius){
 const dx=x-o.x,dy=y-o.y,d=Math.hypot(dx,dy);
 if(d>0&&d<radius){const f=power*(1-d/radius)*DT;o.vx+=dx/d*f;o.vy+=dy/d*f;}
}
// Per-orb time scaling affects local age and motion only; global clock and replay ticks never change.
E.fieldStep=(G,o)=>{
 const e=G.evo,f=e.field;let rate=1;
 if(e.shift==='lateral')o.vx-=460*DT;
 if(e.shift==='inverted')o.vy-=470*DT;
 if(f&&e.shift==='singularity')force(o,f.x,f.y,1050,f.r+140);
 if(f&&e.shift==='magnetic')force(o,f.x,f.y,colors(o).includes(5)||o.catalyst?1000:-520,f.r+120);
 if(f&&e.shift==='temporal'){
   if(Math.hypot(o.x-f.ax,o.y-f.ay)<f.r)rate=.48;
   else if(Math.hypot(o.x-f.bx,o.y-f.by)<f.r)rate=1.32;
 }
 if(f&&e.shift==='portals'&&(!o.portalUntil||G.tick>=o.portalUntil)){
   const a=Math.hypot(o.x-f.ax,o.y-f.ay)<f.portalR,b=Math.hypot(o.x-f.bx,o.y-f.by)<f.portalR;
   if(a||b){o.x=(a?f.bx:f.ax)+Math.sign(o.vx||1)*(f.portalR+o.r+14);o.y=a?f.by:f.ay;o.px=o.x;o.py=o.y;o.portalUntil=G.tick+105;emit(G,{t:'portal',x:o.x,y:o.y,color:o.color});}
 }
 if(!o.hybrid&&!o.catalyst)for(const h of G.orbs){
   if(h.dead||!h.hybrid||h===o)continue;
   const d=dist(h,o),traits=h.hybrid.traits;
   if(traits.includes('singularity'))force(o,h.x,h.y,h.hybrid.level===2?820:570,300);
   if(traits.includes('steam')&&d<210){o.vx*=.989;o.vy*=.989;rate=Math.min(rate,.76);}
   if(traits.includes('resonance')&&d<150)force(o,h.x,h.y,-220,150);
 }
 const speed=Math.hypot(o.vx,o.vy),cap=o.hybrid?150:420;
 if(speed>cap){o.vx*=cap/speed;o.vy*=cap/speed;}
 return rate;
};
function spawnOrb(G,api,x,y,c,extra={}){
 if(G.orbs.filter(o=>!o.dead).length>=40)return null;
 const o=api.spawn(G,'normal',{x,y,color:c,r:44,vx:0,vy:0,life:10,noPenalty:true,...extra});
 emit(G,{t:'spawn',x,y,type:'normal'});return o;
}
function spawnCatalyst(G,api,x,y){return spawnOrb(G,api,x,y,5,{r:35,catalyst:true,life:13});}
function invoke(G,api){
 const b=G.evo.boss,e=G.evo;
 // Supply telegraphed elemental material, not a free victory. Anchors move with phenomena.
 const weakness=b.weakColor,partner=Number(Object.keys(E.recipes).find(k=>k.split(':').map(Number).includes(weakness)).split(':').map(Number).find(c=>c!==weakness));
 const formations=b.phase===2?[[465,260,weakness],[1125,275,partner],[800,800,weakness],[500,690,partner],[350,480,weakness],[350,680,partner],[1240,640,5]]:[[345,310,3],[345,485,4],[345,655,5],[1220,340,0],[1220,510,1]];
 for(const [x,y,c] of formations)spawnOrb(G,api,x,y,c,{summon:true,life:13,r:42});
 if(b.phase===3)spawnCatalyst(G,api,345,770);
 emit(G,{t:'invocation',phase:b.phase});b.nextSummon=G.tick+480;
}
function enterPhase(G,n,api){
 const b=G.evo.boss;
 Object.assign(b,{phase:n,hp:[0,3,2,1][n],max:[0,3,2,1][n],pattern:0,stage:'shield',attackAt:G.tick+240,warning:false,openUntil:0,openedAt:0,finalReady:false,finalAt:0,nextSummon:0});
 b.weakColor=(G.seed+n*2)%6;emit(G,{t:'titanPhase',phase:n});
 if(n>=2)invoke(G,api);
 if(n===3)E.charge(G,35);
}
function pulse(G,api){
 const b=G.evo.boss;b.warning=false;b.stage='exposed';b.openedAt=G.tick;b.openUntil=G.tick+(b.phase===1?165:210);b.pattern++;
 const horizontal=b.pattern%2===0;
 for(const o of G.orbs){
  if(o.dead)continue;const dx=o.x-b.x,dy=o.y-b.y,d=Math.hypot(dx,dy)||1;
  if(b.phase===1&&d<640){o.vx+=dx/d*215;o.vy+=dy/d*215;}
  if(b.phase===2){const sign=horizontal?Math.sign(dx||1):Math.sign(dy||1);if(horizontal)o.vx+=sign*180;else o.vy+=sign*180;}
  if(b.phase===3&&d<680){o.vx-=dx/d*160;o.vy-=dy/d*160;}
 }
 emit(G,{t:'titanPulse',x:b.x,y:b.y,pattern:b.phase===1?'radial':b.phase===2?(horizontal?'horizontal':'vertical'):'inward'});
}
function weakPoint(G){
 const b=G.evo.boss,slot=(b.pattern+b.weakColor)%4,angle=slot*Math.PI/2;
 b.weakX=b.x+Math.cos(angle)*70;b.weakY=b.y+Math.sin(angle)*70;
}
function damage(G,api){
 const b=G.evo.boss;
 b.hp--;G.evo.bossHits++;api.score(G,360);emit(G,{t:'titanHit',x:b.x,y:b.y,hp:b.hp,phase:b.phase});
 if(b.hp===0){
  if(b.phase<3)enterPhase(G,b.phase+1,api);
  else{b.defeated=true;api.score(G,4000);highlight(G,'titan');emit(G,{t:'titanVictory'});api.end(G,'victory');}
 }else{
  b.stage='shield';b.warning=false;b.openUntil=0;b.attackAt=G.tick+240;b.weakColor=(b.weakColor+2)%6;if(b.phase===2)invoke(G,api);
 }
}
function updateBoss(G,api){
 const e=G.evo,b=e.boss;
 if(G.tick===1080&&!b.phase)emit(G,{t:'titanWarning'});
 if(G.tick===1200&&!b.phase)enterPhase(G,1,api);
 if(!b.phase||b.defeated)return;
 weakPoint(G);
 if(b.phase>=2&&G.tick>=b.nextSummon)invoke(G,api);
 if(b.counterAt&&G.tick>=b.counterAt){
   b.counterAt=0;for(const o of G.orbs){const d=dist(o,b);if(d>0&&d<300){o.vx+=(o.x-b.x)/d*145;o.vy+=(o.y-b.y)/d*145;}}
   emit(G,{t:'titanCounter',x:b.x,y:b.y});
 }
 if(b.phase===3&&b.finalReady){
   if(G.tick>=b.finalAt&&b.stage!=='final'){b.stage='final';b.openUntil=G.tick+210;emit(G,{t:'titanFinal'});}
   if(b.stage==='final'&&G.tick>=b.openUntil){b.finalReady=false;b.stage='shield';b.attackAt=G.tick+180;}
   return;
 }
 if(b.stage==='exposed'&&G.tick>=b.openUntil){b.stage='shield';b.attackAt=G.tick+150;}
 if(b.stage==='shield'&&G.tick>=b.attackAt-120){b.stage='warning';b.warning=true;emit(G,{t:'titanAttackWarning',phase:b.phase,pattern:b.pattern+1});}
 if(b.stage==='warning'&&G.tick>=b.attackAt)pulse(G,api);
}
E.avoidCore=(G,o)=>{
 const b=G.evo.boss;if(!b.phase||b.defeated)return;
 const dx=o.x-b.x,dy=o.y-b.y,d=Math.hypot(dx,dy),min=b.r+o.r+18;
 if(d<min){const nx=d?dx/d:1,ny=d?dy/d:0;o.x=b.x+nx*min;o.y=b.y+ny*min;const dot=o.vx*nx+o.vy*ny;if(dot<0){o.vx-=2*dot*nx;o.vy-=2*dot*ny;}}
};
function recipeFor(a,b){
 if(!a||!b||(!a.hybrid&&!b.hybrid&&(a.catalyst||b.catalyst)))return null;
 if(!a.hybrid&&!b.hybrid){
   const r=E.recipes[key(a.color,b.color)];
   return r?{...r,level:1,elements:[a.color,b.color].sort((x,y)=>x-y),traits:[r.id],unstable:false}:null;
 }
 if((a.hybrid&&a.hybrid.level>=2)||(b.hybrid&&b.hybrid.level>=2))return null;
 const hs=[a,b].filter(o=>o.hybrid),all=[...new Set([...colors(a),...colors(b)])].sort((x,y)=>x-y),
       traits=[...new Set(hs.flatMap(o=>o.hybrid.traits))];
 const compatible=a.catalyst||b.catalyst||hs.length===2&&hs[0].hybrid.kind!==hs[1].hybrid.kind||
   colors(a).some(x=>colors(b).some(y=>E.recipes[key(x,y)]));
 const kind=compatible?(traits.includes('singularity')?'vortex':traits.includes('steam')?'nova':'lattice'):'unstable';
 return {id:kind,...E.advanced[kind],level:2,elements:all,traits,score:compatible?430:90,unstable:!compatible};
}
E.previewRecipe=recipeFor;
function makeHybrid(G,orbs,r,api){
 const [a,b]=orbs, x=(a.x+b.x)/2,y=(a.y+b.y)/2,e=G.evo;
 // Consume ingredients without the normal pop/combo reward (prevents double-scoring).
 for(const o of orbs)o.dead=true;
 const h=spawnOrb(G,api,x,y,r.elements[0]??0,{r:r.level===2?62:52,life:r.unstable?4.5:r.level===2?14:12,vx:(a.vx+b.vx)*.32,vy:(a.vy+b.vy)*.32,hybrid:{kind:r.id,level:r.level,elements:r.elements,traits:r.traits,unstable:r.unstable,charge:0,lastInteract:0}});
 if(!h)return null;
 e.fusions++;if(r.level===2)e.level2++;if(r.unstable)e.unstable++;discover(G,r.id);
 api.score(G,r.score);E.charge(G,r.level===2?34:19);
 emit(G,{t:'fusion',id:r.id,name:r.name,x,y,radius:r.radius,level:r.level,unstable:r.unstable});
 return h;
}
function discharge(G,h,api,why='tap',depth=0,visited=new Set()){
 if(!h||h.dead||!h.hybrid||visited.has(h.id)||depth>3)return 0;
 visited.add(h.id);h.dead=true;
 const e=G.evo,hy=h.hybrid,b=e.boss,active=E.active(G),r=hy.level===2?(E.advanced[hy.kind]?.radius||330):Object.values(E.recipes).find(x=>x.id===hy.kind)?.radius||235;
 let count=0,radius=r*(active?1.22:1)+Math.min(60,hy.charge*10);
 if(why==='expiry'){for(const o of G.orbs){const d=dist(h,o);if(!o.dead&&d>0&&d<radius){o.vx+=(o.x-h.x)/d*230;o.vy+=(o.y-h.y)/d*230;}}e.reactions++;emit(G,{t:'reaction',x:h.x,y:h.y,radius,kind:hy.kind,n:0,level:hy.level,why,active:false});return 1;}
 const targets=G.orbs.filter(o=>eligible(o)&&dist(h,o)<=radius).sort((a,b)=>dist(h,a)-dist(h,b)||a.id-b.id);
 for(const o of targets){
  if(o.hybrid){if(depth<3&&visited.size<4&&(active||hy.traits.includes('conductor')||hy.unstable))count+=discharge(G,o,api,'chain',depth+1,visited);}
  else if(!o.catalyst&&(colors(h).includes(o.color)||api.judge(G,o)==='ok')&&count<12){api.pop(G,o,{tap:false});count++;}
 }
 e.reactions++;if(active&&why!=='expiry'&&(count>=3||depth>0)){e.synergies++;highlight(G,'reaction',{count});}
 if(why!=='expiry'){api.score(G,Math.round((hy.level===2?200:100)+count*40));E.charge(G,Math.min(25,8+count*3));}
 emit(G,{t:'reaction',x:h.x,y:h.y,radius,kind:hy.kind,n:count,level:hy.level,why,active});
 // Final lock: timed fusion + Overdrive, in range. An actual secondary discharge opens the core.
 if(b.phase===3&&!b.finalReady&&why!=='expiry'&&hy.level===2&&active&&dist(h,b)<625){
  b.finalReady=true;b.stage='charge';b.warning=false;b.finalAt=G.tick+120;emit(G,{t:'titanFinalCharge'});highlight(G,'final-charge');
 }
 return count+1;
}
function updateHybrids(G,api){
 const hs=G.orbs.filter(o=>!o.dead&&o.hybrid);
 for(const h of hs){
   if(h.hybrid.unstable&&h.age>=h.life-DT*1.4){discharge(G,h,api,'expiry');continue;}
   if(G.tick-h.hybrid.lastInteract<60)continue;
   for(const z of hs){
    if(z.id<=h.id||z.dead||z.hybrid.kind===h.hybrid.kind||G.tick-z.hybrid.lastInteract<60||dist(h,z)>200)continue;
    h.hybrid.lastInteract=z.hybrid.lastInteract=G.tick;h.hybrid.charge=Math.min(6,h.hybrid.charge+1);z.hybrid.charge=Math.min(6,z.hybrid.charge+1);
    emit(G,{t:'hybridLink',x1:h.x,y1:h.y,x2:z.x,y2:z.y});break;
   }
 }
}
E.update=(G,api)=>{
 const e=G.evo;
 for(const [id,g] of Object.entries(e.gestures))if(G.tick-g.start>180)delete e.gestures[id];
 updateShift(G);
 if(e.until===G.tick)emit(G,{t:'overdrive',on:false});
 if(G.tick%660===300&&!G.orbs.some(o=>o.catalyst&&!o.dead))spawnCatalyst(G,api,G.tick%1320===300?325:1275,520);
 updateBoss(G,api);updateHybrids(G,api);
};
// Gestures: chronological sampled path, exact normalized coordinates, no repeated targets.
function findClosest(G,x,y){
 let best=null,bd=Infinity;for(const o of G.orbs){
  if(!eligible(o))continue;const d=Math.hypot(o.x-x,o.y-y)/(o.r+9);
  if(d<=1&&d<bd){best=o;bd=d;}
 }return best;
}
function collect(G,g,x,y){
 const dx=x-g.x,dy=y-g.y,len2=dx*dx+dy*dy;g.travel+=Math.sqrt(len2);
 if(!g.started){g.x=x;g.y=y;return;}
 const found=[];
 for(const o of G.orbs){
  if(!eligible(o)||g.ids.includes(o.id))continue;
  const f=len2?P.clamp(((o.x-g.x)*dx+(o.y-g.y)*dy)/len2,0,1):0;
  const d=Math.hypot(o.x-g.x-f*dx,o.y-g.y-f*dy);
  if(d<=o.r*.72+8)found.push({o,f,precision:Math.max(0,1-d/(o.r+8))});
 }
 found.sort((a,b)=>a.f-b.f||a.o.id-b.o.id);
 for(const {o,precision} of found){
  if(g.ids.length>=8)break;
  g.ids.push(o.id);g.anchors.push([o.x,o.y]);g.precisions.push(precision);
 }
 g.x=x;g.y=y;
 if(g.path.length<100&&(len2>=36||g.path.length<2))g.path.push([x,y]);
}
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function simple(poly){
 for(let i=0;i<poly.length;i++)for(let j=i+2;j<poly.length;j++){
  if(i===0&&j===poly.length-1)continue;
  const a=poly[i],b=poly[(i+1)%poly.length],c=poly[j],d=poly[(j+1)%poly.length];
  if(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0)return false;
 }return true;
}
const area=p=>Math.abs(p.reduce((s,v,i)=>s+v[0]*p[(i+1)%p.length][1]-v[1]*p[(i+1)%p.length][0],0))/2;
function inside(poly,o){
 let hit=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const a=poly[i],b=poly[j];if((a[1]>o.y)!==(b[1]>o.y)&&o.x<(b[0]-a[0])*(o.y-a[1])/(b[1]-a[1])+a[0])hit=!hit;
 }return hit;
}
function traceInfo(G,g,orbs,i){
 if(orbs.length<3||orbs.length!==g.ids.length)return null;
 const poly=g.anchors,first=orbs[0],last=orbs.at(-1),closed=Math.hypot(i.x-g.sx,i.y-g.sy)<Math.max(48,first.r+16);
 const endClose=Math.hypot(i.x-last.x,i.y-last.y)<=last.r+30;
 let direct=0;for(let j=1;j<poly.length;j++)direct+=Math.hypot(poly[j][0]-poly[j-1][0],poly[j][1]-poly[j-1][1]);
 if(closed)direct+=Math.hypot(poly[0][0]-poly.at(-1)[0],poly[0][1]-poly.at(-1)[1]);
 const precision=g.precisions.reduce((a,b)=>a+b,0)/g.precisions.length;
 if(precision<.38||g.travel>direct*1.65+80||(!closed&&!endClose))return null;
 const mono=orbs.every(o=>!o.hybrid&&!o.catalyst&&o.color===first.color);
 const elemental=orbs.slice(1).every((o,j)=>colors(o).some(c=>colors(orbs[j]).some(k=>k===c||E.recipes[key(c,k)])));
 const hybrid=orbs.some(o=>o.hybrid);
 if(closed&&(!simple(poly)||area(poly)<11000))return null;
 if(!closed&&!mono&&!elemental)return null;
 return {kind:closed?(hybrid?'resonant':'containment'):(mono?'mono':'elemental'),closed,mono,precision,poly};
}
E.previewTrace=(G,g)=>{const orbs=g.ids.map(id=>G.orbs.find(o=>o.id===id)).filter(eligible);return traceInfo(G,g,orbs,{x:g.x,y:g.y});};
function performTrace(G,g,orbs,info,api){
 const e=G.evo,b=e.boss,active=E.active(G),captured=info.closed?G.orbs.filter(o=>eligible(o)&&!g.ids.includes(o.id)&&inside(info.poly,o)):[],
       liveHybrids=orbs.filter(o=>o.hybrid);
 for(const o of orbs){if(o.hybrid)continue;if(o.catalyst)o.dead=true;else api.pop(G,o,{tap:false});}
 for(const o of captured){if(o.hybrid)liveHybrids.push(o);else if(!o.catalyst&&(api.judge(G,o)==='ok'||info.kind==='resonant'))api.pop(G,o,{tap:false});}
 for(const o of liveHybrids)discharge(G,o,api,'circuit');
 const n=captured.filter(o=>o.dead).length;e.traces++;e.circuits[info.kind]++;e.precisionTotal+=info.precision;
 api.score(G,Math.round((orbs.length*65+n*70+(info.closed?130:0))*(1+info.precision*.55)));
 E.charge(G,Math.min(36,orbs.length*5+n*3));
 if(info.closed&&(n>=1||info.kind==='resonant'))highlight(G,'trace',{kind:info.kind,n});
 if(info.closed&&active&&liveHybrids.length){e.synergies++;highlight(G,'synergy',{kind:info.kind,n});}
 emit(G,{t:'trace',kind:info.kind,points:info.poly,closed:info.closed,same:info.mono,n:orbs.length,captured:n,precision:Math.round(info.precision*100),x:g.x,y:g.y});
 if(b.phase===2&&info.closed&&b.stage==='exposed'){
   const weak=[...orbs,...captured].some(o=>colors(o).includes(b.weakColor));
   const valid=b.hp===2?(inside(info.poly,b)||n>0)&&weak:liveHybrids.some(o=>colors(o).includes(b.weakColor));
   if(valid)damage(G,api);else emit(G,{t:'titanBlocked',x:b.x,y:b.y});
 }
}
function perform(G,g,i,api){
 const e=G.evo,b=e.boss,orbs=g.ids.map(id=>G.orbs.find(o=>o.id===id)).filter(eligible);
 const short=g.travel<35&&G.tick-g.start<=75;
 if(short){
   if(b.phase&&!b.defeated&&Math.hypot(i.x-b.x,i.y-b.y)<=b.r+14){
    G.st.taps++;
    const open=b.phase===1&&b.stage==='exposed'||b.phase===3&&b.stage==='final';
    if(open&&Math.hypot(i.x-b.weakX,i.y-b.weakY)<33){e.bossTapHits++;damage(G,api);E.charge(G,12);}
    else {emit(G,{t:'titanBlocked',x:i.x,y:i.y});if(!b.counterAt&&!b.finalReady){b.counterAt=G.tick+60;emit(G,{t:'titanCounterWarning',x:b.x,y:b.y});}}
    return;
   }
   const o=findClosest(G,i.x,i.y);
   if(o&&o.hybrid){G.st.taps++;e.directReactions++;discharge(G,o,api);return;}
   if(o&&o.catalyst){G.st.taps++;emit(G,{t:'gestureFail',x:i.x,y:i.y});return;}
   api.tap(G,{...i,k:'d'});return;
 }
 G.st.taps++;
 if(!g.started||G.tick-g.start>180||orbs.length!==g.ids.length){emit(G,{t:'gestureFail',x:i.x,y:i.y});return;}
 if(orbs.length===2){
   const r=recipeFor(orbs[0],orbs[1]),last=orbs[1];
   const direct=Math.hypot(g.anchors[1][0]-g.anchors[0][0],g.anchors[1][1]-g.anchors[0][1]);
   if(r&&Math.hypot(i.x-last.x,i.y-last.y)<=last.r+26&&g.travel<=direct*1.6+65){makeHybrid(G,orbs,r,api);return;}
 }
 const info=traceInfo(G,g,orbs,i);
 if(info){performTrace(G,g,orbs,info,api);return;}
 emit(G,{t:'gestureFail',x:i.x,y:i.y});
}
E.input=(G,i,api)=>{
 const gs=G.evo.gestures;
 if(i.k==='d'){
   if(gs[i.id]||Object.keys(gs).length>=3)return;
   const o=findClosest(G,i.x,i.y);
   gs[i.id]={sx:i.x,sy:i.y,x:i.x,y:i.y,start:G.tick,travel:0,started:!!o,ids:o?[o.id]:[],anchors:o?[[o.x,o.y]]:[],precisions:o?[Math.max(0,1-Math.hypot(i.x-o.x,i.y-o.y)/(o.r+8))]:[],path:[[i.x,i.y]]};
 }else if(i.k==='c')delete gs[i.id];
 else if(gs[i.id]){const g=gs[i.id];collect(G,g,i.x,i.y);if(i.k==='u'){delete gs[i.id];perform(G,g,i,api);}}
};
})(typeof window!=='undefined'?window:globalThis);
