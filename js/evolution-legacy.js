/* Evolution v1: deterministic signature gameplay. No DOM, audio or wall-clock access. */
(function(root) {
  'use strict';
  const P=root.P, E=P.evolutionLegacy={};
  E.elements=['Fuego','Hielo','Cristal','Electricidad','Gravedad','Metal'];
  E.recipes=Object.freeze({
    '0:1':{id:'steam',name:'VAPOR',radius:230,score:350},
    '3:5':{id:'conductor',name:'CONDUCTOR',radius:330,score:450},
    '3:4':{id:'singularity',name:'SINGULARIDAD',radius:390,score:450},
    '2:3':{id:'resonance',name:'RESONANCIA',radius:290,score:400}
  });
  const emit=(G,e)=>{if(G.wantEvents)G.events.push(e);};
  E.init=G=>{G.evo={charge:0,until:0,shift:'normal',gestures:Object.create(null),discoveries:[],fusions:0,traces:0,bossHits:0,perfectMoments:[],boss:{phase:0,hp:0,max:0,x:800,y:485,r:100,weakX:800,weakY:485,attackAt:0,warning:false,defeated:false}};};
  E.active=G=>!!G.evo && G.evo.until>G.tick;
  E.charge=(G,n)=>{
    if(!G.evo||E.active(G))return;
    const e=G.evo;e.charge=Math.min(100,e.charge+n);
    if(e.charge===100){e.charge=0;e.until=G.tick+480;emit(G,{t:'overdrive',on:true});}
  };
  function phase(G,n) {
    const b=G.evo.boss;b.phase=n;b.hp=b.max=[0,6,3,5][n];b.attackAt=G.tick+480;b.warning=false;
    emit(G,{t:'titanPhase',phase:n});
  }
  function damage(G,n,api) {
    const b=G.evo.boss;if(!b.phase||b.defeated)return;
    b.hp=Math.max(0,b.hp-n);emit(G,{t:'titanHit',x:b.x,y:b.y,phase:b.phase,hp:b.hp});
    if(b.hp>0)return;
    if(b.phase<3)phase(G,b.phase+1);
    else {b.defeated=true;api.score(G,2500);G.evo.perfectMoments.push({tick:G.tick,type:'titan'});emit(G,{t:'titanVictory'});api.end(G,'victory');}
  }
  E.update=(G,api)=>{
    const e=G.evo,b=e.boss;
    for(const [id,g] of Object.entries(e.gestures))if(G.tick-g.start>150)delete e.gestures[id];
    // A 2 s warning, then 6 s directional gravity; repeats every 24 s after first warning.
    const cycle=G.tick%1440;
    const shift=cycle>=600&&cycle<720?'warning':cycle>=720&&cycle<1080?'lateral':'normal';
    if(shift!==e.shift){e.shift=shift;emit(G,{t:'shift',state:shift});}
    if(e.until===G.tick)emit(G,{t:'overdrive',on:false});
    if(G.tick===1080&&!b.phase)emit(G,{t:'titanWarning'});
    if(G.tick===1200&&!b.phase)phase(G,1);
    if(!b.phase||b.defeated)return;
    const a=Math.floor((G.tick%180)/45)*Math.PI/2;
    b.weakX=b.x+Math.cos(a)*72;b.weakY=b.y+Math.sin(a)*72;
    if(G.tick>=b.attackAt-120&&!b.warning){b.warning=true;emit(G,{t:'titanAttackWarning'});}
    if(G.tick>=b.attackAt){
      b.warning=false;b.attackAt=G.tick+480;
      for(const o of G.orbs){const dx=o.x-b.x,dy=o.y-b.y,d=Math.hypot(dx,dy)||1;if(d<600){o.vx+=dx/d*260;o.vy+=dy/d*260;}}
      emit(G,{t:'titanPulse',x:b.x,y:b.y});
    }
  };
  E.avoidCore=(G,o)=>{
    const b=G.evo&&G.evo.boss;if(!b||!b.phase||b.defeated)return;
    const dx=o.x-b.x,dy=o.y-b.y,d=Math.hypot(dx,dy),min=b.r+o.r+24;
    if(d<min){const nx=d?dx/d:1,ny=d?dy/d:0;o.x=b.x+nx*min;o.y=b.y+ny*min;const dot=o.vx*nx+o.vy*ny;if(dot<0){o.vx-=2*dot*nx;o.vy-=2*dot*ny;}}
  };
  const eligible=o=>o&&!o.dead&&['normal','fast','ghost','mutant','prism','mini','golden','diamond','splitter'].includes(o.type)&&(o.type!=='ghost'||o.vis>=.35);
  function collect(G,g,x,y){
    const dx=x-g.x,dy=y-g.y,len2=dx*dx+dy*dy;
    g.travel+=Math.sqrt(len2);
    const found=[];
    for(const o of G.orbs){
      if(!eligible(o)||g.ids.includes(o.id))continue;
      const f=len2?P.clamp(((o.x-g.x)*dx+(o.y-g.y)*dy)/len2,0,1):0;
      if(Math.hypot(o.x-(g.x+f*dx),o.y-(g.y+f*dy))<=o.r+10) found.push({o,f});
    }
    found.sort((a,b)=>a.f-b.f||a.o.id-b.o.id);
    for(const {o} of found)if(g.ids.length<8)g.ids.push(o.id);
    g.x=x;g.y=y;
  }
  function perform(G,g,i,api){
    const e=G.evo,b=e.boss,orbs=g.ids.map(id=>G.orbs.find(o=>o.id===id)).filter(eligible);
    if(g.travel<35&&G.tick-g.start<=75){
      if(b.phase&&!b.defeated&&Math.hypot(i.x-b.x,i.y-b.y)<=b.r+12){
        G.st.taps++;
        if(b.phase===1||(b.phase===3&&Math.hypot(i.x-b.weakX,i.y-b.weakY)<34)){
          e.bossHits++;api.score(G,180);E.charge(G,7);damage(G,1,api);
        } else emit(G,{t:'titanBlocked',x:i.x,y:i.y});
        return;
      }
      api.tap(G,{...i,k:'d'}); return;
    }
    if(G.tick-g.start>150)return;
    const key=orbs.length===2?orbs.map(o=>o.color).sort((a,b)=>a-b).join(':'):'';
    const recipe=E.recipes[key];
    if(recipe){
      const [a,z]=orbs,x=(a.x+z.x)/2,y=(a.y+z.y)/2;
      G.st.taps++; for(const o of orbs)api.pop(G,o,{tap:false});
      e.fusions++; if(!e.discoveries.includes(recipe.id))e.discoveries.push(recipe.id);
      api.score(G,recipe.score);E.charge(G,24);
      // Each reaction alters actual state: vapor slows, conductor chains, singularity attracts, resonance repels/clears.
      for(const o of G.orbs){
        const dx=o.x-x,dy=o.y-y,d=Math.hypot(dx,dy)||1;if(o.dead||d>recipe.radius)continue;
        if(recipe.id==='steam'){o.vx*=.45;o.vy*=.45;o.life+=.65;}
        else if(recipe.id==='singularity'){o.vx-=dx/d*220;o.vy-=dy/d*220;}
        else if(eligible(o)&&api.judge(G,o)==='ok')api.pop(G,o,{tap:false});
        else if(recipe.id==='resonance'){o.vx+=dx/d*160;o.vy+=dy/d*160;}
      }
      emit(G,{t:'fusion',id:recipe.id,name:recipe.name,x,y,radius:recipe.radius});
      if(b.phase===2)damage(G,1,api);return;
    }
    if(orbs.length>=3){
      G.st.taps++;const pts=orbs.length*120, same=orbs.every(o=>o.color===orbs[0].color),closed=orbs.length>=3&&Math.hypot(i.x-g.sx,i.y-g.sy)<65;
      const polygon=orbs.map(o=>[o.x,o.y]);
      for(const o of orbs)api.pop(G,o,{tap:false});
      if(closed) for(const o of G.orbs){if(!eligible(o)||api.judge(G,o)!=='ok')continue;let inside=false;for(let a=0,z=polygon.length-1;a<polygon.length;z=a++){const [ax,ay]=polygon[a],[zx,zy]=polygon[z];if((ay>o.y)!==(zy>o.y)&&o.x<(zx-ax)*(o.y-ay)/(zy-ay)+ax)inside=!inside;}if(inside)api.pop(G,o,{tap:false});}
      e.traces++;api.score(G,pts*(closed?2:1)+(same?400:0));E.charge(G,orbs.length*9);if((closed||orbs.length>=5)&&e.perfectMoments.length<100)e.perfectMoments.push({tick:G.tick,type:'trace'});
      emit(G,{t:'trace',points:polygon,closed,same,n:orbs.length,x:i.x,y:i.y});
      if(b.phase===2)damage(G,1,api);return;
    }
    G.st.taps++;emit(G,{t:'gestureFail',x:i.x,y:i.y});
  }
  E.input=(G,i,api)=>{
    const gs=G.evo.gestures;
    if(i.k==='d'){if(Object.keys(gs).length>=3)return;const g=gs[i.id]={sx:i.x,sy:i.y,x:i.x,y:i.y,start:G.tick,travel:0,ids:[]};collect(G,g,i.x,i.y);}
    else if(i.k==='c'){delete gs[i.id];}
    else if(gs[i.id]){
      const g=gs[i.id];collect(G,g,i.x,i.y);
      if(i.k==='u'){delete gs[i.id];perform(G,g,i,api);}
    }
  };
})(typeof window!=='undefined'?window:globalThis);
