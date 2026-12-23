/* POPLI fx: partículas, ondas, rayos, textos flotantes y sacudida de cámara. Solo cosmético (usa Math.random). */
(function (root) {
  'use strict';
  const P = (root.P = root.P || {});
  const { hex2rgb, rgba, mix } = P;
  const R = Math.random, MAXP = 800;
  const fx = (P.fx = { parts: [], rings: [], arcs: [], texts: [], shells:[], stains: [], flies: [], shakeV: 0, flash: 0, flashRgb: [255, 255, 255] });
  const lvl = () => [0.35, 0.7, 1][P.settings.particles | 0] || 1;

  fx.clear = function () { fx.flies.length = 0; fx.stains.length = 0; fx.parts.length = 0; fx.rings.length = 0; fx.arcs.length = 0; fx.texts.length = 0; fx.shells.length=0; fx.shakeV = 0; fx.flash = 0; };
  fx.shake = function (m) { if ((P.settings.motion&&!P.reducedMotion)) fx.shakeV = Math.min(26, Math.max(fx.shakeV, m)); };
  fx.pulse = function (rgb, a) { if(!P.settings.flashes)return; fx.flash = Math.max(fx.flash, a); fx.flashRgb = rgb; };
  // Style strings depend only on a particle's kind and colour, so they are built once at spawn
  // instead of every frame (callers hand over fresh rgb arrays and never mutate them).
  const W3 = [255, 255, 255], EMBER = [255, 255, 200];
  function paint(p) {
    const c = p.rgb, k = p.kind;
    p.f = k === 'ink' ? rgba(c, 1) : k === 'shard' || k === 'drop' ? rgba(c, 0.92) : k === 'blob' ? rgba(c, 0.95) : k === 'ember' ? rgba(c, 0.5) : k === 'star' ? rgba(mix(c, W3, 0.4), 1) : k === 'bubble' ? rgba(mix(c, W3, 0.4), 0.9) : k === 'spark' ? rgba(mix(c, W3, 0.5), 1) : k === 'smoke' ? rgba(c, 1) : '';
    p.f2 = k === 'ember' ? rgba(mix(c, EMBER, 0.6), 1) : k === 'ink' ? rgba(mix(c, P.INK_RGB, 0.45), 0.9) : '';
    return p;
  }
  function add(p) { if (fx.parts.length < MAXP) fx.parts.push(paint(p)); }
  fx.ring = function (x, y, rgb, r1, life, w, delay) { if(fx.rings.length>=96)fx.rings.shift(); fx.rings.push({ x, y, rgb, r0: 4, r1, t: -(delay || 0), life: life || 0.5, w: w || 5, style: rgba(rgb, 1) }); };
  fx.text = function (x, y, str, rgb, size) { if(fx.texts.length>=60)fx.texts.shift(); rgb = rgb || [255, 255, 255]; fx.texts.push({ x, y, str, rgb, size: size || 34, t: 0, life: 0.9, style: rgba(rgb, 1) }); };
  fx.arc = function (x1, y1, x2, y2, rgb) {
    const pts = [[x1, y1]], n = 7, dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
    for (let i = 1; i < n; i++) { const k = i / n, j = (R() - 0.5) * 46 * Math.sin(k * 3.14); pts.push([x1 + dx * k + nx * j, y1 + dy * k + ny * j]); } pts.push([x2, y2]);
    if(fx.arcs.length>=48)fx.arcs.shift(); fx.arcs.push({ pts, rgb, t: 0, life: 0.24, style: rgba(rgb, 0.5) });
  };

  // Rotura de bolita según material.
  fx.burst = function (matId, x, y, hex, o) {
    o = o || {}; const m = P.MAT[matId] || P.MAT.glass, rgb = hex2rgb(hex), L = lvl(), sc = o.scale || 1;
    // Variante especial (feel.js): retoca el estallido habitual del material, no lo sustituye.
    const v = (o.variant && P.FEEL && P.FEEL.mods[o.variant]) || null, f = v ? varied(m.fx, v) : m.fx;
    const n = Math.max(3, Math.round(f.n * L * Math.min(1.5,sc) * (o.chain ? 0.6 : 1))), bright = mix(rgb, [255, 255, 255], 0.55), dark = mix(rgb, [10, 8, 20], 0.5);
    const ci=P.COLORS.findIndex((_,i)=>P.colorHex(i)===hex);
    if(!o.chain&&ci>=0&&(P.settings.motion&&!P.reducedMotion)){if(fx.shells.length>=48)fx.shells.shift();fx.shells.push({matId,x,y,r:o.r||50,ci,t:0,life:(matId==='jelly'||matId==='rubber'? .22:.11)*(f.shell||1),vx:o.vx||0,vy:o.vy||0});}
    const vx0 = (o.vx || 0) * (f.dir ? 0.9 : 0.3), vy0 = (o.vy || 0) * (f.dir ? 0.9 : 0.3), dirA = Math.atan2(o.vy || 0, o.vx || 1);
    for (let i = 0; i < n; i++) {
      const a = f.dir ? dirA + (R() - 0.5) * 1.6 : (i / n) * 6.2832 + R() * 0.6, sp = f.sp * (0.35 + R() * 0.75) * sc;
      let vx = Math.cos(a) * sp + vx0, vy = Math.sin(a) * sp + vy0;
      if (f.swirl) { vx += -Math.sin(a) * sp * 0.5; vy += Math.cos(a) * sp * 0.5; }
      const p = { x: x + Math.cos(a) * 8, y: y + Math.sin(a) * 8, vx, vy, g: f.g, drag: f.drag||0.975,bounce:f.bounce, t: 0, life: f.life * (0.6 + R() * 0.6), sz: f.sz * (0.5 + R() * 0.9) * sc, kind: f.kind, rot: R() * 6.28, vr: (R() - 0.5) * 16, rgb: i % 3 === 0 ? bright : rgb, add: f.kind === 'ember' || f.kind === 'spark' || f.kind === 'star' };
      // Metal fundido: gotas densas de la misma tinta. Cerámica: la mitad de los cascotes son loza sin pintar.
      if (matId === 'metal') p.rgb = mix(rgb, P.INK_RGB, 0.22);
      if (matId === 'ceramic' && i % 2) p.rgb = [250, 244, 230];
      if (f.kind === 'bubble') { p.vy = -Math.abs(p.vy) * 0.6; p.vx *= 0.5; }
      if (f.up) { p.vy = -Math.abs(p.vy) - f.sp * 0.35; p.vx *= 0.6; p.g = Math.max(p.g, 700); }
      if (f.slow) { p.drag = 0.9; p.g *= 0.25; }
      add(p);
    }
    for (let i = 0; i < Math.round((f.sparks || 0) * L); i++) { const a = R() * 6.28, sp = 700 * (0.5 + R()); add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 0, drag: 0.9, t: 0, life: 0.3, sz: 2.5, kind: 'spark', rot: 0, vr: 0, rgb: P.INK_RGB, add: false }); }
    for (let i = 0; i < Math.round((f.smoke || 0) * L); i++) { const a = R() * 6.28, sp = 90 * R(); add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, g: -30, drag: 0.96, t: 0, life: 0.8, sz: 9 + R() * 8, kind: 'smoke', rot: 0, vr: 0, rgb: P.INK_RGB, add: false }); }
    for (let i = 0; i < Math.round((f.dust || 0) * L); i++) { const a = R() * 6.28, sp = 120 * R(); add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 0, drag: 0.93, t: 0, life: 0.5, sz: 7 + R() * 7, kind: 'smoke', rot: 0, vr: 0, rgb: [150, 112, 70], add: false }); }
    for (let i = 0; i < (f.ring || 0); i++) fx.ring(x, y, i === 0 ? bright : rgb, (o.r || 50) * (2.2 + i * 0.9) * sc, 0.45 + i * 0.12, matId === 'neon' ? 6 : 4, i * 0.07);
    // Distinct, material-specific residual contours.
    if (matId==='jelly'||matId==='rubber') fx.ring(x,y,rgb,(o.r||50)*1.6,.25,10);
    if (matId==='glass'||matId==='diamond'||matId==='ceramic') fx.ring(x,y,bright,(o.r||50)*1.2,.13,2);
    if (matId==='metal') fx.ring(x,y,[210,230,230],(o.r||50)*1.4,.28,7);
    if (matId==='magma') fx.ring(x,y,[255,125,48],(o.r||50)*2.5,.65,6);
    if (f.flash && P.settings.flashes) fx.ring(x, y, [255, 255, 255], (o.r || 50) * 3.4, 0.3, 14);
    // Tinta: la mancha queda impresa en el papel y se seca en un par de segundos.
    if (f.stain && !o.chain) { if (fx.stains.length >= 40) fx.stains.shift(); const pts = []; for (let i = 0; i < 11; i++) pts.push(0.72 + R() * 0.5); const drops = []; for (let i = 0; i < 4; i++) { const a = R() * 6.28; drops.push([Math.cos(a) * (1.3 + R() * 0.7), Math.sin(a) * (1.3 + R() * 0.7), 0.08 + R() * 0.12]); } fx.stains.push({ x, y, r: (o.r || 50) * 0.95 * sc * (f.stain > 1 ? f.stain : 1), pts, drops, rot: R() * 6.28, t: 0, life: 2.2, style: rgba(rgb, 1) }); }
    if (f.crack) { const k = 4 + Math.floor(R() * 3), rr = (o.r || 50); for (let i = 0; i < k; i++) { const a = (i / k) * 6.2832 + R() * 0.7; fx.arc(x + Math.cos(a) * rr * 0.2, y + Math.sin(a) * rr * 0.2, x + Math.cos(a) * rr * (1.3 + R() * 0.6), y + Math.sin(a) * rr * (1.3 + R() * 0.6), P.INK_RGB); } }
    if (f.shake) fx.shake(f.shake);
    if (f.twinkle) for (let i = 0; i < 3; i++) add({ x: x + (R() - 0.5) * 80, y: y + (R() - 0.5) * 80, vx: 0, vy: 0, g: 0, drag: 1, t: 0, life: 0.5 + R() * 0.3, sz: 14 + R() * 10, kind: 'twinkle', rot: 0, vr: 0, rgb: [255, 255, 255], add: true });
  };
  // Copia de los parámetros del material con los retoques de la variante (los multiplicadores se acotan).
  function varied(base, v) {
    const f = Object.assign({}, base), mul = (k) => { if (v[k]) f[k] = base[k] * v[k]; };
    mul('n'); mul('sp'); mul('life'); mul('sz');
    f.ring = (base.ring || 0) + (v.ring || 0); f.sparks = (base.sparks || 0) + (v.sparks || 0); f.dust = (base.dust || 0) + (v.dust || 0);
    if (v.swirl) f.swirl = 1; if (v.bounce) f.bounce = 1; if (v.twinkle) f.twinkle = 1; if (v.stain && base.stain) f.stain = v.stain;
    for (const k of ['up', 'dir', 'slow', 'crack', 'shell', 'shake']) if (v[k]) f[k] = v[k];
    f.n = Math.min(base.n * 1.8, f.n); return f;
  }
  // Moneda que vuela hasta el contador del HUD: confirma que se guardó.
  fx.fly = function (x, y, tx, ty) { if (fx.flies.length >= 12) fx.flies.shift(); fx.flies.push({ x, y, tx, ty, t: 0, life: 0.6, s: R() }); };
  fx.shock = function (x, y, R0, rgb) { fx.ring(x, y, rgb, R0, 0.6, 12); fx.ring(x, y, [255, 255, 255], R0 * 0.7, 0.4, 5, 0.05); };
  // Bomba de humo (ninja): bocanadas de papel con contorno de tinta que crecen y se deshacen. Pocas y breves: no tapan el juego.
  fx.smoke = function (x, y, r, big) { const n = Math.round((big ? 11 : 6) * lvl()); for (let i = 0; i < n; i++) { const a = R() * 6.28, d = R() * r * 0.6, sp = 30 + R() * (big ? 120 : 60); add({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, g: -40, drag: 0.94, t: 0, life: big ? 0.9 + R() * 0.4 : 0.5 + R() * 0.2, sz: r * (0.28 + R() * 0.22), kind: 'puff', rot: 0, vr: 0, rgb: [226, 218, 200], add: false }); } };
  fx.splat = function (x, y, rgb, n) { for (let i = 0; i < Math.round(n * lvl()); i++) { const a = R() * 6.28, sp = 200 + R() * 300; add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 900, drag: 0.98, t: 0, life: 0.6, sz: 5 + R() * 6, kind: 'blob', rot: 0, vr: 0, rgb, add: false }); } };

  // Advance and drop expired items in place, keeping their order (no splice garbage).
  function age(list, dt) { let j = 0; for (let i = 0; i < list.length; i++) { const r = list[i]; r.t += dt; if (r.t < r.life) list[j++] = r; } list.length = j; }
  fx.update = function (dt) {
    for (let i = fx.parts.length - 1; i >= 0; i--) {
      const p = fx.parts[i]; p.t += dt; if (p.t >= p.life) { fx.parts[i] = fx.parts[fx.parts.length - 1]; fx.parts.pop(); continue; }
      p.vy += p.g * dt; const d = Math.pow(p.drag, dt * 60); p.vx *= d; p.vy *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;if(p.bounce&&p.y>P.H-12){p.y=P.H-12;p.vy=-Math.abs(p.vy)*.57;p.vx*=.8;}
    }
    age(fx.flies, dt); age(fx.stains, dt); age(fx.rings, dt); age(fx.arcs, dt); age(fx.texts, dt); age(fx.shells, dt);
    fx.shakeV *= Math.pow(0.0009, dt); if (fx.shakeV < 0.15) fx.shakeV = 0; fx.flash = Math.max(0, fx.flash - dt * 2.2);
  };
  const ease = (k) => 1 - Math.pow(1 - k, 3);
  const shellOrb = { id: 7, type: 'normal', age: 1, life: 10, color: 0, vis: 1, vx: 0, vy: 0 }, shellOpts = { preview: true, impact: 0 }, fonts = [];
  // Manchas impresas: se dibujan debajo de las bolitas, con multiplicar, como tinta sobre papel.
  fx.drawUnder = function (ctx) {
    if (!fx.stains.length) return;
    ctx.save(); ctx.globalCompositeOperation = 'multiply';
    for (const s of fx.stains) {
      const k = s.t / s.life, grow = 0.7 + 0.3 * ease(Math.min(1, k * 6)); ctx.globalAlpha = 0.55 * (1 - k * k); ctx.fillStyle = s.style;
      ctx.beginPath(); const n = s.pts.length;
      for (let i = 0; i <= n; i++) { const a = s.rot + (i / n) * 6.2832, rr = s.r * s.pts[i % n] * grow; i ? ctx.lineTo(s.x + Math.cos(a) * rr, s.y + Math.sin(a) * rr) : ctx.moveTo(s.x + Math.cos(a) * rr, s.y + Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill();
      for (const d of s.drops) { ctx.beginPath(); ctx.arc(s.x + d[0] * s.r * grow, s.y + d[1] * s.r * grow, s.r * d[2], 0, 6.2832); ctx.fill(); }
    }
    ctx.restore();
  };
  fx.draw = function (ctx) {
    for(const h of fx.shells){const k=h.t/h.life;ctx.save();ctx.globalAlpha=(1-k)*.64;shellOrb.color=h.ci;shellOrb.vx=h.vx;shellOrb.vy=h.vy;shellOpts.impact=Math.sin(k*Math.PI);P.drawOrb(ctx,shellOrb,h.x,h.y,h.r*(1+k*.19),h.t*12,h.matId,shellOpts);ctx.restore();}

    const INK = P.INK, PAPER = P.PAPER, INK_SH = 'rgba(34,29,51,.28)', PAPER_SOFT = 'rgba(243,234,214,.55)';
    let op = null, cap = null; // skip re-setting unchanged state (save/restore inside a branch restores the same values)

    for (const p of fx.parts) {
      const k = p.t / p.life, a = 1 - k * k; ctx.globalAlpha = a; const want = p.add ? 'multiply' : 'source-over'; if (want !== op) ctx.globalCompositeOperation = op = want;
      const s = p.sz * (p.kind === 'smoke' ? 1 + k * 1.4 : p.kind === 'ember' ? 1 - k * 0.6 : 1);
      if (p.kind === 'ink') { const ang = Math.atan2(p.vy, p.vx), st = 1 + Math.min(1.4, Math.hypot(p.vx, p.vy) / 420), r0 = s * (1 - k * 0.35); ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(ang); ctx.fillStyle = p.f2; ctx.beginPath(); ctx.ellipse(r0 * 0.18, r0 * 0.22, r0 * st, r0 * 0.78, 0, 0, 6.2832); ctx.fill(); ctx.fillStyle = p.f; ctx.beginPath(); ctx.ellipse(0, 0, r0 * st, r0 * 0.78, 0, 0, 6.2832); ctx.fill(); ctx.restore(); }
      else if (p.kind === 'shard') { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.beginPath(); ctx.moveTo(s, 0); ctx.lineTo(-s * 0.6, s * 0.7); ctx.lineTo(-s * 0.4, -s * 0.8); ctx.closePath(); ctx.fillStyle = INK_SH; ctx.translate(s * 0.14, s * 0.18); ctx.fill(); ctx.translate(-s * 0.14, -s * 0.18); ctx.fillStyle = p.f; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.2, s * 0.14); ctx.lineJoin = 'round'; ctx.stroke(); ctx.strokeStyle = PAPER; ctx.lineWidth = Math.max(1, s * 0.12); ctx.beginPath(); ctx.moveTo(s * 0.55, -s * 0.05); ctx.lineTo(-s * 0.25, -s * 0.5); ctx.stroke(); ctx.restore(); }
      else if (p.kind === 'blob') { const rr = s * (1 - k * 0.4); ctx.fillStyle = INK_SH; ctx.beginPath(); ctx.arc(p.x + rr * 0.16, p.y + rr * 0.2, rr, 0, 6.2832); ctx.fill(); ctx.fillStyle = p.f; ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, 6.2832); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.2, rr * 0.16); ctx.stroke(); ctx.fillStyle = PAPER; ctx.beginPath(); ctx.arc(p.x - rr * 0.32, p.y - rr * 0.32, rr * 0.24, 0, 6.2832); ctx.fill(); }
      else if (p.kind === 'drop') { const ang = Math.atan2(p.vy, p.vx), st = 1 + Math.min(0.9, Math.hypot(p.vx, p.vy) / 700); ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(ang); ctx.beginPath(); ctx.arc(0, 0, s * 0.72, -1.5708, 1.5708); ctx.quadraticCurveTo(-s * st * 0.6, s * 0.45, -s * st * 1.35, 0); ctx.quadraticCurveTo(-s * st * 0.6, -s * 0.45, 0, -s * 0.72); ctx.closePath(); ctx.fillStyle = p.f; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.1, s * 0.16); ctx.lineJoin = 'round'; ctx.stroke(); ctx.fillStyle = PAPER; ctx.beginPath(); ctx.ellipse(s * 0.05, -s * 0.28, s * 0.3, s * 0.14, 0, 0, 6.2832); ctx.fill(); ctx.restore(); }
      else if (p.kind === 'ember') { ctx.fillStyle = p.f; ctx.beginPath(); ctx.arc(p.x, p.y, s * 1.8, 0, 6.2832); ctx.fill(); ctx.fillStyle = p.f2; ctx.beginPath(); ctx.arc(p.x - s * 0.3, p.y - s * 0.3, s * 0.7, 0, 6.2832); ctx.fill(); }
      else if (p.kind === 'star') { ctx.fillStyle = p.f; P.drawStar(ctx, p.x, p.y, s, 4, 0.3); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1, s * 0.12); ctx.lineJoin = 'round'; ctx.stroke(); }
      else if (p.kind === 'bubble') { ctx.fillStyle = PAPER_SOFT; ctx.beginPath(); ctx.arc(p.x, p.y, s, 0, 6.2832); ctx.fill(); ctx.strokeStyle = p.f; ctx.lineWidth = Math.max(2, s * 0.18); ctx.stroke(); ctx.fillStyle = PAPER; ctx.beginPath(); ctx.ellipse(p.x - s * 0.36, p.y - s * 0.38, s * 0.26, s * 0.14, -0.7, 0, 6.2832); ctx.fill(); }
      else if (p.kind === 'spark') { const L = Math.min(60, Math.hypot(p.vx, p.vy) * 0.045 + 6), ang = Math.atan2(p.vy, p.vx); ctx.strokeStyle = p.f; ctx.lineWidth = s; if (cap !== 'round') ctx.lineCap = cap = 'round'; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - Math.cos(ang) * L, p.y - Math.sin(ang) * L); ctx.stroke(); }
      else if (p.kind === 'puff') { const rr = s * (0.7 + k * 0.8); ctx.globalAlpha = a * 0.9; ctx.fillStyle = 'rgba(226,218,200,1)'; ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, 6.2832); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1, rr * 0.07); ctx.stroke(); }
      else if (p.kind === 'smoke') { ctx.globalAlpha = a * 0.35; ctx.fillStyle = p.f; ctx.beginPath(); ctx.arc(p.x, p.y, s, 0, 6.2832); ctx.fill(); }
      else if (p.kind === 'twinkle') { const ts = s * Math.sin(k * 3.14); ctx.fillStyle = 'rgba(255,210,26,1)'; P.drawStar(ctx, p.x, p.y, ts, 4, 0.16); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1, ts * 0.08); ctx.stroke(); }
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    if (fx.rings.length) ctx.globalCompositeOperation = 'multiply';
    for (const r of fx.rings) { if (r.t < 0) continue; const k = r.t / r.life, e = ease(k); ctx.globalAlpha = (1 - k) * 0.9; ctx.strokeStyle = r.style; ctx.lineWidth = r.w * (1 - k) + 1; ctx.beginPath(); ctx.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * e, 0, 6.2832); ctx.stroke(); }
    ctx.globalAlpha = 1;
    if (fx.arcs.length) { ctx.globalCompositeOperation = 'multiply'; ctx.lineJoin = 'round'; }
    for (const a of fx.arcs) { const k = a.t / a.life, pts = a.pts; ctx.globalAlpha = 1 - k; ctx.strokeStyle = a.style; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.stroke(); ctx.strokeStyle = 'rgba(34,29,51,.9)'; ctx.lineWidth = 2.5; ctx.stroke(); }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    if (fx.texts.length) { ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 5; ctx.lineJoin = 'round'; }
    for (const t of fx.texts) { const k = t.t / t.life, e = ease(Math.min(1, k * 2)), px = Math.round(t.size * (0.7 + 0.3 * e)); ctx.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3; ctx.font = fonts[px] || (fonts[px] = '900 ' + px + 'px ' + P.DISPLAY_FONT); const y = t.y - 60 * e; const off = Math.max(2, px * 0.08); ctx.fillStyle = P.INK; ctx.fillText(t.str, t.x + off, y + off); ctx.strokeStyle = P.INK; ctx.strokeText(t.str, t.x, y); ctx.fillStyle = t.style; ctx.fillText(t.str, t.x, y); }
    ctx.globalAlpha = 1;
    for (const f of fx.flies) { const k = ease(f.t / f.life), x = f.x + (f.tx - f.x) * k, y = f.y + (f.ty - f.y) * k - Math.sin(k * 3.14) * 90; P.drawCoin(ctx, x, y, 22 * (1 - k * 0.45), f.t * 6, f.s); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
