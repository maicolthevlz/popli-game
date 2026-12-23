/* POPLI materiales: 13 acabados coleccionables, todos impresos (tinta, vidriera, linograbado...), (solo cosméticos) + overlays por tipo de bolita. */
(function (root) {
  'use strict';
  const P = (root.P = root.P || {});
  const { hex2rgb, rgba, mix } = P;
  const WHITE = [255, 255, 255], INK = [6, 8, 16], PINK = [255, 210, 255], NO_DASH = [], NO_OPTS = Object.freeze({});
  const lt = (c, k) => mix(c, WHITE, k), dk = (c, k) => mix(c, INK, k);
  // Per-frame colour work is cached: one rgb array per hex (shared, never mutated) and, per rgb
  // array, the fixed-alpha style strings that drawOrb/dynamic() would otherwise rebuild every frame.
  const RGB = new Map(), STYLE = new WeakMap();
  function rgbOf(hex) { let c = RGB.get(hex); if (!c) RGB.set(hex, (c = hex2rgb(hex))); return c; }
  function styles(c) {
    let s = STYLE.get(c);
    if (!s) STYLE.set(c, (s = { rail: rgba(c, .84), solid: rgba(c, 1), link: rgba(c, 0.9), clear: rgba(c, 0), halo: new Map(), tiles: {},
      jelly: rgba(lt(c, .85), .35), rubber: rgba(dk(c, .4), .6), ceramic: rgba(lt(c, .94), .5), magma: lt(c, .78),
      galaxy: rgba(lt(c, .7), .62), neon: rgba(lt(c, .9), .96), energy: rgba(lt(c, .82), .8) }));
    return s;
  }

  // fx: parámetros de rotura. kind: shard|blob|drop|ember|star|bubble|spark
  P.MATERIALS = [
    { id: 'tinta',   name: 'Tinta',        unlock: 1,  desc: 'Un sello de risografía que revienta en manchas.', fx: { kind:'ink',n:11,sp:420,g:620,sz:16,life:.7,ring:1,sparks:0,drag:.93,stain:1 } },
    { id: 'glass',   name: 'Cristal',      unlock: 1,  desc: 'Se hace añicos que tintinean.',            fx: { kind:'shard',n:19,sp:640,g:1040,sz:15,life:.82,ring:1,sparks:7,drag:.987 } },
    { id: 'jelly',   name: 'Gelatina',     unlock: 1,  desc: 'Se aplasta y salpica.',                    fx: { kind:'blob',n:13,sp:350,g:540,sz:22,life:.88,ring:1,sparks:0,drag:.94 } },
    { id: 'bubble',  name: 'Burbuja',      unlock: 2,  desc: 'Revienta y sube en perlas.',               fx: { kind:'bubble',n:14,sp:235,g:-310,sz:18,life:1.1,ring:2,sparks:0,drag:.965 } },
    { id: 'neon',    name: 'Neón',         unlock: 3,  desc: 'Anillos de luz y chispas.',                fx: { kind:'spark',n:17,sp:730,g:0,sz:4,life:.48,ring:3,sparks:0,drag:.86 } },
    { id: 'rubber',  name: 'Goma',         unlock: 3,  desc: 'Rebota antes de soltarse.',                fx: { kind:'blob',n:9,sp:480,g:1500,sz:23,life:.9,ring:1,sparks:0,drag:.98,bounce:1 } },
    { id: 'water',   name: 'Agua',         unlock: 4,  desc: 'Gotas y ondas.',                           fx: { kind:'drop',n:20,sp:480,g:900,sz:11,life:.8,ring:3,sparks:0,drag:.97 } },
    { id: 'ceramic', name: 'Cerámica',     unlock: 5,  desc: 'Un chasquido seco y cascotes.',            fx: { kind:'shard',n:12,sp:410,g:1750,sz:26,life:.87,ring:0,sparks:0,dust:11,drag:.99 } },
    { id: 'magma',   name: 'Magma',        unlock: 6,  desc: 'Revienta en brasas.',                      fx: { kind:'ember',n:23,sp:460,g:-160,sz:12,life:1.15,ring:1,sparks:0,smoke:8,drag:.95 } },
    { id: 'metal',   name: 'Metal líquido',unlock: 7,  desc: 'Mercurio que se disgrega.',                fx: { kind:'drop',n:11,sp:570,g:1550,sz:20,life:.76,ring:1,sparks:4,drag:.99 } },
    { id: 'galaxy',  name: 'Galaxia',      unlock: 8,  desc: 'Se deshace en polvo de estrellas.',        fx: { kind:'star',n:24,sp:320,g:0,sz:9,life:1.3,ring:1,sparks:0,swirl:1,drag:.975 } },
    { id: 'energy',  name: 'Energía',      unlock: 9,  desc: 'Descarga y onda expansiva.',               fx: { kind:'spark',n:24,sp:890,g:0,sz:5,life:.53,ring:2,sparks:0,flash:1,drag:.91 } },
    { id: 'diamond', name: 'Diamante',     unlock: 10, desc: 'Destellos facetados.',                     fx: { kind:'shard',n:15,sp:800,g:710,sz:13,life:.96,ring:1,sparks:7,twinkle:1,drag:.99 } },
  ];
  P.MAT = {}; P.MATERIALS.forEach((m) => (P.MAT[m.id] = m));
  P.matUnlocked = (m, level) => !!P.settings.unlockAll || level >= m.unlock || !!(P.bank && P.bank.owns('mat', m.id));

  function rnd(seed, i) { const x = Math.sin(seed * 127.1 + i * 311.7) * 43758.5453; return x - Math.floor(x); }
  function grad(ctx, x0, y0, r0, x1, y1, r1, stops) { const g = ctx.createRadialGradient(x0, y0, r0, x1, y1, r1); for (const s of stops) g.addColorStop(s[0], s[1]); return g; }
  function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); }
  function glow(ctx, x, y, r, rgb, a) {
    const s = styles(rgb); let inner = s.halo.get(a); if (inner === undefined) s.halo.set(a, (inner = rgba(rgb, a)));
    const g = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 1.9); g.addColorStop(0, inner); g.addColorStop(1, s.clear);
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; circle(ctx, x, y, r * 1.9); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
  }
  function hilite(ctx, x, y, r, a, w, h) { ctx.save(); ctx.translate(x - r * 0.34, y - r * 0.4); ctx.rotate(-0.75); ctx.fillStyle = 'rgba(255,255,255,' + a + ')'; ctx.beginPath(); ctx.ellipse(0, 0, r * (w || 0.32), r * (h || 0.17), 0, 0, 6.2832); ctx.fill(); ctx.restore(); }

  // Each material has its own optical shell. The expensive static artwork is cached
  // by material/color/resolution; the inner motion and deformation remain live.
  const TAU=Math.PI*2, cache=new Map(), CACHE_MAX=96, CACHE_BYTES=8*1024*1024;
  let cacheBytes=0, cacheClock=0;
  const PROFILE={
    tinta:{elastic:.07,impact:.36,frequency:3.2,halo:0},
    glass:{elastic:.012,impact:.08,frequency:2,halo:0},jelly:{elastic:.095,impact:.34,frequency:5.4,halo:0},
    bubble:{elastic:.045,impact:.25,frequency:2.3,halo:0},neon:{elastic:.008,impact:.04,frequency:3,halo:0},
    rubber:{elastic:.072,impact:.32,frequency:3.7,halo:0},water:{elastic:.06,impact:.29,frequency:3.1,halo:0},
    ceramic:{elastic:.003,impact:.025,frequency:1,halo:0},magma:{elastic:.016,impact:.08,frequency:1.2,halo:0},
    metal:{elastic:.032,impact:.18,frequency:2,halo:0},galaxy:{elastic:.01,impact:.07,frequency:1.5,halo:0},
    energy:{elastic:.025,impact:.10,frequency:5,halo:0},diamond:{elastic:.002,impact:.02,frequency:1,halo:0}
  };
  P.MATERIAL_PROFILES=Object.freeze(PROFILE);
  function poly(ctx,pts,fill,stroke,width=1){ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}}
  function disk(ctx,x,y,r,fill){ctx.fillStyle=fill;circle(ctx,x,y,r);ctx.fill();}
  function arc(ctx,x,y,r,a,b,col,w){ctx.strokeStyle=col;ctx.lineWidth=w;ctx.beginPath();ctx.arc(x,y,r,a,b);ctx.stroke();}
  function clipDisk(ctx,x,y,r,fn){ctx.save();circle(ctx,x,y,r);ctx.clip();fn();ctx.restore();}
  function shell(ctx,x,y,r,c,stops){disk(ctx,x,y,r,grad(ctx,x-r*.34,y-r*.43,r*.04,x,y,r,stops.map(([p,k,a])=>[p,rgba(k>=0?lt(c,k):dk(c,-k),a??1)])));}
  function strip(ctx,x,y,r,c,stops){const g=ctx.createLinearGradient(x-r,y-r,x+r*.32,y+r);for(const [p,k,a] of stops)g.addColorStop(p,rgba(k>=0?lt(c,k):dk(c,-k),a??1));disk(ctx,x,y,r,g);}
  // Puntos de semitono: más grandes lejos de la luz (arriba a la izquierda), como una trama de imprenta.
  function halftone(ctx,x,y,r,col){
    ctx.fillStyle=col;const step=r*.2;
    for(let gy=-r;gy<=r;gy+=step)for(let gx=-r;gx<=r;gx+=step){
      const ox=gx+((Math.round(gy/step)&1)?step/2:0),d=((ox+r*.45)+(gy+r*.5))/(r*2.6);
      if(d<.42||ox*ox+gy*gy>r*r*.92)continue;const rad=step*.46*Math.min(1,(d-.42)*1.9);
      if(rad>.3){ctx.beginPath();ctx.arc(x+ox,y+gy,rad,0,6.2832);ctx.fill();}
    }
  }
  // Mundo impreso: sombra de tinta en el papel, contorno común y tonos planos por cara según la luz (arriba a la izquierda).
  const IR=P.INK_RGB||[34,29,51],PR=P.PAPER_RGB||[243,234,214];
  const di=(c,k)=>mix(c,IR,k),pl=(c,k)=>mix(c,PR,k);
  function ground(ctx,x,y,r){disk(ctx,x+r*.07,y+r*.09,r*.92,'rgba(34,29,51,.2)');}
  function outline(ctx,x,y,r,w){arc(ctx,x,y,r*.92,0,TAU,P.INK,r*(w||.08));}
  // Sombra teñida para los materiales translúcidos: la luz que los atraviesa sale del color del objeto.
  function tint(ctx,x,y,r,c,a){disk(ctx,x+r*.07,y+r*.09,r*.92,rgba(mix(c,IR,.25),a));}
  // Destello de papel con contorno de tinta.
  function sparkle(ctx,x,y,s){ctx.fillStyle=P.PAPER;star(ctx,x,y,s,4,.22);ctx.fill();ctx.strokeStyle=P.INK;ctx.lineWidth=Math.max(1,s*.12);ctx.lineJoin='round';ctx.stroke();ctx.lineJoin='miter';}
  function tone(c,ang,jit){const k=.5*Math.cos(ang+2.36)-.05+(jit||0);return rgba(k>=0?pl(c,k*.9):di(c,-k*.7),1);}
  const BASE={
    tinta(ctx,x,y,r,c){
      const ink=P.INK;
      // Sombra de segunda pasada: la misma tinta más oscura, corrida hacia abajo.
      disk(ctx,x+r*.06,y+r*.08,r*.94,rgba(dk(c,.5),.9));
      // Color corrido del contorno: el registro de la risografía nunca es perfecto.
      disk(ctx,x-r*.035,y-r*.03,r*.9,rgba(c,1));
      clipDisk(ctx,x-r*.035,y-r*.03,r*.9,()=>halftone(ctx,x-r*.035,y-r*.03,r*.9,rgba(dk(c,.42),.85)));
      // Brillo de papel sin imprimir.
      ctx.save();ctx.translate(x-r*.36,y-r*.4);ctx.rotate(-.6);ctx.fillStyle=P.PAPER;ctx.beginPath();ctx.ellipse(0,0,r*.24,r*.12,0,0,6.2832);ctx.fill();ctx.restore();
      disk(ctx,x-r*.1,y-r*.6,r*.05,P.PAPER);
      arc(ctx,x,y,r*.9,0,TAU,ink,r*.085);
    },
    // Cristal: canica de vidrio. Clara por dentro, el borde más saturado por el grosor del vidrio, una vena de
    // color retorcida en el centro (ojo de gato), la luz concentrada abajo y un brillo recto arriba.
    glass(ctx,x,y,r,c){
      tint(ctx,x,y,r,c,.3);disk(ctx,x,y,r*.92,rgba(pl(c,.6),1));
      clipDisk(ctx,x,y,r*.92,()=>{
        arc(ctx,x,y,r*.8,0,TAU,rgba(c,.6),r*.24);
        ctx.save();ctx.translate(x,y);ctx.rotate(-.5);ctx.beginPath();ctx.moveTo(-r*.62,r*.05);ctx.bezierCurveTo(-r*.2,-r*.38,r*.15,r*.12,r*.62,-r*.05);ctx.bezierCurveTo(r*.2,r*.32,-r*.15,-r*.08,-r*.62,r*.05);
        ctx.fillStyle=rgba(c,1);ctx.fill();ctx.strokeStyle=rgba(di(c,.45),1);ctx.lineWidth=r*.025;ctx.stroke();ctx.restore();
        ctx.save();ctx.translate(x+r*.36,y+r*.42);ctx.rotate(-.6);ctx.fillStyle='rgba(243,234,214,.9)';ctx.beginPath();ctx.ellipse(0,0,r*.22,r*.1,0,0,TAU);ctx.fill();ctx.restore();
        ctx.save();ctx.translate(x-r*.36,y-r*.48);ctx.rotate(-.6);ctx.fillStyle=P.PAPER;ctx.fillRect(-r*.2,-r*.06,r*.4,r*.12);ctx.fillRect(-r*.2,r*.1,r*.12,r*.06);ctx.restore();
      });
      outline(ctx,x,y,r);
      sparkle(ctx,x+r*.55,y-r*.55,r*.1);
    },
    // Gelatina: una esfera blanda y translúcida. El color se espesa abajo a la derecha, la luz la atraviesa y sale
    // por el borde opuesto, lleva burbujas atrapadas y proyecta una sombra de su propio color.
    jelly(ctx,x,y,r,c){
      tint(ctx,x,y,r,c,.38);disk(ctx,x,y,r*.92,rgba(c,.9));
      clipDisk(ctx,x,y,r*.92,()=>{
        disk(ctx,x+r*.24,y+r*.3,r*.62,rgba(di(c,.28),.55));
        disk(ctx,x-r*.22,y-r*.24,r*.5,rgba(pl(c,.38),.6));
        halftone(ctx,x,y,r*.92,rgba(di(c,.4),.3));
        ctx.lineCap='round';arc(ctx,x,y,r*.72,.25,1.35,rgba(pl(c,.55),.9),r*.08);ctx.lineCap='butt';
        for(const [bx,by,br] of [[.28,-.1,.06],[.1,.38,.045],[-.3,.3,.05],[.42,.18,.03],[-.05,.12,.03]]){disk(ctx,x+bx*r,y+by*r,br*r,'rgba(243,234,214,.9)');arc(ctx,x+bx*r,y+by*r,br*r,0,TAU,rgba(di(c,.35),.7),r*.012);}
      });
      ctx.save();ctx.translate(x-r*.34,y-r*.42);ctx.rotate(-.6);ctx.fillStyle=P.PAPER;ctx.beginPath();ctx.ellipse(0,0,r*.26,r*.13,0,0,TAU);ctx.fill();ctx.restore();
      disk(ctx,x-r*.08,y-r*.62,r*.05,P.PAPER);
      outline(ctx,x,y,r,.07);
    },
    // Burbuja de jabón: casi no tiene color. Solo una película pálida, un brillo tornasol por dentro del borde,
    // el reflejo de una ventana y un contorno fino del color en lugar de tinta negra.
    bubble(ctx,x,y,r,c){
      disk(ctx,x+r*.06,y+r*.08,r*.9,'rgba(34,29,51,.06)');
      disk(ctx,x,y,r*.92,rgba(pl(c,.6),.62));
      clipDisk(ctx,x,y,r*.92,()=>{
        arc(ctx,x,y,r*.83,2.4,5.6,rgba(c,.5),r*.12);
        arc(ctx,x,y,r*.83,5.6,8.7,'rgba(240,65,79,.3)',r*.12);
        arc(ctx,x,y,r*.74,4.2,6.4,'rgba(31,111,209,.28)',r*.05);
        ctx.lineCap='round';arc(ctx,x,y,r*.68,.5,2.1,'rgba(243,234,214,.95)',r*.05);ctx.lineCap='butt';
      });
      ctx.save();ctx.translate(x-r*.34,y-r*.38);ctx.rotate(-.35);ctx.fillStyle=P.PAPER;ctx.beginPath();ctx.moveTo(-r*.2,-r*.15);ctx.quadraticCurveTo(0,-r*.22,r*.2,-r*.15);ctx.lineTo(r*.17,r*.15);ctx.quadraticCurveTo(0,r*.1,-r*.17,r*.15);ctx.closePath();ctx.fill();
      ctx.strokeStyle=rgba(pl(c,.6),1);ctx.lineWidth=r*.035;ctx.beginPath();ctx.moveTo(0,-r*.2);ctx.lineTo(0,r*.13);ctx.moveTo(-r*.19,-r*.02);ctx.quadraticCurveTo(0,-r*.07,r*.19,-r*.02);ctx.stroke();ctx.restore();
      arc(ctx,x,y,r*.9,0,TAU,rgba(c,1),r*.07);arc(ctx,x,y,r*.94,0,TAU,rgba(di(c,.5),1),r*.025);
    },
    // Goma: pelota mate. Sin brillo de papel: la luz es una zona del mismo color más clara, la superficie tiene
    // grano y una costura de molde la rodea.
    rubber(ctx,x,y,r,c){
      ground(ctx,x,y,r);disk(ctx,x,y,r*.92,rgba(di(c,.32),1));
      clipDisk(ctx,x,y,r*.92,()=>{
        disk(ctx,x-r*.06,y-r*.08,r*.84,rgba(c,1));
        disk(ctx,x-r*.28,y-r*.32,r*.38,rgba(pl(c,.22),1));
        for(let i=0;i<110;i++){const a=i*2.399,d=r*.9*Math.sqrt(rnd(.37,i));disk(ctx,x+Math.cos(a)*d,y+Math.sin(a)*d,r*.013,rgba(di(c,.5),.5));}
        ctx.strokeStyle=rgba(di(c,.45),1);ctx.lineWidth=r*.03;ctx.beginPath();ctx.ellipse(x,y+r*.04,r*.98,r*.3,-.5,0,TAU);ctx.stroke();
      });
      outline(ctx,x,y,r,.085);
    },
    // Agua: una esfera de vidrio medio llena. Aire claro arriba, superficie con menisco, ondas grabadas,
    // burbujas que suben y el fondo más oscuro por la refracción.
    water(ctx,x,y,r,c){
      tint(ctx,x,y,r,c,.3);disk(ctx,x,y,r*.92,rgba(pl(c,.66),1));
      clipDisk(ctx,x,y,r*.92,()=>{
        const surf=k=>y-r*.18+Math.sin(k*.8)*r*.05;
        ctx.beginPath();ctx.moveTo(x-r,surf(0));for(let k=1;k<=16;k++)ctx.lineTo(x-r+k*r/8,surf(k));ctx.lineTo(x+r,y+r);ctx.lineTo(x-r,y+r);ctx.closePath();ctx.fillStyle=rgba(c,1);ctx.fill();
        disk(ctx,x+r*.12,y+r*1.05,r*.7,rgba(di(c,.3),1));
        for(let i=0;i<5;i++){const y0=y+r*(.05+i*.18);ctx.beginPath();for(let k=0;k<=16;k++){const xx=x-r+k*r/8,yy=y0+Math.sin(k*.75+i*.9)*r*.04;k?ctx.lineTo(xx,yy):ctx.moveTo(xx,yy);}ctx.strokeStyle=rgba(di(c,.22+i*.06),.8);ctx.lineWidth=r*(.025+i*.006);ctx.stroke();}
        ctx.beginPath();ctx.moveTo(x-r,surf(0));for(let k=1;k<=16;k++)ctx.lineTo(x-r+k*r/8,surf(k));ctx.strokeStyle=rgba(pl(c,.45),1);ctx.lineWidth=r*.07;ctx.stroke();ctx.strokeStyle=P.INK;ctx.lineWidth=r*.02;ctx.stroke();
        for(const [bx,by,br] of [[.18,.55,.07],[.3,.28,.05],[.22,.06,.035],[-.3,.62,.05],[-.22,.4,.03]]){disk(ctx,x+bx*r,y+by*r,br*r,rgba(pl(c,.8),1));arc(ctx,x+bx*r,y+by*r,br*r,0,TAU,P.INK,r*.014);}
      });
      ctx.fillStyle=P.PAPER;ctx.beginPath();ctx.moveTo(x-r*.42,y-r*.7);ctx.quadraticCurveTo(x-r*.66,y-r*.34,x-r*.44,y-r*.27);ctx.quadraticCurveTo(x-r*.22,y-r*.34,x-r*.42,y-r*.7);ctx.fill();
      ctx.lineCap='round';arc(ctx,x,y,r*.76,4.4,5.0,P.PAPER,r*.05);ctx.lineCap='butt';
      outline(ctx,x,y,r);
    },
    // Cerámica: azulejo esmaltado. Loza, roseta pintada a pincel, cenefa de puntos, una lasca que deja ver el
    // bizcocho sin esmaltar y un goterón de esmalte en el borde.
    ceramic(ctx,x,y,r,c){
      ground(ctx,x,y,r);disk(ctx,x,y,r*.92,'#faf4e6');
      clipDisk(ctx,x,y,r*.92,()=>{
        arc(ctx,x,y,r*.8,0,TAU,rgba(c,1),r*.1);
        for(let i=0;i<16;i++){const a=i*TAU/16;disk(ctx,x+Math.cos(a)*r*.62,y+Math.sin(a)*r*.62,r*.035,rgba(di(c,.3),1));}
        for(let i=0;i<6;i++){const a=i*TAU/6-.26;ctx.save();ctx.translate(x+Math.cos(a)*r*.29,y+Math.sin(a)*r*.29);ctx.rotate(a);
          ctx.beginPath();ctx.ellipse(0,0,r*.2,r*.105,0,0,TAU);ctx.fillStyle=rgba(c,1);ctx.fill();ctx.strokeStyle=rgba(di(c,.45),1);ctx.lineWidth=r*.022;ctx.stroke();
          ctx.beginPath();ctx.moveTo(-r*.12,0);ctx.lineTo(r*.12,0);ctx.strokeStyle='rgba(250,244,230,.8)';ctx.lineWidth=r*.02;ctx.stroke();ctx.restore();}
        for(let i=0;i<6;i++){const a=i*TAU/6+.26;disk(ctx,x+Math.cos(a)*r*.46,y+Math.sin(a)*r*.46,r*.04,rgba(c,1));}
        disk(ctx,x,y,r*.12,rgba(di(c,.35),1));disk(ctx,x,y,r*.045,'#faf4e6');
        // Goterón: el esmalte del color se escurrió hacia abajo al hornear.
        ctx.fillStyle=rgba(c,1);ctx.beginPath();ctx.moveTo(x-r*.12,y+r*.7);ctx.quadraticCurveTo(x-r*.1,y+r*.82,x-r*.06,y+r*.84);ctx.arc(x-r*.06,y+r*.84,r*.04,-1.4,1.9);ctx.quadraticCurveTo(x-r*.03,y+r*.8,x-r*.01,y+r*.7);ctx.fill();
        ctx.strokeStyle='rgba(34,29,51,.16)';ctx.lineWidth=r*.012;ctx.beginPath();ctx.moveTo(x+r*.2,y+r*.9);ctx.lineTo(x+r*.32,y+r*.55);ctx.lineTo(x+r*.62,y+r*.42);ctx.moveTo(x+r*.32,y+r*.55);ctx.lineTo(x+r*.5,y+r*.7);ctx.stroke();
        poly(ctx,[[x+Math.cos(-.5)*r*.95,y+Math.sin(-.5)*r*.95],[x+Math.cos(-.62)*r*.8,y+Math.sin(-.62)*r*.8],[x+Math.cos(-.78)*r*.78,y+Math.sin(-.78)*r*.78],[x+Math.cos(-.9)*r*.95,y+Math.sin(-.9)*r*.95]],'#d9b98d',rgba(IR,.7),r*.018);
        ctx.lineCap='round';arc(ctx,x,y,r*.86,3.75,4.35,'#fffdf7',r*.07);disk(ctx,x-r*.52,y-r*.5,r*.035,'#fffdf7');ctx.lineCap='butt';
      });
      outline(ctx,x,y,r);
    },
    // Magma: roca de lava. Costra casi negra partida por grietas que brillan; cada grieta es un trazo ancho del
    // color con un hilo caliente en medio, y por un par de agujeros asoma la lava fundida.
    magma(ctx,x,y,r,c){
      ground(ctx,x,y,r);const HOT=mix(c,[255,210,26],.62),ROCK=di(c,.78);disk(ctx,x,y,r*.92,rgba(ROCK,1));
      clipDisk(ctx,x,y,r*.92,()=>{
        disk(ctx,x-r*.2,y-r*.24,r*.5,rgba(di(c,.66),1));
        for(const [bx,by,br] of [[.3,.36,.16],[-.38,.2,.11],[.12,-.42,.09]]){disk(ctx,x+bx*r,y+by*r,br*r*1.5,rgba(c,1));disk(ctx,x+bx*r,y+by*r,br*r,rgba(HOT,1));disk(ctx,x+bx*r-br*r*.25,y+by*r-br*r*.25,br*r*.4,rgba(pl(HOT,.5),1));}
        const cracks=[[[-.95,-.1],[-.55,-.05],[-.38,.2],[-.1,.12],[.3,.36],[.55,.3],[.95,.5]],[[-.1,.12],[0,-.2],[.12,-.42],[.05,-.95]],[[.3,.36],[.25,.65],[.35,.95]],[[0,-.2],[.4,-.15],[.62,-.4],[.9,-.45]],[[-.38,.2],[-.45,.55],[-.7,.75]],[[-.55,-.05],[-.6,-.45],[-.35,-.8]]];
        ctx.lineJoin='round';ctx.lineCap='round';
        for(const [w,col] of [[.15,rgba(c,1)],[.06,rgba(HOT,1)],[.02,rgba(pl(HOT,.6),1)]]){ctx.strokeStyle=col;ctx.lineWidth=r*w;for(const cr of cracks){ctx.beginPath();cr.forEach(([px,py],i)=>{const jx=x+px*r+(i&&i<cr.length-1?(rnd(.9,i+cr.length)-.5)*r*.06:0),jy=y+py*r;i?ctx.lineTo(jx,jy):ctx.moveTo(jx,jy);});ctx.stroke();}}
        ctx.lineJoin='miter';ctx.lineCap='butt';
        for(let i=0;i<40;i++){const a=i*2.399,d=r*.9*Math.sqrt(rnd(.21,i));disk(ctx,x+Math.cos(a)*d,y+Math.sin(a)*d,r*.012,rgba(di(c,.4),.6));}
      });
      outline(ctx,x,y,r);
    },
    // Metal líquido: bola de cromo. Refleja el mundo: cielo claro arriba, un horizonte nítido algo por debajo del
    // centro, el suelo oscuro debajo y un rebote de luz en el borde inferior. Las bandas se curvan con la esfera.
    metal(ctx,x,y,r,c){
      const M=mix(c,[150,150,162],.4);
      ground(ctx,x,y,r);disk(ctx,x,y,r*.92,rgba(di(M,.72),1));
      clipDisk(ctx,x,y,r*.92,()=>{
        const band=(o,amp)=>{ctx.beginPath();ctx.moveTo(x-r,y+r);for(let k=0;k<=20;k++){const u=-1+k/10;ctx.lineTo(x+u*r,y+o*r-(1-u*u)*amp*r+Math.sin(u*7+o*9)*r*.025);}ctx.lineTo(x+r,y-r);ctx.lineTo(x-r,y-r);ctx.closePath();};
        band(.16,.22);ctx.fillStyle=rgba(pl(M,.2),1);ctx.fill();
        band(-.12,.18);ctx.fillStyle=rgba(pl(M,.5),1);ctx.fill();
        band(-.42,.12);ctx.fillStyle=rgba(pl(M,.78),1);ctx.fill();
        ctx.lineCap='round';arc(ctx,x,y,r*.8,.55,2.6,rgba(pl(M,.25),1),r*.1);arc(ctx,x,y,r*.84,.9,2.2,rgba(pl(M,.55),1),r*.035);
        halftone(ctx,x,y,r*.92,rgba(di(M,.85),.35));
        ctx.fillStyle=P.PAPER;ctx.save();ctx.translate(x-r*.3,y-r*.5);ctx.rotate(-.3);ctx.fillRect(-r*.17,-r*.06,r*.15,r*.11);ctx.fillRect(r*.02,-r*.06,r*.15,r*.11);ctx.restore();
        ctx.strokeStyle=P.PAPER;ctx.lineWidth=r*.035;ctx.beginPath();ctx.moveTo(x+r*.2,y+r*.1);ctx.lineTo(x+r*.58,y+r*.04);ctx.stroke();ctx.lineCap='butt';
      });
      outline(ctx,x,y,r);
      sparkle(ctx,x+r*.45,y-r*.55,r*.09);
    },
    // Galaxia: cianotipia. Nebulosa de trama, brazos en espiral hechos de puntos, estrellas de papel y un planeta con anillo.
    galaxy(ctx,x,y,r,c){
      ground(ctx,x,y,r);disk(ctx,x,y,r*.92,rgba(di(c,.64),1));
      clipDisk(ctx,x,y,r*.92,()=>{
        ctx.fillStyle=rgba(di(c,.35),.8);const st=r*.09;
        for(let gy=-r;gy<=r;gy+=st)for(let gx=-r;gx<=r;gx+=st){const n=.5+.5*Math.sin(gx/r*3.1+1)*Math.cos(gy/r*2.7-.4);if(n<.55)continue;ctx.beginPath();ctx.arc(x+gx,y+gy,st*.42*(n-.5)*2,0,TAU);ctx.fill();}
        for(let arm=0;arm<2;arm++)for(let i=0;i<70;i++){const t=i/70,a=t*4.4+arm*Math.PI+(rnd(.3,i+arm*70)-.5)*.35,d=r*(.08+.86*t)+(rnd(.7,i)-.5)*r*.08;
          disk(ctx,x+Math.cos(a)*d,y+Math.sin(a)*d,r*(.07*(1-t)+.018),rgba(pl(c,.3+.45*(1-t)),1));}
        disk(ctx,x,y,r*.15,rgba(pl(c,.7),1));disk(ctx,x,y,r*.06,P.PAPER);
        ctx.fillStyle=P.PAPER;for(const [sx,sy,ss] of [[-.5,-.42,.1],[.46,-.5,.07],[-.3,.56,.05],[.08,-.7,.045],[.62,-.1,.04]]){star(ctx,x+sx*r,y+sy*r,r*ss,4,.3);ctx.fill();}
        for(let i=0;i<14;i++)disk(ctx,x+(rnd(.11,i)-.5)*r*1.7,y+(rnd(.19,i)-.5)*r*1.7,r*.012,P.PAPER);
        disk(ctx,x+r*.5,y+r*.42,r*.085,rgba(pl(c,.5),1));ctx.strokeStyle=P.PAPER;ctx.lineWidth=r*.02;ctx.beginPath();ctx.ellipse(x+r*.5,y+r*.42,r*.16,r*.05,-.35,0,TAU);ctx.stroke();
      });
      outline(ctx,x,y,r);
    },
    // Neón: una esfera de gas encendido. El brillo se imprime por planchas: del color pleno en el borde al papel en
    // el núcleo, corrido hacia la luz; el cristal deja un reflejo y por fuera late un halo (capa viva).
    neon(ctx,x,y,r,c){
      ground(ctx,x,y,r);disk(ctx,x,y,r*.92,rgba(di(c,.42),1));
      clipDisk(ctx,x,y,r*.92,()=>{
        disk(ctx,x-r*.03,y-r*.03,r*.8,rgba(c,1));
        disk(ctx,x-r*.07,y-r*.08,r*.58,rgba(pl(c,.38),1));
        disk(ctx,x-r*.1,y-r*.12,r*.36,rgba(pl(c,.72),1));
        disk(ctx,x-r*.12,y-r*.14,r*.15,P.PAPER);
        halftone(ctx,x,y,r*.92,rgba(di(c,.5),.5));
      });
      ctx.lineCap='round';arc(ctx,x,y,r*.8,3.55,4.25,'rgba(243,234,214,.85)',r*.05);ctx.lineCap='butt';
      outline(ctx,x,y,r);
    },
    // Energía: viñeta de cómic. Rayos alternos, trama Ben-Day en la sombra, un rayo dentro de un estallido
    // y líneas de velocidad de tinta en el borde.
    energy(ctx,x,y,r,c){
      ground(ctx,x,y,r);disk(ctx,x,y,r*.92,rgba(c,1));
      clipDisk(ctx,x,y,r*.92,()=>{
        for(let i=0;i<14;i+=2){const a0=i*TAU/14,a1=(i+1)*TAU/14;poly(ctx,[[x,y],[x+Math.cos(a0)*r*1.2,y+Math.sin(a0)*r*1.2],[x+Math.cos(a1)*r*1.2,y+Math.sin(a1)*r*1.2]],rgba(pl(c,.38),1));}
        halftone(ctx,x,y,r*.92,rgba(di(c,.45),.75));
        ctx.strokeStyle=P.INK;ctx.lineCap='round';for(let i=0;i<18;i++){const a=i*TAU/18+.1,l=r*(.1+.08*rnd(.5,i));ctx.lineWidth=r*.022;ctx.beginPath();ctx.moveTo(x+Math.cos(a)*r*.9,y+Math.sin(a)*r*.9);ctx.lineTo(x+Math.cos(a)*(r*.9-l),y+Math.sin(a)*(r*.9-l));ctx.stroke();}ctx.lineCap='butt';
      });
      ctx.beginPath();for(let i=0;i<24;i++){const a=i/24*TAU-1.57,rr=i%2?r*.33:r*(.5+.06*rnd(.7,i));i?ctx.lineTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr):ctx.moveTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr);}ctx.closePath();
      ctx.save();ctx.translate(r*.04,r*.05);ctx.fillStyle=P.INK;ctx.fill();ctx.restore();
      ctx.fillStyle='#fff3c2';ctx.fill();ctx.strokeStyle=P.INK;ctx.lineWidth=r*.035;ctx.lineJoin='round';ctx.stroke();
      poly(ctx,[[-.1,-.36],[.15,-.36],[.03,-.07],[.18,-.07],[-.13,.4],[-.02,.05],[-.17,.05]].map(([a,b])=>[x+a*r,y+b*r]),rgba(c,1),P.INK,r*.03);
      ctx.lineJoin='miter';outline(ctx,x,y,r);
    },
    // Diamante: talla brillante en papel plegado. Facetas planas iluminadas desde arriba a la izquierda,
    // aristas de tinta, "fuego" de colores en tres facetas y destellos.
    diamond(ctx,x,y,r,c){
      const outer=Array.from({length:10},(_,i)=>[x+Math.cos(i*TAU/10-.3)*r*.94,y+Math.sin(i*TAU/10-.3)*r*.94]);
      poly(ctx,outer.map(([a,b])=>[a+r*.07,b+r*.09]),rgba(c,.3));
      const inner=outer.map(([a,b])=>[x+(a-x)*.48,y+(b-y)*.48]);ctx.lineJoin='round';
      for(let i=0;i<10;i++){const j=(i+1)%10,am=(i+.5)*TAU/10-.3;
        poly(ctx,[outer[i],outer[j],inner[j]],tone(c,am,.08),P.INK,r*.02);
        poly(ctx,[outer[i],inner[j],inner[i]],tone(c,am+.6,-.04),P.INK,r*.02);}
      ctx.globalCompositeOperation='multiply';
      ctx.globalCompositeOperation='source-over';for(const [i,col] of [[2,'rgba(240,65,79,.35)'],[5,'rgba(243,234,214,.7)'],[7,'rgba(243,234,214,.45)']]){const j=(i+1)%10;poly(ctx,[outer[i],outer[j],[(inner[i][0]+inner[j][0])/2,(inner[i][1]+inner[j][1])/2]],col);}
      ctx.globalCompositeOperation='source-over';
      poly(ctx,inner,rgba(pl(c,.5),1),P.INK,r*.03);
      poly(ctx,[inner[5],inner[7],inner[9]],'rgba(243,234,214,.55)');
      ctx.strokeStyle=rgba(di(c,.3),.6);ctx.lineWidth=r*.015;ctx.beginPath();for(let i=0;i<10;i+=2){ctx.moveTo(x,y);ctx.lineTo(inner[i][0],inner[i][1]);}ctx.stroke();
      poly(ctx,outer,null,P.INK,r*.07);ctx.lineJoin='miter';
      sparkle(ctx,x-r*.3,y-r*.34,r*.16);sparkle(ctx,x+r*.5,y+r*.38,r*.08);
    }
  };
  // LRU by use stamp (a hit only bumps the stamp, so the Map is not reordered every frame);
  // the oldest stamp is evicted first, exactly like the former delete/re-insert ordering.
  function texture(id,r,c){
    const need=r/.465,size=need<=128?128:need<=192?192:need<=256?256:320,keys=styles(c).tiles,ids=keys[id]||(keys[id]={}),k=ids[size]||(ids[size]=id+'|'+c.join(',')+'|'+size);
    const hit=cache.get(k);if(hit){hit.used=++cacheClock;return hit.canvas;}
    const canvas=typeof OffscreenCanvas==='function'?new OffscreenCanvas(size,size):root.document?.createElement('canvas');
    if(!canvas)return null;canvas.width=canvas.height=size;
    const cx=canvas.getContext('2d');if(!cx)return null;
    BASE[id](cx,size/2,size/2,size*.465,c);
    while(cache.size>=CACHE_MAX||cacheBytes+size*size*4>CACHE_BYTES){
      let oldK,oldE;for(const [key,e] of cache)if(!oldE||e.used<oldE.used){oldK=key;oldE=e;}
      cache.delete(oldK);cacheBytes-=oldE.bytes;
    }
    cache.set(k,{canvas,used:++cacheClock,bytes:canvas.width*canvas.height*4});cacheBytes+=canvas.width*canvas.height*4;return canvas;
  }
  P.materialCacheInfo=()=>({entries:cache.size,limit:CACHE_MAX,bytes:cacheBytes});
  function dynamic(ctx,id,x,y,r,c,t,s){
    const a=t*.9+s*TAU,p=.5+.5*Math.sin(t*3+s*TAU),st=styles(c);
    if(id==='tinta'){arc(ctx,x,y,r*.62,a,a+.55,rgba(lt(c,.55),.9),r*.07);}
    else if(id==='glass'){const w=Math.sin(a)*.1;arc(ctx,x,y,r*.78,3.6+w,4.05+w,'rgba(243,234,214,.85)',r*.04);}
    else if(id==='jelly'){for(let j=0;j<3;j++){const z=a+j*2.094;disk(ctx,x+Math.cos(z)*r*.4,y+Math.sin(z)*r*.44,r*.05,st.jelly);}}
    else if(id==='bubble'){ctx.globalAlpha*=.35;arc(ctx,x,y,r*.7,a,a+1.1,p>.5?'#f0414f':'#1f6fd1',r*.04);ctx.globalAlpha/=.35;}
    else if(id==='rubber'){arc(ctx,x,y,r*.94,.35,2.4,st.rubber,r*.025);}
    else if(id==='water'){ctx.save();circle(ctx,x,y,r*.88);ctx.clip();ctx.strokeStyle='rgba(243,234,214,.8)';ctx.lineWidth=r*.04;ctx.beginPath();ctx.moveTo(x-r,y+r*.18);ctx.bezierCurveTo(x-r*.3,y+r*Math.sin(a)*.4,x+r*.4,y-r*Math.sin(a)*.5,x+r,y-r*.12);ctx.stroke();ctx.restore();}
    else if(id==='ceramic'){arc(ctx,x,y,r*.86,3.8,4.3,'rgba(255,253,247,'+(.4+.5*p).toFixed(2)+')',r*.035);}
    else if(id==='magma'){ctx.globalAlpha*=.35+.65*p;disk(ctx,x,y,r*.13,rgba(st.magma,1));ctx.globalAlpha/=.35+.65*p;}
    else if(id==='metal'){ctx.save();circle(ctx,x,y,r*.9);ctx.clip();ctx.strokeStyle='rgba(243,234,214,.55)';ctx.lineWidth=r*.05;ctx.beginPath();ctx.ellipse(x+Math.sin(a)*r*.15,y,r*.34,r*.88,-.4,3.3,5.1);ctx.stroke();ctx.restore();}
    else if(id==='galaxy'){ctx.setLineDash([r*.04,r*.07]);ctx.strokeStyle=st.galaxy;ctx.lineWidth=r*.035;ctx.beginPath();ctx.ellipse(x,y,r*.74,r*.28,a*.5,0,TAU);ctx.stroke();ctx.setLineDash(NO_DASH);}
    else if(id==='neon'){const f=.35+.65*(Math.sin(t*23+s*40)>-.9?p:.2);ctx.globalAlpha*=f;arc(ctx,x,y,r*1.04,0,TAU,st.solid,r*.05);ctx.globalAlpha*=.5;arc(ctx,x,y,r*1.13,0,TAU,st.solid,r*.03);ctx.globalAlpha/=.5*f;}
    else if(id==='energy'){for(let i=0;i<3;i++)arc(ctx,x,y,r*(.66+i*.1),a*(i%2?-2:2)+i,a*(i%2?-2:2)+i+.6,'rgba(34,29,51,.5)',r*.03);}
    else if(id==='diamond'){ctx.fillStyle=P.PAPER;star(ctx,x+r*.3,y-r*.06,r*(.04+.07*p),4,.25);ctx.fill();}
  }
  const SHADE=Object.fromEntries(Object.keys(BASE).map(id=>[id,(ctx,x,y,r,c,t,s)=>{
    const m=typeof ctx.getTransform==='function'?ctx.getTransform():null,px=m&&m.a?Math.hypot(m.a,m.b):1,tile=texture(id,r*px,c);
    if(tile){const q=r/.465;ctx.drawImage(tile,x-q/2,y-q/2,q,q);}else BASE[id](ctx,x,y,r,c);
    dynamic(ctx,id,x,y,r,c,t,s);
  }]));
  function star(ctx, x, y, r, pts, inner) { ctx.beginPath(); for (let i = 0; i < pts * 2; i++) { const a = (i / (pts * 2)) * 6.2832 - 1.5708, rr = i % 2 ? r * inner : r; i ? ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); }
  P.drawStar = star;

  function glyph(ctx, x, y, r, g) {
    ctx.save(); ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = r * 0.05; const k = r * 0.38; ctx.beginPath();
    if (g === 'tri') { ctx.moveTo(x, y - k); ctx.lineTo(x + k, y + k * 0.8); ctx.lineTo(x - k, y + k * 0.8); ctx.closePath(); }
    else if (g === 'sq') ctx.rect(x - k * 0.8, y - k * 0.8, k * 1.6, k * 1.6);
    else if (g === 'dia') { ctx.moveTo(x, y - k); ctx.lineTo(x + k, y); ctx.lineTo(x, y + k); ctx.lineTo(x - k, y); ctx.closePath(); }
    else if (g === 'star') star(ctx, x, y, k * 1.15, 5, 0.45);
    else if (g === 'hex') { for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.2832; i ? ctx.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k) : ctx.moveTo(x + Math.cos(a) * k, y + Math.sin(a) * k); } ctx.closePath(); }
    else { ctx.rect(x - k * 0.3, y - k, k * 0.6, k * 2); ctx.rect(x - k, y - k * 0.3, k * 2, k * 0.6); }
    ctx.fill(); ctx.stroke(); ctx.restore();
  }
  P.drawGlyph = glyph;

  const BOMB_BODY = [[0, '#4a4a5c'], [0.5, '#16161f'], [1, '#050508']];
  function bomb(ctx, x, y, r, t, s) {
    const p = 0.5 + 0.5 * Math.sin(t * 8 + s * 5);
    ctx.setLineDash([r * 0.22, r * 0.14]); ctx.lineDashOffset = -t * r * 0.6; ctx.strokeStyle = 'rgba(217,46,60,' + (0.45 + 0.5 * p).toFixed(2) + ')'; ctx.lineWidth = r * 0.09; circle(ctx, x, y, r * (1.16 + 0.06 * p)); ctx.stroke(); ctx.setLineDash(NO_DASH);
    disk(ctx, x + r * 0.07, y + r * 0.09, r * 0.92, 'rgba(34,29,51,.25)');
    disk(ctx, x, y, r * 0.92, P.INK);
    ctx.save(); circle(ctx, x, y, r * 0.92); ctx.clip(); halftone(ctx, x, y, r * 0.92, 'rgba(217,46,60,.55)'); ctx.restore();
    arc(ctx, x, y, r * 0.8, 0, TAU, '#d92e3c', r * 0.07);
    ctx.strokeStyle = P.PAPER; ctx.lineWidth = r * 0.14; ctx.lineCap = 'round'; const k = r * 0.27; ctx.beginPath(); ctx.moveTo(x - k, y - k); ctx.lineTo(x + k, y + k); ctx.moveTo(x + k, y - k); ctx.lineTo(x - k, y + k); ctx.stroke();
    ctx.strokeStyle = P.INK; ctx.lineWidth = r * 0.08; ctx.beginPath(); ctx.moveTo(x + r * 0.5, y - r * 0.78); ctx.quadraticCurveTo(x + r * 0.72, y - r * 1.15, x + r * 0.45, y - r * 1.28); ctx.stroke(); ctx.lineCap = 'butt';
    ctx.fillStyle = '#ffd21a'; star(ctx, x + r * 0.45, y - r * 1.28, r * (0.2 + 0.1 * p), 6, 0.45); ctx.fill(); ctx.strokeStyle = P.INK; ctx.lineWidth = r * 0.03; ctx.stroke();
  }

  // Dibuja una bolita completa con su tipo. o: {type, id, age, life, vis, hp, color, ...}
  P.drawOrb = function (ctx, o, x, y, r, t, matId, opts) {
    opts = opts || NO_OPTS;
    if (o.hideT > 0 && !opts.preview) return; // ninja en pleno salto: solo queda el humo
    const ci = o.color, rgb = rgbOf(P.colorHex(ci)), st = styles(rgb), seed = (o.id * 0.137) % 1;
    let a = 1;
    // Fantasma: nunca baja del 26 % (sigue localizable y se reconoce su color) y lleva contorno punteado cuando no se puede tocar.
    if (o.type === 'ghost') a = 0.26 + 0.74 * Math.max(0, Math.min(1, (o.vis - 0.1) / 0.6));
    const left = o.life - o.age; if (left < 0.3 && !opts.preview) a *= Math.max(0, left / 0.3) * (0.6 + 0.4 * Math.abs(Math.sin(left * 40)));
    const age = o.age; let sc = 1; if (age < 0.22) { const k = age / 0.22; sc = 1 + 1.4 * Math.pow(k - 1, 3) + 0.4 * Math.pow(k - 1, 2); sc = Math.max(0.01, 1 - Math.pow(1 - k, 3) + Math.sin(k * 3.14) * 0.12); }
    if(!(P.settings.motion&&!P.reducedMotion)||opts.preview)sc=1;
    // Latido: solo cambia el dibujo; la zona táctil sigue siendo el radio base (sim.js). Con movimiento reducido late menos.
    const base = r; if (o.type === 'pulse' && !opts.preview) { const B = P.BEHAVIORS.pulse; r *= 1 + B.amp * ((P.settings.motion && !P.reducedMotion) ? 1 : 0.35) * Math.sin(o.age * 6.2832 / B.period + o.phase * 6.28); }
    r *= sc; if (o.shake&&(P.settings.motion&&!P.reducedMotion)) x += Math.sin(t * 90) * o.shake * 20;
    ctx.save(); ctx.globalAlpha *= a;
    if (o.type === 'fast' || (o.type === 'diamond' && !opts.preview)) { const sp = Math.hypot(o.vx, o.vy) || 1; ctx.fillStyle = st.solid; for (let i = 3; i >= 1; i--) { ctx.globalAlpha = a * 0.13 * (4 - i); circle(ctx, x - (o.vx / sp) * i * r * 0.55, y - (o.vy / sp) * i * r * 0.55, r * (1 - i * 0.12)); ctx.fill(); } ctx.globalAlpha = a; }
    if (o.type === 'bomb') { bomb(ctx, x, y, r, t, seed); ctx.restore(); return; }
    if (o.type === 'coin') { coin(ctx, x, y, r, t, seed); ctx.restore(); return; }
    const mid=o.type==='diamond'?'diamond':(SHADE[matId]?matId:'glass'),profile=PROFILE[mid];
    if(profile.halo>=.08)glow(ctx,x,y,r,rgb,o.type==='golden'?.34:profile.halo);
    const angle=Math.atan2(o.vy||0,o.vx||0),speed=Math.min(1,Math.hypot(o.vx||0,o.vy||0)/300);
    const deform=(P.settings.motion&&!P.reducedMotion)?(profile.elastic*(Math.sin(t*profile.frequency+seed*8)*.65+speed*.5)+(opts.impact||0)*profile.impact):0;
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(1+deform,1/(1+deform));ctx.rotate(-angle);ctx.translate(-x,-y);
    SHADE[mid](ctx,x,y,r,rgb,t,seed);ctx.restore();
    // Thin color identity rail keeps the target color readable on matte/dark shells.
    // El diamante no es un círculo y la burbuja ya lleva su contorno de color: ahí el anillo sobra.
    if(mid!=='bubble'&&mid!=='diamond')arc(ctx,x,y,r*.98,0,TAU,st.rail,Math.max(1,r*.027));
    if(o.hybrid){
      const hy=o.hybrid,cols=hy.elements;
      for(let j=0;j<cols.length;j++)arc(ctx,x,y,r*1.13,j*TAU/cols.length+.035,(j+1)*TAU/cols.length-.035,P.colorHex(cols[j]),r*.115);
      if(hy.unstable){ctx.setLineDash([r*.11,r*.10]);arc(ctx,x,y,r*1.30,0,TAU,'#e2580f',r*.055);ctx.setLineDash(NO_DASH);}
      if(hy.level===2)arc(ctx,x,y,r*1.28,0,TAU,P.INK,r*.035);
      disk(ctx,x,y,r*.40,P.INK);ctx.fillStyle=P.PAPER;ctx.font='900 '+Math.round(r*.36)+'px '+P.DISPLAY_FONT;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(hy.unstable?'!':hy.level===2?'II':'I',x,y);
      arc(ctx,x,y,r*1.38,-Math.PI/2,-Math.PI/2+TAU*Math.max(0,1-o.age/o.life),'rgba(34,29,51,.75)',r*.032);
    }else if(o.catalyst){
      poly(ctx,[[x,y-r*1.21],[x+r*1.21,y],[x,y+r*1.21],[x-r*1.21,y]],null,'#c48000',r*.095);
      disk(ctx,x,y,r*.43,P.INK);ctx.fillStyle='#ffd21a';ctx.font='900 '+Math.round(r*.62)+'px '+P.DISPLAY_FONT;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('+',x,y);
    }
    // Overlays por tipo
    const T = o.type;
    if (T === 'golden') { ctx.strokeStyle = 'rgba(196,128,0,.95)'; ctx.lineWidth = r * 0.09; ctx.setLineDash([r * 0.3, r * 0.2]); ctx.lineDashOffset = -t * r; circle(ctx, x, y, r * 1.12); ctx.stroke(); ctx.setLineDash(NO_DASH); ctx.fillStyle = 'rgba(255,230,140,.9)'; for (let i = 0; i < 3; i++) { const aa = t * 1.5 + i * 2.1; star(ctx, x + Math.cos(aa) * r * 1.12, y + Math.sin(aa) * r * 1.12, r * 0.2, 4, 0.3); ctx.fill(); } ctx.globalCompositeOperation = 'source-over'; }
    if (T === 'frozen') {
      ctx.save(); circle(ctx, x, y, r); ctx.clip(); ctx.fillStyle = 'rgba(190,235,255,' + (0.28 + 0.1 * (o.hp - 1)) + ')'; ctx.fillRect(x - r, y - r, r * 2, r * 2);
      ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = Math.max(1.2, r * 0.035); for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x + (rnd(seed, i) - 0.5) * r, y - r); ctx.lineTo(x + (rnd(seed, i + 5) - 0.5) * r * 0.6, y); ctx.lineTo(x + (rnd(seed, i + 9) - 0.5) * r, y + r); ctx.stroke(); } ctx.restore();
      const cracks = 3 - o.hp; ctx.strokeStyle = 'rgba(20,40,80,.8)'; ctx.lineWidth = Math.max(1.5, r * 0.05); for (let i = 0; i < cracks * 2; i++) { const aa = rnd(seed, i + 20) * 6.28; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(aa) * r * 0.9, y + Math.sin(aa) * r * 0.9); ctx.stroke(); }
      ctx.lineWidth = r * 0.09; ctx.strokeStyle = 'rgba(220,245,255,.95)'; circle(ctx, x, y, r * 0.96); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.font = '800 ' + Math.round(r * 0.5) + 'px ' + P.DISPLAY_FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(o.hp, x, y + r * 0.05);
    }
    if (T === 'mutant' && o.color2 >= 0 && o.age > o.mutAt - 0.45 && !opts.preview) { const f = Math.sin(t * 40) > 0 ? 1 : 0.35; ctx.strokeStyle = rgba(rgbOf(P.colorHex(o.color2)), f); ctx.lineWidth = r * 0.13; ctx.setLineDash([r * 0.25, r * 0.18]); circle(ctx, x, y, r * 1.14); ctx.stroke(); ctx.setLineDash(NO_DASH); }
    if (T === 'mutant' && opts.preview) { ctx.strokeStyle = 'rgba(34,29,51,.7)'; ctx.lineWidth = r * 0.07; ctx.setLineDash([r * 0.25, r * 0.18]); circle(ctx, x, y, r * 1.14); ctx.stroke(); ctx.setLineDash(NO_DASH); }
    if (T === 'evasive') {
      const B = P.BEHAVIORS.evasive, warn = !opts.preview && o.dashAt - o.age < B.warn && o.life - o.age > 0.5;
      // Marcas de velocidad detrás de la marcha y, antes de saltar, un aro punteado que gira rápido.
      const ang = Math.atan2(o.vy || 0.01, o.vx || 1); ctx.strokeStyle = P.INK; ctx.lineWidth = Math.max(1.5, r * 0.06); ctx.lineCap = 'round';
      for (let i = -1; i <= 1; i++) { const a = ang + Math.PI + i * 0.38; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r * 1.12, y + Math.sin(a) * r * 1.12); ctx.lineTo(x + Math.cos(a) * r * (1.38 - Math.abs(i) * 0.1), y + Math.sin(a) * r * (1.38 - Math.abs(i) * 0.1)); ctx.stroke(); }
      ctx.lineCap = 'butt';
      if (warn) { ctx.setLineDash([r * 0.12, r * 0.1]); ctx.lineDashOffset = -t * r * 3; arc(ctx, x, y, r * 1.16, 0, TAU, '#e2580f', Math.max(2, r * 0.08)); ctx.setLineDash(NO_DASH); ctx.lineDashOffset = 0; }
    }
    if (T === 'magnet') {
      const B = P.BEHAVIORS.magnet; ctx.save(); ctx.globalAlpha *= 0.32; ctx.setLineDash([6, 10]); ctx.lineDashOffset = (o.pol > 0 ? 1 : -1) * t * 18; arc(ctx, x, y, B.radius, 0, TAU, P.INK, 2); ctx.setLineDash(NO_DASH); ctx.restore();
      disk(ctx, x + r * 0.04, y + r * 0.05, r * 0.4, 'rgba(34,29,51,.3)'); disk(ctx, x, y, r * 0.4, P.INK);
      ctx.fillStyle = P.PAPER; ctx.font = '900 ' + Math.round(r * 0.62) + 'px ' + P.DISPLAY_FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(o.pol > 0 ? '+' : '−', x, y + r * 0.03);
    }
    if (T === 'ninja') {
      // Cinta de tinta con dos cabos que ondean hacia atrás; antes de saltar asoman bocanadas de humo alrededor.
      const B = P.BEHAVIORS.ninja, back = Math.atan2(-(o.vy || 0.01), -(o.vx || 1)), by = y - r * 0.28;
      ctx.save(); circle(ctx, x, y, r * 0.99); ctx.clip(); ctx.fillStyle = P.INK; ctx.fillRect(x - r, by - r * 0.13, r * 2, r * 0.26);
      ctx.fillStyle = P.PAPER; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(x + s * r * 0.3, by, r * 0.14, r * 0.05, 0, 0, TAU); ctx.fill(); } ctx.restore();
      ctx.strokeStyle = P.INK; ctx.lineCap = 'round';
      for (let i = 0; i < 2; i++) { const a = back + (i ? 0.35 : -0.15), wv = Math.sin(t * 9 + i * 1.7) * r * 0.12, kx = x + Math.cos(a) * r * 0.95, ky = by + Math.sin(a) * r * 0.3;
        ctx.lineWidth = Math.max(2, r * (0.1 - i * 0.02)); ctx.beginPath(); ctx.moveTo(kx, ky); ctx.quadraticCurveTo(kx + Math.cos(a) * r * 0.4, ky + Math.sin(a) * r * 0.4 + wv, kx + Math.cos(a) * r * 0.8, ky + Math.sin(a) * r * 0.8 - wv); ctx.stroke(); }
      ctx.lineCap = 'butt';
      const warn = !opts.preview && o.jumps < B.maxJumps && o.tpAt - o.age < B.warn && o.life - o.age > 1.0;
      if (warn) { const k = 1 - Math.max(0, (o.tpAt - o.age) / B.warn); for (let i = 0; i < 5; i++) { const a = i * 1.257 + t * 2, rr = r * (0.22 + 0.16 * k), px = x + Math.cos(a) * r * (1.05 + 0.1 * k), py = y + Math.sin(a) * r * (1.05 + 0.1 * k); disk(ctx, px, py, rr, 'rgba(226,218,200,.92)'); arc(ctx, px, py, rr, 0, TAU, P.INK, Math.max(1, r * 0.03)); } }
    }
    if (T === 'guard' && P.drawGuardMark) P.drawGuardMark(ctx, o, x, y, r);
    if (T === 'echo') {
      // Ondas de sonido: dos aros finos. La réplica (gen 1) va punteada y algo más pálida.
      ctx.save(); if (o.gen) { ctx.globalAlpha *= 0.8; ctx.setLineDash([r * 0.12, r * 0.12]); }
      const ph = (t * 0.9 + o.phase) % 1; for (let i = 0; i < 2; i++) { const k = (ph + i * 0.5) % 1; ctx.globalAlpha *= 1; arc(ctx, x, y, r * (1.08 + k * 0.32), 0, TAU, 'rgba(34,29,51,' + (0.7 * (1 - k)).toFixed(2) + ')', Math.max(1, r * 0.04)); }
      ctx.restore(); if (!o.gen) { disk(ctx, x, y, r * 0.16, P.INK); disk(ctx, x, y, r * 0.07, P.PAPER); }
    }
    if (T === 'glutton') {
      // Boca de tinta que se abre más cuanto más ha comido, y un punto por cada bocado.
      const n = (o.eaten || []).length, open = 0.18 + 0.05 * n + 0.04 * Math.sin(t * 6);
      ctx.fillStyle = P.INK; ctx.beginPath(); ctx.ellipse(x, y + r * 0.3, r * 0.42, r * open, 0, 0, Math.PI); ctx.closePath(); ctx.fill();
      ctx.fillStyle = P.PAPER; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(x - r * 0.3 + i * r * 0.3 - r * 0.07, y + r * 0.3); ctx.lineTo(x - r * 0.3 + i * r * 0.3 + r * 0.07, y + r * 0.3); ctx.lineTo(x - r * 0.3 + i * r * 0.3, y + r * 0.3 + r * 0.1); ctx.fill(); }
      for (let i = 0; i < P.BEHAVIORS.glutton.maxEat; i++) { const a = -Math.PI / 2 + (i - 1.5) * 0.42, px = x + Math.cos(a) * r * 1.18, py = y + Math.sin(a) * r * 1.18; if (i < n) disk(ctx, px, py, r * 0.09, P.colorHex(o.eaten[i])); arc(ctx, px, py, r * 0.09, 0, TAU, P.INK, Math.max(1, r * 0.025)); }
    }
    if (T === 'pulse' && !opts.preview) { ctx.save(); ctx.globalAlpha *= 0.55; ctx.setLineDash([r * 0.08, r * 0.1]); arc(ctx, x, y, base, 0, TAU, P.INK, Math.max(1, base * 0.035)); ctx.setLineDash(NO_DASH); ctx.restore(); arc(ctx, x, y, r * 1.12, 0, TAU, P.INK, Math.max(1, r * 0.03)); }
    if (T === 'pulse' && opts.preview) { arc(ctx, x, y, r * 1.12, 0, TAU, P.INK, Math.max(1, r * 0.03)); arc(ctx, x, y, r * 1.24, 0, TAU, 'rgba(34,29,51,.5)', Math.max(1, r * 0.03)); }
    if (T === 'ghost' && !opts.preview && o.vis < 0.35) { ctx.save(); ctx.globalAlpha = 0.85; ctx.setLineDash([r * 0.14, r * 0.12]); ctx.lineDashOffset = -t * r * 0.4; arc(ctx, x, y, r * 1.08, 0, TAU, P.INK, Math.max(1.5, r * 0.05)); ctx.restore(); }
    if (T === 'prism') { for (let i = 0; i < 6; i++) { ctx.strokeStyle = P.colorHex(i); ctx.lineWidth = r * 0.12; ctx.beginPath(); ctx.arc(x, y, r * 1.13, t * 2 + (i / 6) * 6.2832, t * 2 + ((i + 0.85) / 6) * 6.2832); ctx.stroke(); } }
    if (T === 'splitter') { ctx.fillStyle = 'rgba(34,29,51,.92)'; for (let i = 0; i < 3; i++) { const aa = t * 2.2 + (i / 3) * 6.2832; circle(ctx, x + Math.cos(aa) * r * 1.17, y + Math.sin(aa) * r * 1.17, r * 0.11); ctx.fill(); } ctx.strokeStyle = 'rgba(34,29,51,.4)'; ctx.lineWidth = r * 0.04; ctx.setLineDash([r * 0.1, r * 0.12]); circle(ctx, x, y, r * 1.17); ctx.stroke(); ctx.setLineDash(NO_DASH); }
    if (T === 'link') { ctx.strokeStyle = o.tapped >= 0 ? 'rgba(34,29,51,1)' : st.link; ctx.lineWidth = r * 0.14; circle(ctx, x, y, r * 1.1); ctx.stroke(); }
    if (T === 'hold') { const pr = Math.min(1, (o.holdT || 0) / 0.7); ctx.strokeStyle = 'rgba(34,29,51,.25)'; ctx.lineWidth = r * 0.14; circle(ctx, x, y, r * 1.18); ctx.stroke(); ctx.strokeStyle = 'rgba(34,29,51,.95)'; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(x, y, r * 1.18, -1.5708, -1.5708 + pr * 6.2832); ctx.stroke(); if (pr === 0) { ctx.fillStyle = 'rgba(34,29,51,.9)'; ctx.font = '700 ' + r * 0.26 + 'px "JetBrains Mono", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('HOLD', x, y); } }
    if (T === 'bolt' || T === 'clock' || T === 'rainbow' || T === 'shield') powerBadge(ctx, x, y, r, T, t, seed);
    if (o.rhythm && !opts.preview) { const k = Math.max(0, 1 - o.age / o.life), rr = r * (1 + k * 2.2), near = k < 0.1; ctx.strokeStyle = near ? 'rgba(34,29,51,1)' : 'rgba(34,29,51,' + (0.35 + 0.4 * (1 - k)) + ')'; ctx.lineWidth = r * (near ? 0.16 : 0.08); circle(ctx, x, y, rr); ctx.stroke(); }
    if(P.settings.colorblind&&T!=='bomb'&&!o.catalyst){if(o.hybrid){o.hybrid.elements.forEach((ci,i)=>{const a=i*TAU/o.hybrid.elements.length-Math.PI/2;glyph(ctx,x+Math.cos(a)*r*.76,y+Math.sin(a)*r*.76,r*.44,P.COLORS[ci].glyph);});}else glyph(ctx,x,y,r,P.COLORS[ci].glyph);}
    ctx.restore();
  };
  // Moneda impresa: disco amarillo con canto de muescas, sello "P" y un brillo de papel. Gira despacio (se estrecha).
  function coin(ctx, x, y, r, t, seed) {
    const w = 0.55 + 0.45 * Math.abs(Math.cos(t * 2.2 + seed * 6)); ground(ctx, x, y, r);
    ctx.save(); ctx.translate(x, y); ctx.scale(w, 1);
    disk(ctx, 0, 0, r * 0.92, '#c48000'); disk(ctx, -r * 0.05, -r * 0.04, r * 0.86, '#ffd21a');
    halftone(ctx, 0, 0, r * 0.86, 'rgba(196,128,0,.55)');
    ctx.setLineDash([r * 0.06, r * 0.07]); arc(ctx, 0, 0, r * 0.74, 0, TAU, P.INK, r * 0.035); ctx.setLineDash(NO_DASH);
    ctx.fillStyle = P.INK; ctx.font = '900 ' + Math.round(r * 0.9) + 'px ' + P.DISPLAY_FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('P', r * 0.03, r * 0.06);
    ctx.fillStyle = P.PAPER; ctx.beginPath(); ctx.ellipse(-r * 0.4, -r * 0.42, r * 0.18, r * 0.08, -0.7, 0, TAU); ctx.fill();
    arc(ctx, 0, 0, r * 0.92, 0, TAU, P.INK, r * 0.08); ctx.restore();
  }
  // Sello de poder: una ficha de tinta en el centro con su símbolo en papel y un aro que lo anuncia.
  function powerBadge(ctx, x, y, r, T, t, seed) {
    if (T === 'rainbow') { for (let i = 0; i < 6; i++) arc(ctx, x, y, r * 1.13, (i / 6) * TAU + t * 0.6, ((i + 0.92) / 6) * TAU + t * 0.6, P.colorHex(i), r * 0.17); arc(ctx, x, y, r * 1.24, 0, TAU, P.INK, r * 0.03); }
    else { ctx.setLineDash([r * 0.16, r * 0.11]); ctx.lineDashOffset = -t * r * 0.6; arc(ctx, x, y, r * 1.14, 0, TAU, T === 'bolt' ? '#c48000' : P.INK, r * 0.07); ctx.setLineDash(NO_DASH); ctx.lineDashOffset = 0; }
    disk(ctx, x + r * 0.04, y + r * 0.05, r * 0.46, 'rgba(34,29,51,.3)'); disk(ctx, x, y, r * 0.46, T === 'clock' ? P.PAPER : P.INK);
    arc(ctx, x, y, r * 0.46, 0, TAU, P.INK, r * 0.05);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (T === 'bolt') { poly(ctx, [[x + r * 0.08, y - r * 0.36], [x - r * 0.2, y + r * 0.04], [x - r * 0.01, y + r * 0.04], [x - r * 0.1, y + r * 0.36], [x + r * 0.22, y - r * 0.08], [x + r * 0.02, y - r * 0.08]], '#ffd21a', P.PAPER, r * 0.03); }
    else if (T === 'clock') { for (let i = 0; i < 12; i++) { const a = i * TAU / 12; ctx.strokeStyle = P.INK; ctx.lineWidth = r * (i % 3 ? 0.02 : 0.045); ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r * 0.32, y + Math.sin(a) * r * 0.32); ctx.lineTo(x + Math.cos(a) * r * 0.39, y + Math.sin(a) * r * 0.39); ctx.stroke(); }
      const h = t * 0.5 + seed * 6, m = t * 3 + seed * 9; ctx.lineWidth = r * 0.05; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(h) * r * 0.18, y + Math.sin(h) * r * 0.18); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(m) * r * 0.28, y + Math.sin(m) * r * 0.28); ctx.stroke(); disk(ctx, x, y, r * 0.04, '#f0414f'); }
    else if (T === 'rainbow') { ctx.fillStyle = P.PAPER; star(ctx, x, y, r * 0.3, 5, 0.45); ctx.fill(); }
    else if (T === 'shield') { ctx.beginPath(); ctx.moveTo(x, y - r * 0.3); ctx.quadraticCurveTo(x + r * 0.16, y - r * 0.2, x + r * 0.27, y - r * 0.22); ctx.quadraticCurveTo(x + r * 0.28, y + r * 0.16, x, y + r * 0.33); ctx.quadraticCurveTo(x - r * 0.28, y + r * 0.16, x - r * 0.27, y - r * 0.22); ctx.quadraticCurveTo(x - r * 0.16, y - r * 0.2, x, y - r * 0.3); ctx.closePath(); ctx.fillStyle = P.PAPER; ctx.fill();
      ctx.strokeStyle = P.INK; ctx.lineWidth = r * 0.05; ctx.beginPath(); ctx.moveTo(x - r * 0.1, y + r * 0.01); ctx.lineTo(x - r * 0.01, y + r * 0.1); ctx.lineTo(x + r * 0.13, y - r * 0.09); ctx.stroke(); }
    ctx.lineJoin = 'miter'; ctx.lineCap = 'butt';
  }
  P.drawCoin = coin;
  P.SHADE = SHADE;
})(typeof window !== 'undefined' ? window : globalThis);
