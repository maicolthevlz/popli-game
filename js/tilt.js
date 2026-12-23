/* POPLI tilt: gravedad del modo libre a partir del acelerómetro del teléfono.
   La matemática (ejes, filtro, zona muerta, calibración) no toca el DOM y se prueba en node. El lector de sensores
   recibe la ventana por parámetro, así también se prueba con una ventana falsa. */
(function (root) {
  'use strict';
  const P = (root.P = root.P || {});
  const G0 = 9.81;

  // accelerationIncludingGravity mide la reacción a la gravedad en ejes del aparato (x a la derecha, y hacia arriba
  // en vertical natural). Devuelve hacia dónde "cae" algo en la pantalla, con y hacia abajo y en unidades de g.
  // angle: screen.orientation.angle (0, 90, 180, 270). invert: algunos navegadores antiguos dan el signo al revés.
  function toScreen(ax, ay, angle, invert) {
    const s = invert ? -1 : 1, gx = -ax * s, gy = -ay * s; // gravedad en ejes del aparato
    let x, y;
    switch (((angle % 360) + 360) % 360) {
      case 90: x = -gy; y = -gx; break;   // apaisado con la parte de arriba del teléfono a la izquierda
      case 180: x = -gx; y = gy; break;
      case 270: x = gy; y = gx; break;    // apaisado con la parte de arriba a la derecha
      default: x = gx; y = -gy;
    }
    return { x: x / G0, y: y / G0 };
  }

  // Zona muerta radial con salida continua: dentro no hay fuerza y, al salir, empieza desde 0 (sin saltos).
  function deadzone(v, dz) {
    const m = Math.hypot(v.x, v.y); if (m <= dz || m === 0) return { x: 0, y: 0 };
    const k = (m - dz) / (1 - dz) / m; return { x: v.x * k, y: v.y * k };
  }

  // Estado del filtro: suaviza con paso bajo, descarta golpes bruscos (más de maxJump g de un tirón se limita)
  // y aplica calibración, zona muerta, sensibilidad y un tope de 1 g.
  P.tiltMath = {
    toScreen, deadzone,
    create(o) { return Object.assign({ fx: 0, fy: 0, cx: 0, cy: 0, ready: false, tau: 0.12, maxJump: 0.35, dz: 0.06, sens: 1, invert: false }, o || {}); },
    feed(st, ax, ay, angle, dt) {
      if (!Number.isFinite(ax) || !Number.isFinite(ay)) return st;
      const v = toScreen(ax, ay, angle, st.invert);
      if (!st.ready) { st.fx = v.x; st.fy = v.y; st.ready = true; return st; }
      const dx = v.x - st.fx, dy = v.y - st.fy, d = Math.hypot(dx, dy), lim = d > st.maxJump ? st.maxJump / d : 1;
      const k = 1 - Math.exp(-Math.max(0, dt) / st.tau);
      st.fx += dx * lim * k; st.fy += dy * lim * k; return st;
    },
    // La posición actual pasa a ser la neutra (sin inclinación).
    calibrate(st) { st.cx = st.fx; st.cy = st.fy; return st; },
    // Vector de gravedad final en [-1, 1] por eje, con módulo ≤ 1.
    output(st) {
      let v = deadzone({ x: st.fx - st.cx, y: st.fy - st.cy }, st.dz); v = { x: v.x * st.sens, y: v.y * st.sens };
      const m = Math.hypot(v.x, v.y); return m > 1 ? { x: v.x / m, y: v.y / m } : v;
    },
  };

  // Lector de sensores con ciclo de vida explícito: start() añade listeners, stop() los quita (al salir del modo,
  // al pausar o al pasar a segundo plano). Detecta si no llega ningún dato útil en `timeout` ms.
  P.makeTiltSensor = function (win, opts) {
    opts = opts || {};
    const st = P.tiltMath.create(opts.filter), timeout = opts.timeout || 1500;
    let on = false, last = 0, gotData = false, timer = null, status = 'off', onStatus = opts.onStatus || (() => {});
    const now = () => (win.performance ? win.performance.now() : Date.now());
    const angle = () => { const so = win.screen && win.screen.orientation; return so && Number.isFinite(so.angle) ? so.angle : Number.isFinite(win.orientation) ? win.orientation : 0; };
    const set = (s) => { if (s !== status) { status = s; onStatus(s); } };
    function motion(e) {
      const a = e && e.accelerationIncludingGravity; if (!a || a.x == null || a.y == null) return;
      const t = now(), dt = last ? Math.min(0.1, (t - last) / 1000) : 0.016; last = t;
      P.tiltMath.feed(st, +a.x, +a.y, angle(), dt);
      if (!gotData) { gotData = true; set('live'); }
    }
    function orient(e) { // respaldo si el navegador solo da orientación: beta/gamma en grados
      if (gotData || !e || e.beta == null || e.gamma == null) return;
      const b = e.beta * Math.PI / 180, g = e.gamma * Math.PI / 180;
      motion({ accelerationIncludingGravity: { x: -Math.sin(g) * G0 * Math.cos(b), y: Math.sin(b) * G0 } });
    }
    const api = {
      state: st, get status() { return status; },
      async start() {
        if (on) return status; on = true; gotData = false; last = 0;
        const DM = win.DeviceMotionEvent;
        if (!DM && !win.DeviceOrientationEvent) { on = false; set('unavailable'); return status; }
        // iOS pide permiso desde un gesto del usuario; Android no tiene diálogo para esto.
        if (DM && typeof DM.requestPermission === 'function') {
          try { const r = await DM.requestPermission(); if (r !== 'granted') { on = false; set('denied'); return status; } } catch (e) { on = false; set('denied'); return status; }
        }
        win.addEventListener('devicemotion', motion); win.addEventListener('deviceorientation', orient);
        set('waiting'); clearTimeout(timer); timer = setTimeout(() => { if (on && !gotData) { api.stop(); set('unavailable'); } }, timeout);
        return status;
      },
      stop() {
        clearTimeout(timer); timer = null;
        if (on) { win.removeEventListener('devicemotion', motion); win.removeEventListener('deviceorientation', orient); }
        on = false; if (status === 'live' || status === 'waiting') set('off');
      },
      calibrate() { P.tiltMath.calibrate(st); },
      output() { return gotData ? P.tiltMath.output(st) : { x: 0, y: 0 }; },
      get active() { return on; },
    };
    return api;
  };
})(typeof window !== 'undefined' ? window : globalThis);
