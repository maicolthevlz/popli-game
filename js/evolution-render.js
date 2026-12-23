/* Prism arena renderer: pure projection from simulation state, never modifies it. */
(function(root){
'use strict';
const P=root.P,E=P.evolution,R=P.evoRender={},TAU=Math.PI*2;
const ring=(c,x,y,r,col,w=3,start=0,end=TAU)=>{c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.arc(x,y,r,start,end);c.stroke();};
const disk=(c,x,y,r,col)=>{c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,TAU);c.fill();};
const polygon=(c,pts,fill,stroke,w=1)=>{c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke();}};
// Etiqueta impresa: papel con borde de tinta y sombra dura, como un sello pegado sobre la arena.
function label(c,x,y,text,color='#221d33',size=21){c.font='900 '+size+'px '+P.DISPLAY_FONT;c.textAlign='center';c.textBaseline='middle';const m=c.measureText(text).width,bx=x-m/2-10,by=y-size*.72,bw=m+20,bh=size*1.44;c.fillStyle='#221d33';c.fillRect(bx+3,by+3,bw,bh);c.fillStyle='#f3ead6';c.fillRect(bx,by,bw,bh);c.strokeStyle='#221d33';c.lineWidth=2;c.strokeRect(bx,by,bw,bh);c.fillStyle=color;c.fillText(text,x,y+1);}
function arrow(c,x,y,angle,color){c.save();c.translate(x,y);c.rotate(angle);c.beginPath();c.moveTo(-20,0);c.lineTo(15,0);c.lineTo(3,-10);c.moveTo(15,0);c.lineTo(3,10);c.strokeStyle=color;c.lineWidth=3;c.stroke();c.restore();}
R.field=function(c,G,t){
 const e=G.evo;if(e?.version!==2)return;const kind=e.shift==='warning'?e.nextShift:e.shift,f=e.field;if(!f||kind==='normal')return;
 c.save();c.globalAlpha=e.shift==='warning'?.38:.9;c.setLineDash(e.shift==='warning'?[12,13]:[]);
 if(kind==='lateral'||kind==='inverted'){for(let x=100;x<P.W;x+=200)for(const y of [170,745])arrow(c,x,y,kind==='lateral'?Math.PI:-Math.PI/2,'#e2580faa');}
 else if(kind==='portals'){
  for(const [x,y,col,name] of [[f.ax,f.ay,'#1f6fd1','A'],[f.bx,f.by,'#6b3fb0','B']]){
    disk(c,x,y,f.portalR,'#090c23c9');ring(c,x,y,f.portalR,col,6);ring(c,x,y,f.portalR+13,col,2,t*.5,t*.5+Math.PI*1.35);
    label(c,x,y,name,col,27);
  }c.strokeStyle='#6b3fb055';c.lineWidth=2;c.setLineDash([13,20]);c.beginPath();c.moveTo(f.ax,f.ay);c.lineTo(f.bx,f.by);c.stroke();
 }else if(kind==='temporal'){
   for(const [x,y,col,name] of [[f.ax,f.ay,'#1f6fd1','LENTO'],[f.bx,f.by,'#e2580f','RÁPIDO']]){
     disk(c,x,y,f.r,col+'16');ring(c,x,y,f.r,col+'b3',3);for(let i=0;i<12;i++)ring(c,x,y,f.r-12,col+'8c',3,i*TAU/12,i*TAU/12+.065);label(c,x,y-f.r+26,name,col);
   }
 }else{
   const col=kind==='singularity'?'#6b3fb0':'#e2580f';
   disk(c,f.x,f.y,f.r,col+'12');ring(c,f.x,f.y,f.r,col+'88',3);ring(c,f.x,f.y,f.r+90,col+'55',2);
   if(kind==='singularity'){disk(c,f.x,f.y,28,'#03030e');ring(c,f.x,f.y,38,col,5);for(let j=0;j<4;j++)ring(c,f.x,f.y,57+j*25,col+'9a',3,t*.8+j*.8,t*.8+j*.8+1.4);}
   else for(let j=0;j<8;j++){const a=j*TAU/8;arrow(c,f.x+Math.cos(a)*f.r*.75,f.y+Math.sin(a)*f.r*.75,a+Math.PI,col);}
   label(c,f.x,f.y-f.r+24,kind==='singularity'?'ATRAE':'METAL ATRAÍDO',col);
 }
 c.restore();
};
R.foreground=function(c,G,t){
 const e=G.evo;if(e?.version!==2)return;
 const b=e.boss;c.save();
 if(E.active(G)){ring(c,800,480,375,'#0d8a5818',4);c.strokeStyle='#0d8a58a3';c.lineWidth=5;c.setLineDash([28,10]);c.strokeRect(16,116,P.W-32,P.H-132);c.setLineDash([]);}
 // Hybrids are distinct, selectable physical objects; perimeter shows their field and life.
 for(const o of G.orbs){
   if(o.hybrid?.traits.includes('singularity')){ring(c,o.x,o.y,300,'#6b3fb036',2);for(let j=0;j<3;j++)ring(c,o.x,o.y,o.r*1.52+j*12,'#6b3fb08a',2,t*.4+j*2,t*.4+j*2+1.2);}
   if(o.hybrid?.traits.includes('steam'))ring(c,o.x,o.y,210,'#1f6fd136',2);
   if(o.hybrid)label(c,o.x,o.y+o.r+25,(E.advanced[o.hybrid.kind]?.name||Object.values(E.recipes).find(z=>z.id===o.hybrid.kind)?.name||'HÍBRIDO'),o.hybrid.unstable?'#e2580f':'#221d33',17);
   if(o.catalyst)label(c,o.x,o.y+o.r+20,'CATALIZADOR','#c48000',16);
 }
 if(b.phase&&!b.defeated){
  const exposed=['exposed','final'].includes(b.stage),weak=P.colorHex(b.weakColor),shell=b.phase===3?'#fff0bb':b.phase===2?weak:'#6b3fb0';
  if(b.warning){
   const f=P.clamp(1-(b.attackAt-G.tick)/120,0,1);
   if(b.phase===2){c.fillStyle='#e2580f26';if((b.pattern+1)%2===0)c.fillRect(20,b.y-80,P.W-40,160);else c.fillRect(b.x-92,120,184,P.H-140);}
   ring(c,b.x,b.y,150+f*440,'#e2580fbb',4);
  }
  if(b.counterAt){ring(c,b.x,b.y,300,'#d92e3cb0',3);}
  c.translate(b.x,b.y);
  // Three nested polygonal shells with independent silhouettes; openings are readable without animation.
  const spin=(P.settings.motion&&!P.reducedMotion)?t*.16:0;
  const core=Array.from({length:8},(_,i)=>[Math.cos(i*TAU/8+Math.PI/8)*98,Math.sin(i*TAU/8+Math.PI/8)*98]);
  polygon(c,core,'#0a0c1d','#d2d3f1',3);
  for(let j=0;j<8;j++){
   const a=j*TAU/8+spin,sz=exposed?116:90,out=exposed?156:132;
   polygon(c,[[Math.cos(a-.25)*sz,Math.sin(a-.25)*sz],[Math.cos(a-.17)*out,Math.sin(a-.17)*out],[Math.cos(a+.17)*out,Math.sin(a+.17)*out],[Math.cos(a+.25)*sz,Math.sin(a+.25)*sz]],j%2?'#30304c':'#494867',shell,2);
  }
  const g=c.createRadialGradient(-18,-20,5,0,0,79);g.addColorStop(0,exposed?'#f7fff0':shell);g.addColorStop(.33,exposed?'#8ddbbf':'#34355b');g.addColorStop(1,'#070914');disk(c,0,0,77,g);ring(c,0,0,77,shell,4);
  for(let i=0;i<b.max;i++){const a=-Math.PI/2+i*TAU/b.max;ring(c,0,0,109,i<b.hp?shell:'#333348',9,a+.08,a+TAU/b.max-.08);}
  label(c,0,0,b.stage==='final'?'FIN':b.phase===2?'⌬':b.phase===3?'III':'I',shell,31);
  if(exposed&&(b.phase===1||b.stage==='final')){const x=b.weakX-b.x,y=b.weakY-b.y;disk(c,x,y,31,'#111524');disk(c,x,y,23,weak);ring(c,x,y,32,'#f6fff0',4);ring(c,x,y,41,'#f6fff0b0',2);}
  if(b.stage==='charge')ring(c,0,0,148,'#c48000',7,-Math.PI/2,-Math.PI/2+TAU*P.clamp(1-(b.finalAt-G.tick)/120,0,1));
  c.translate(-b.x,-b.y);label(c,b.x,b.y-168,b.stage==='final'?'NÚCLEO EXPUESTO':b.warning?'PULSO INMINENTE':exposed?'VENTANA ABIERTA':'LEVIATÁN · ESCUDO',exposed?'#0d8a58':'#6b3fb0',20);
 }
 for(const g of Object.values(e.gestures)){
  if(!g.started)continue;
  const selected=g.ids.map(id=>G.orbs.find(o=>o.id===id)).filter(Boolean);
  const recipe=selected.length===2?E.previewRecipe(...selected):null,info=selected.length>=3?E.previewTrace(G,g):null;
  const good=recipe||info, col=recipe?.unstable?'#e2580f':good?'#0d8a58':'#6b3fb0';
  c.lineJoin='round';c.lineCap='round';c.beginPath();const path=g.path?.length?g.path:g.anchors;path.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.lineTo(g.x,g.y);c.strokeStyle='#080814b0';c.lineWidth=13;c.stroke();c.strokeStyle=col;c.lineWidth=4.5;c.stroke();
  if(info?.closed){polygon(c,info.poly,'#0d8a5820','#0d8a58a6',3);}
  for(let i=0;i<selected.length;i++){const o=selected[i];ring(c,o.x,o.y,o.r+10,col,4);label(c,o.x,o.y-o.r-15,String(i+1),col,15);}
  if(recipe||info)label(c,g.x,g.y-37,recipe?recipe.name+' · I'+(recipe.level===2?'I':''):info.kind.toUpperCase()+' '+Math.round(info.precision*100)+'%',col,19);
 }
 c.restore();
};
})(typeof window!=='undefined'?window:globalThis);
