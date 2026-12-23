/* POPLI modo libre: pantalla, entrada táctil, sensores y panel de ajustes del sandbox.
   No da puntos, monedas ni progreso, y no necesita conexión. La física está en sandbox.js; la inclinación, en tilt.js. */
(function () {
  'use strict';
  const P = window.P, UI = P.UI, SB = P.sandbox, $ = (s) => document.querySelector(s), $$ = (s) => document.querySelectorAll(s);
  const cv = $('#cv'), screen = () => document.body.dataset.screen;
  const S = Object.assign({}, P.SANDBOX.defaults, P.store.obj('sandbox'));
  for (const k of Object.keys(S)) if (!(k in P.SANDBOX.defaults)) delete S[k];
  let world = null, preview = null, simTilt = { on: false, x: 0, y: 0 }, refillT = 0, lastSqueezeSnd = 0, statusMsg = '';
  const pointers = new Map(); // id -> {x, y, sx, sy, t0, orb, hold, moved, crush}
  const sensor = P.makeTiltSensor(window, { onStatus: onSensor, filter: { sens: S.sensitivity, dz: S.deadzone, invert: !!S.invert } });

  const save = () => { if (!preview) P.store.set('sandbox', S); };
  const unlockedMats = () => { const lvl = P.levelFromXp((UI.profile && UI.profile().xp) || 0).level; return P.MATERIALS.filter((m) => P.matUnlocked(m, lvl)).map((m) => m.id); };
  function matFor() {
    if (preview) return preview.mat;
    if (S.material === 'mixed') { const l = unlockedMats(); return l[Math.floor(Math.random() * l.length)] || 'tinta'; }
    return P.settings.material || 'tinta';
  }

  // ---------- Entrar y salir ----------
  function enter(opts) {
    opts = opts || {}; preview = opts.preview ? { mat: opts.mat, back: opts.back || 'shop' } : null;
    world = SB.create(preview ? Object.assign({}, S, { count: 10, refill: 1 }) : S);
    world.top = 0; SB.fill(world, world.settings.count, matFor); refillT = 0;
    $('#sbPreview').hidden = !preview; if (preview) $('#sbPreview').innerHTML = '<b>Vista previa: ' + (P.MAT[preview.mat] || {}).name + '</b><span>Tócalas, arrástralas y escúchalas. Sin monedas ni progreso.</span>';
    syncPanel(); setTool(S.tool); applyGravityMode(); P.fx.clear();
    P.audio.resume(); P.audio.musicStart();
  }
  function leave() { sensor.stop(); pointers.clear(); if (world) world.tools.clear(); P.audio.musicStop(); closePanel(); }
  const show = UI.show;
  UI.show = function (id, opts) {
    const was = screen(); if (was === 'sandbox' && id !== 'sandbox') leave();
    show(id); if (id === 'sandbox' && was !== 'sandbox') enter(opts || pendingOpts); pendingOpts = null;
  };
  let pendingOpts = null;
  P.sandboxUI = {
    open(opts) { pendingOpts = opts || null; UI.show('sandbox'); },
    get world() { return world; }, settings: S, sensor, simTilt,
    update, draw,
  };
  // Segundo plano, bloqueo o llamada: se sueltan los sensores y vuelven al regresar (solo si seguimos aquí).
  document.addEventListener('visibilitychange', () => {
    if (screen() !== 'sandbox') return;
    if (document.hidden) { sensor.stop(); pointers.clear(); world && world.tools.clear(); }
    else if (S.gravityMode === 'tilt') sensor.start();
  });

  // ---------- Gravedad ----------
  function onSensor(s) {
    statusMsg = s === 'live' ? 'Inclinación activa' : s === 'waiting' ? 'Buscando el sensor…' : s === 'denied' ? 'Sin permiso para el sensor' : s === 'unavailable' ? 'Este dispositivo no da datos de inclinación' : '';
    if ((s === 'unavailable' || s === 'denied') && S.gravityMode === 'tilt' && !simTilt.on) { UI.toast(statusMsg + ': usa la dirección manual o la simulación'); }
    renderStatus();
  }
  function applyGravityMode() {
    sensor.state.sens = S.sensitivity; sensor.state.dz = S.deadzone; sensor.state.invert = !!S.invert;
    if (S.gravityMode === 'tilt' && screen() === 'sandbox' && !simTilt.on) sensor.start(); else sensor.stop();
    renderStatus();
  }
  function gravityTarget() {
    if (S.gravityMode === 'zero') return { x: 0, y: 0 };
    if (S.gravityMode === 'manual') { const a = S.manualAngle * Math.PI / 180; return { x: Math.cos(a), y: Math.sin(a) }; }
    if (S.gravityMode === 'tilt') {
      if (simTilt.on) return P.tiltMath.deadzone({ x: simTilt.x * S.sensitivity, y: simTilt.y * S.sensitivity }, S.deadzone);
      // Mientras el sensor no da datos (o no existe), la gravedad sigue hacia abajo: nada queda flotando sin explicación.
      return sensor.status === 'live' ? sensor.output() : { x: 0, y: 1 };
    }
    return { x: 0, y: 1 };
  }
  function renderStatus() {
    const el = $('#sbStatus'); if (!el) return;
    const sim = S.gravityMode === 'tilt' && simTilt.on;
    el.textContent = S.gravityMode === 'tilt' ? (sim ? 'SIMULACIÓN DE INCLINACIÓN (no es el sensor)' : statusMsg || 'Inclinación') : S.gravityMode === 'manual' ? 'Dirección manual' : S.gravityMode === 'zero' ? 'Gravedad cero' : 'Gravedad normal';
    el.classList.toggle('sim', sim); $('#sbCalib').hidden = S.gravityMode !== 'tilt';
  }

  // ---------- Bucle ----------
  function update(dt) {
    if (!world) return;
    const tg = gravityTarget(), k = 1 - Math.exp(-dt * 5); // la gravedad cambia de forma progresiva, sin tirones
    SB.setGravity(world, { x: world.g.x + (tg.x - world.g.x) * k, y: world.g.y + (tg.y - world.g.y) * k });
    // Aplastar con el dedo (herramienta) o con dos dedos.
    for (const p of pointers.values()) if (p.crush && p.crush.orb && world.orbs.includes(p.crush.orb)) {
      if (p.crush.mode === 'hold') { p.crush.k += dt * 1.15; squeeze(p.crush.orb, p.crush.k, p.x); }
    }
    SB.step(world, dt);
    // Las bolitas arrastradas que se fusionaron pasan el dedo a la bolita nueva.
    for (const p of pointers.values()) if (p.hold && (!p.orb || !world.orbs.includes(p.orb))) p.orb = world.orbs.find((o) => o.held === p.hold) || null;
    if (world.settings.refill && world.orbs.length < world.settings.count) {
      refillT -= dt; if (refillT <= 0) { refillT = 0.35; const g = world.g, gx = Math.abs(g.x) > 0.3 ? -Math.sign(g.x) : 0, gy = Math.abs(g.y) > 0.3 ? -Math.sign(g.y) : (gx ? 0 : -1);
        const x = gx ? (gx < 0 ? 70 : P.W - 70) : 120 + Math.random() * (P.W - 240), y = gy ? (gy < 0 ? 70 : P.H - 70) : 120 + Math.random() * (P.H - 240);
        SB.add(world, { x, y, mat: matFor(), vx: (Math.random() - 0.5) * 120, vy: (Math.random() - 0.5) * 120 }); }
    }
    events();
    const c = $('#sbCompass'); if (c) { const m = Math.hypot(world.g.x, world.g.y); c.style.setProperty('--a', Math.atan2(world.g.y, world.g.x) + 'rad'); c.style.setProperty('--m', Math.min(1, m).toFixed(2)); }
  }
  function squeeze(o, k, x) {
    const popped = SB.squeeze(world, o, k);
    if (!popped && P.settings.sound && performance.now() - lastSqueezeSnd > 90) { lastSqueezeSnd = performance.now(); P.audio.squeeze(x, o.squeeze); }
    return popped;
  }
  function events() {
    const fx = P.fx;
    for (const e of world.events) {
      if (e.t === 'pop') {
        const chain = e.cause !== 'tap' && e.cause !== 'crush', hex = P.colorHex(e.color);
        const variant = e.cause === 'crush' && (P.FEEL.byMat[e.mat] || []).includes('squish') ? 'squish' : P.feel.pick(e.mat, { chain }), mod = variant && P.FEEL.mods[variant];
        fx.burst(e.mat, e.x, e.y, hex, { r: e.r, vx: e.vx, vy: e.vy, chain, variant, scale: Math.min(1.4, e.r / 50) });
        P.audio.pop(e.mat, e.depth * 2, e.x, 'normal', chain, { r: e.r, special: mod && mod.snd }); P.feel.haptic(e.cause === 'crush' ? 'crush' : 'pop', { mat: e.mat, chain, variant });
      } else if (e.t === 'knock') { P.audio.knock(e.mat, e.x, e.k); if (e.k > 0.55) P.feel.haptic('knock', { chain: true }); }
      else if (e.t === 'fuse') { fx.ring(e.x, e.y, P.hex2rgb(P.colorHex(e.color)), e.r * 1.6, 0.4, 5); if (e.max) fx.text(e.x, e.y - e.r - 20, 'TAMAÑO MÁXIMO', P.INK_RGB, 18); P.audio.fuse(e.x, e.r > 80); P.feel.haptic('fuse'); }
      else if (e.t === 'arc') { fx.arc(e.x1, e.y1, e.x2, e.y2, P.hex2rgb(P.colorHex(e.color))); P.audio.arc(e.x1); }
      else if (e.t === 'shards') fx.ring(e.x, e.y, [255, 255, 255], 90, 0.25, 3);
    }
    world.events.length = 0;
  }
  function draw(ctx, t) {
    if (!world) return;
    ctx.save(); ctx.setLineDash([6, 10]); ctx.lineWidth = 2;
    for (const wl of world.wells) { ctx.strokeStyle = 'rgba(34,29,51,.35)'; ctx.beginPath(); ctx.arc(wl.x, wl.y, wl.r * (0.6 + 0.4 * wl.t), 0, 6.2832); ctx.stroke(); }
    for (const tl of world.tools.values()) { ctx.strokeStyle = tl.kind === 'magnet' ? 'rgba(31,111,209,.55)' : 'rgba(240,65,79,.55)'; ctx.lineDashOffset = (tl.kind === 'magnet' ? 1 : -1) * t * 30; ctx.beginPath(); ctx.arc(tl.x, tl.y, P.SANDBOX.magnetRadius, 0, 6.2832); ctx.stroke(); ctx.lineDashOffset = 0; ctx.setLineDash([]); ctx.fillStyle = P.INK; ctx.beginPath(); ctx.arc(tl.x, tl.y, 7, 0, 6.2832); ctx.fill(); ctx.setLineDash([6, 10]); }
    ctx.restore();
    P.fx.drawUnder(ctx);
    for (const o of world.orbs) {
      const sq = o.squeeze || 0;
      ctx.save();
      if (sq > 0) { ctx.translate(o.x, o.y); ctx.scale(1 + sq * 0.55, 1 - sq * 0.5); ctx.translate(-o.x, -o.y); }
      if (o.heat > 0) { ctx.strokeStyle = 'rgba(226,88,15,' + (0.6 * o.heat) + ')'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 1.12, 0, 6.2832); ctx.stroke(); }
      if (o.slowT > 0) { ctx.strokeStyle = 'rgba(31,111,209,.45)'; ctx.lineWidth = 3; ctx.setLineDash([4, 6]); ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 1.15, 0, 6.2832); ctx.stroke(); ctx.setLineDash([]); }
      P.drawOrb(ctx, o, o.x, o.y, o.r, t, o.mat, NOOPT);
      if (o.held) { ctx.strokeStyle = P.INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 1.1, 0, 6.2832); ctx.stroke(); }
      ctx.restore();
    }
  }
  const NOOPT = Object.freeze({});

  // ---------- Entrada ----------
  const toW = (e) => P.app.toWorld(e.clientX, e.clientY);
  function setTool(t) { S.tool = ['hand', 'magnet', 'repel', 'crush'].includes(t) ? t : 'hand'; $$('#sbTools [data-tool]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tool === S.tool)); save(); }
  cv.addEventListener('pointerdown', (e) => {
    if (screen() !== 'sandbox' || !world) return; if (e.pointerType === 'mouse' && e.button !== 0) return;
    P.audio.resume(); const p = toW(e), rec = { x: p.x, y: p.y, sx: p.x, sy: p.y, t0: performance.now(), orb: null, hold: null, moved: 0, crush: null };
    pointers.set(e.pointerId, rec);
    // Dos dedos sobre la misma bolita (o a su alrededor): aplastar. El arrastre del primer dedo se cancela.
    if (pointers.size === 2 && S.tool === 'hand') {
      const [a, b] = [...pointers.values()], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, o = SB.find(world, mx, my, 40) || (a.orb && world.orbs.includes(a.orb) ? a.orb : null);
      if (o && Math.hypot(a.x - b.x, a.y - b.y) < o.r * 4.5) { for (const q of [a, b]) { if (q.orb) { q.orb.held = null; q.orb = null; q.hold = null; } } const d0 = Math.max(40, Math.hypot(a.x - b.x, a.y - b.y)); a.crush = { mode: 'pinch', orb: o, d0, peer: b }; b.crush = { mode: 'pinch', orb: o, d0, peer: a }; return; }
    }
    if (S.tool === 'magnet' || S.tool === 'repel') { SB.setTool(world, e.pointerId, { x: p.x, y: p.y, kind: S.tool }); return; }
    const o = SB.find(world, p.x, p.y, 14);
    if (S.tool === 'crush') { if (o) rec.crush = { mode: 'hold', orb: o, k: 0 }; return; }
    if (o) { rec.orb = o; rec.hold = { x: p.x, y: p.y, ox: o.x - p.x, oy: o.y - p.y }; o.held = rec.hold; }
    else { // toque en vacío: una onda pequeña aparta a las cercanas
      for (const q of world.orbs) { const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1; if (d < 220) { const f = (1 - d / 220) * 520 / Math.sqrt(q.m); q.vx += dx / d * f; q.vy += dy / d * f; } }
      P.fx.ring(p.x, p.y, P.INK_RGB, 120, 0.35, 3); P.audio.whiff(p.x);
    }
  });
  cv.addEventListener('pointermove', (e) => {
    const rec = pointers.get(e.pointerId); if (!rec || screen() !== 'sandbox') return;
    const p = toW(e); rec.moved = Math.max(rec.moved, Math.hypot(p.x - rec.sx, p.y - rec.sy)); rec.x = p.x; rec.y = p.y;
    if (rec.hold) { rec.hold.x = p.x; rec.hold.y = p.y; }
    const tl = world.tools.get(e.pointerId); if (tl) { tl.x = p.x; tl.y = p.y; }
    if (rec.crush && rec.crush.mode === 'pinch' && world.orbs.includes(rec.crush.orb)) {
      const peer = rec.crush.peer, d = Math.hypot(rec.x - peer.x, rec.y - peer.y), k = Math.max(0, (rec.crush.d0 - d) / rec.crush.d0) * 1.25;
      squeeze(rec.crush.orb, k, rec.crush.orb.x);
    }
  });
  function up(e) {
    const rec = pointers.get(e.pointerId); if (!rec) return; pointers.delete(e.pointerId);
    if (!world) return; SB.setTool(world, e.pointerId, null);
    if (rec.crush) { SB.release(rec.crush.orb); if (rec.crush.peer) rec.crush.peer.crush = null; return; }
    const o = rec.orb && world.orbs.includes(rec.orb) ? rec.orb : world.orbs.find((q) => q.held === rec.hold);
    if (!o) return; o.held = null;
    // Toque corto sin arrastrar: revienta. Si se arrastró, se suelta y sale lanzada con la velocidad del dedo.
    if (e.type === 'pointerup' && performance.now() - rec.t0 < 260 && rec.moved < 16) SB.pop(world, o, { cause: 'tap' });
  }
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  addEventListener('keydown', (e) => {
    if (screen() !== 'sandbox') return;
    if (e.key === 'Escape') { if ($('#sbPanel').classList.contains('open')) closePanel(); else exit(); return; }
    // Simulación de inclinación para desarrollo y QA (flechas). Solo con la simulación activada.
    if (simTilt.on) { const d = { ArrowLeft: [-0.25, 0], ArrowRight: [0.25, 0], ArrowUp: [0, -0.25], ArrowDown: [0, 0.25] }[e.key]; if (d) { e.preventDefault(); simTilt.x = P.clamp(simTilt.x + d[0], -1, 1); simTilt.y = P.clamp(simTilt.y + d[1], -1, 1); } if (e.key === ' ') { simTilt.x = 0; simTilt.y = 0; } }
  });

  // ---------- Panel ----------
  function exit() { UI.show(preview ? preview.back : 'home'); }
  function openPanel() { $('#sbPanel').classList.add('open'); $('#sbPanel').setAttribute('aria-hidden', 'false'); $('#sbOpen').setAttribute('aria-expanded', 'true'); }
  function closePanel() { const el = $('#sbPanel'); if (!el) return; el.classList.remove('open'); el.setAttribute('aria-hidden', 'true'); $('#sbOpen').setAttribute('aria-expanded', 'false'); }
  function syncPanel() {
    $$('#sbPanel [data-s]').forEach((el) => { const k = el.dataset.s; if (el.type === 'checkbox') el.checked = !!S[k]; else el.value = S[k]; const out = el.nextElementSibling; if (out && out.tagName === 'OUTPUT') out.textContent = fmtOut(k, S[k]); });
    $('#sbSim').checked = simTilt.on; manualDial(); moods();
    $('#sbPanel').classList.toggle('mode-tilt', S.gravityMode === 'tilt'); $('#sbPanel').classList.toggle('mode-manual', S.gravityMode === 'manual');
  }
  const fmtOut = (k, v) => k === 'count' ? String(v) : k === 'deadzone' ? Math.round(v * 100) + '%' : '×' + (+v).toFixed(2);
  function moods() {
    const sel = $('#sbMood'); if (!sel || !P.audio.MOODS) return;
    sel.innerHTML = '<option value="-1">Automático</option>' + P.audio.MOODS.filter((m) => P.audio.moodAllowed(m.i)).map((m) => '<option value="' + m.i + '">' + m.name + '</option>').join('');
    sel.value = String(P.settings.musicMood);
  }
  function manualDial() { const d = $('#sbDial'); if (d) d.style.setProperty('--a', S.manualAngle + 'deg'); }
  $('#sbOpen').addEventListener('click', () => ($('#sbPanel').classList.contains('open') ? closePanel() : openPanel()));
  $('#sbClose').addEventListener('click', closePanel);
  $('#sbExit').addEventListener('click', exit);
  $$('#sbTools [data-tool]').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));
  $('#sbAdd').addEventListener('click', () => { if (world) { for (let i = 0; i < 6; i++) SB.add(world, { mat: matFor(), y: 80 + Math.random() * 200 }); } });
  $('#sbCalib').addEventListener('click', () => { if (simTilt.on) { simTilt.x = 0; simTilt.y = 0; } else sensor.calibrate(); UI.toast('Posición actual = sin inclinación'); });
  $$('#sbPanel [data-s]').forEach((el) => el.addEventListener('input', () => {
    const k = el.dataset.s; S[k] = el.type === 'checkbox' ? (el.checked ? 1 : 0) : el.tagName === 'SELECT' ? el.value : +el.value;
    const out = el.nextElementSibling; if (out && out.tagName === 'OUTPUT') out.textContent = fmtOut(k, S[k]);
    if (world && !preview) Object.assign(world.settings, S);
    if (['gravityMode', 'sensitivity', 'deadzone', 'invert'].includes(k)) applyGravityMode();
    if (k === 'gravityMode') syncPanel();
    save();
  }));
  $$('#sbPanel [data-preset]').forEach((b) => b.addEventListener('click', () => {
    const v = b.dataset.preset; if (v === 'zero') S.gravityMode = 'zero'; else { S.strength = +v; if (S.gravityMode === 'zero') S.gravityMode = 'down'; }
    if (world && !preview) Object.assign(world.settings, S); syncPanel(); applyGravityMode(); save();
  }));
  $('#sbSim').addEventListener('input', (e) => { simTilt.on = e.target.checked; simTilt.x = 0; simTilt.y = 0; if (simTilt.on) { S.gravityMode = 'tilt'; syncPanel(); } applyGravityMode(); });
  $('#sbMood').addEventListener('input', (e) => { P.settings.musicMood = +e.target.value; P.saveSettings(); P.audio.musicStop(); P.audio.musicStart(); });
  // Dirección manual: se arrastra sobre el dial y la flecha apunta hacia donde caen las bolitas.
  const dial = $('#sbDial');
  const dialSet = (e) => { const b = dial.getBoundingClientRect(), a = Math.atan2(e.clientY - (b.top + b.height / 2), e.clientX - (b.left + b.width / 2)); S.manualAngle = Math.round(a * 180 / Math.PI); if (S.gravityMode !== 'manual') { S.gravityMode = 'manual'; syncPanel(); applyGravityMode(); } manualDial(); save(); };
  dial.addEventListener('pointerdown', (e) => { dial.setPointerCapture(e.pointerId); dialSet(e); });
  dial.addEventListener('pointermove', (e) => { if (dial.hasPointerCapture(e.pointerId)) dialSet(e); });
  dial.addEventListener('keydown', (e) => { const d = { ArrowLeft: -15, ArrowRight: 15 }[e.key]; if (d) { e.preventDefault(); S.manualAngle = (S.manualAngle + d + 360) % 360; S.gravityMode = 'manual'; syncPanel(); applyGravityMode(); save(); } });
  $('#sbClear').addEventListener('click', () => { if (world) SB.clear(world); });
  $('#sbReset').addEventListener('click', () => { if (!world) return; SB.clear(world); SB.fill(world, world.settings.count, matFor); });
  $('#sbDefaults').addEventListener('click', () => { Object.assign(S, P.SANDBOX.defaults); simTilt.on = false; if (world && !preview) Object.assign(world.settings, S); syncPanel(); setTool('hand'); applyGravityMode(); save(); UI.toast('Valores predeterminados restaurados'); });
})();
