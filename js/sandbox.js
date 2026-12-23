/* POPLI sandbox: física del modo libre. Sin DOM, se prueba en node.
   No es determinista (no lo necesita: no puntúa, no da monedas ni progreso y no se graba). Usa su propio azar.
   Las propiedades físicas de los materiales solo actúan aquí: en los modos con puntos el material es cosmético. */
(function (root) {
  'use strict';
  const P = (root.P = root.P || {});
  const W = P.W || 1600, H = P.H || 900;

  // Masa relativa, rebote (e), fricción con el suelo/bordes (f), amortiguación del aire (damp, por segundo) y
  // flotación (buoy: fracción de gravedad que se anula). Pensado para que cada material "pese" distinto.
  P.MAT_PHYS = {
    tinta:   { m: 1.0, e: 0.42, f: 0.10, damp: 0.10, buoy: 0 },
    glass:   { m: 1.3, e: 0.58, f: 0.04, damp: 0.06, buoy: 0 },
    jelly:   { m: 0.9, e: 0.22, f: 0.30, damp: 0.35, buoy: 0, absorb: 0.55 },
    bubble:  { m: 0.3, e: 0.62, f: 0.05, damp: 0.55, buoy: 0.72 },
    neon:    { m: 0.8, e: 0.60, f: 0.06, damp: 0.10, buoy: 0 },
    rubber:  { m: 1.0, e: 0.90, f: 0.22, damp: 0.06, buoy: 0 },
    water:   { m: 1.1, e: 0.18, f: 0.02, damp: 0.30, buoy: 0 },
    ceramic: { m: 1.5, e: 0.32, f: 0.18, damp: 0.08, buoy: 0 },
    magma:   { m: 1.6, e: 0.24, f: 0.25, damp: 0.16, buoy: 0 },
    metal:   { m: 2.4, e: 0.40, f: 0.08, damp: 0.04, buoy: 0 },
    galaxy:  { m: 0.7, e: 0.50, f: 0.05, damp: 0.20, buoy: 0.25 },
    energy:  { m: 0.6, e: 0.76, f: 0.05, damp: 0.08, buoy: 0.1 },
    diamond: { m: 1.8, e: 0.62, f: 0.03, damp: 0.05, buoy: 0 },
  };

  // Interacciones entre materiales (Pop Elements), solo con la opción activada. Matriz explícita: qué hace cada
  // material al reventar a sus vecinas. Nada fuera de esta tabla.
  P.ELEMENTS = {
    magma:   { kind: 'heat',    radius: 2.6, desc: 'Calienta a las vecinas: con cadenas activas, las del mismo color revientan después.' },
    energy:  { kind: 'arc',     radius: 4.0, max: 2, desc: 'Descarga a las 2 más cercanas del mismo color.' },
    galaxy:  { kind: 'well',    radius: 4.4, time: 1.2, desc: 'Deja un pozo de gravedad un segundo: atrae a las cercanas.' },
    metal:   { kind: 'impulse', radius: 3.6, power: 1.9, desc: 'Transmite un golpe fuerte a las vecinas.' },
    jelly:   { kind: 'absorb',  radius: 3.0, desc: 'Absorbe el golpe: las vecinas pierden velocidad.' },
    water:   { kind: 'slow',    radius: 3.2, time: 1.5, desc: 'Moja a las vecinas: van más lentas un rato.' },
    glass:   { kind: 'shards',  desc: 'Se parte en dos bolitas pequeñas (una sola vez).' },
    diamond: { kind: 'shards',  desc: 'Se parte en dos bolitas pequeñas (una sola vez).' },
    bubble:  { kind: 'lift',    radius: 3.0, desc: 'Empuja hacia arriba a las vecinas.' },
    rubber:  { kind: 'bounce',  radius: 3.0, power: 1.4, desc: 'Las vecinas salen rebotando.' },
  };

  P.SANDBOX = {
    maxOrbs: 48, minR: 22, maxR: 112, defaultR: [38, 62], maxSpeed: 2400, gravity: 1500,
    fuseSpeed: 240, fuseContact: 0.4, chainDepth: 3, chainMax: 14, chainDelay: 0.12, shockRadius: 3.2,
    magnetRadius: 360, magnetAccel: 4200, magnetMax: 40, knockMin: 260,
    defaults: { count: 18, gravityMode: 'down', strength: 1, sensitivity: 1, deadzone: 0.06, invert: 0, manualAngle: 90,
      bounce: 1, speed: 1, fusion: 1, chains: 1, elements: 1, refill: 1, material: 'equipped', tool: 'hand' },
  };

  P.sandbox = {
    create(settings, rnd) {
      const w = { orbs: [], nid: 1, t: 0, g: { x: 0, y: 1 }, settings: Object.assign({}, P.SANDBOX.defaults, settings || {}), rnd: rnd || Math.random,
        events: [], queue: [], wells: [], tools: new Map(), refillT: 0, chainCount: 0, top: 0 };
      return w;
    },
    // Añade una bolita. mat: material concreto o null para elegir según los ajustes.
    add(w, o) {
      if (w.orbs.length >= P.SANDBOX.maxOrbs) return null;
      const C = P.SANDBOX, R = w.rnd, r = Math.min(C.maxR, Math.max(C.minR, o.r || C.defaultR[0] + R() * (C.defaultR[1] - C.defaultR[0])));
      const mat = o.mat || 'tinta', ph = P.MAT_PHYS[mat] || P.MAT_PHYS.tinta;
      const b = { id: w.nid++, x: clamp(o.x ?? r + R() * (W - 2 * r), r, W - r), y: clamp(o.y ?? r + R() * (H * 0.5), r, H - r), vx: o.vx || 0, vy: o.vy || 0,
        type: 'normal', life: 1e9, vis: 1, phase: R(), r, mat, color: o.color ?? Math.floor(R() * 6), m: ph.m * (r / 50) * (r / 50), age: 0, gen: o.gen || 0, heat: 0, slowT: 0, squeeze: 0, contact: {}, held: null, popAt: 0, depth: 0 };
      b.px = b.x; b.py = b.y; w.orbs.push(b); return b;
    },
    fill(w, n, matFor) { for (let i = 0; i < n; i++) if (!P.sandbox.add(w, { mat: matFor(i) })) break; },
    // Vector de gravedad en [-1,1] (de los sensores, de la dirección manual o fijo hacia abajo).
    setGravity(w, v) { w.g = { x: clamp(v.x, -1, 1), y: clamp(v.y, -1, 1) }; },
    // Herramientas activas (un dedo cada una): {x, y, kind: 'magnet'|'repel'}.
    setTool(w, id, t) { if (t) w.tools.set(id, t); else w.tools.delete(id); },
    find(w, x, y, pad) { let best = null, bd = 1e9; for (const o of w.orbs) { const d = Math.hypot(o.x - x, o.y - y); if (d <= o.r + (pad || 10) && d / o.r < bd) { bd = d / o.r; best = o; } } return best; },

    step(w, dtIn) {
      const S = w.settings, C = P.SANDBOX, dt = Math.min(1 / 30, dtIn) * clamp(S.speed, 0.25, 2), sub = 2, h = dt / sub;
      w.t += dt;
      for (let k = 0; k < sub; k++) { forces(w, h); integrate(w, h); collide(w, h); }
      // Pops programados (cadenas, calor): con profundidad y cantidad limitadas, sin ciclos (cada bolita revienta una vez).
      for (let i = w.queue.length - 1; i >= 0; i--) { const q = w.queue[i]; q.at -= dt; if (q.at <= 0) { w.queue.splice(i, 1); const o = w.orbs.find((b) => b.id === q.id); if (o) P.sandbox.pop(w, o, { cause: q.cause, depth: q.depth }); } }
      for (let i = w.wells.length - 1; i >= 0; i--) { w.wells[i].t -= dt; if (w.wells[i].t <= 0) w.wells.splice(i, 1); }
      if (!w.queue.length) w.chainCount = 0;
      for (const o of w.orbs) { o.age += dt; if (o.slowT > 0) o.slowT -= dt; if (o.heat > 0) o.heat = Math.max(0, o.heat - dt * 0.6); if (!o.crush) o.squeeze = Math.max(0, o.squeeze - dt * 3); }
    },

    // Revienta una bolita: onda que empuja a las vecinas y, según ajustes, cadena e interacción de material.
    pop(w, o, how) {
      how = how || {}; const i = w.orbs.indexOf(o); if (i < 0) return false;
      w.orbs.splice(i, 1); const S = w.settings, C = P.SANDBOX, depth = how.depth || 0;
      w.events.push({ t: 'pop', x: o.x, y: o.y, r: o.r, mat: o.mat, color: o.color, vx: o.vx, vy: o.vy, cause: how.cause || 'tap', depth });
      const el = S.elements ? P.ELEMENTS[o.mat] : null, R = o.r * C.shockRadius * (el && el.kind === 'impulse' ? 1.15 : 1);
      for (const q of w.orbs) {
        const dx = q.x - o.x, dy = q.y - o.y, d = Math.hypot(dx, dy) || 1; if (d > R) continue;
        const f = (1 - d / R) * 900 * (o.r / 50) / Math.sqrt(q.m) * (el && el.kind === 'impulse' ? el.power : 1) * (el && el.kind === 'bounce' ? el.power : 1);
        q.vx += dx / d * f; q.vy += dy / d * f;
      }
      if (el) element(w, o, el, depth);
      // Cadena: vecinas del mismo color dentro de un radio corto, con retardo, profundidad y total limitados.
      if (S.chains && depth < C.chainDepth) {
        for (const q of w.orbs) {
          if (w.chainCount >= C.chainMax) break;
          if (q.color !== o.color || q.popAt || Math.hypot(q.x - o.x, q.y - o.y) > (o.r + q.r) * 1.6) continue;
          q.popAt = 1; w.chainCount++; w.queue.push({ id: q.id, at: C.chainDelay * (1 + depth * 0.4), cause: 'chain', depth: depth + 1 });
        }
      }
      return true;
    },
    // Aplastar: k en [0,1]; a partir de 0,55 revienta.
    squeeze(w, o, k) { o.squeeze = Math.max(o.squeeze, clamp(k, 0, 1)); o.crush = true; if (o.squeeze >= 0.55) { o.crush = false; return P.sandbox.pop(w, o, { cause: 'crush' }); } return false; },
    release(o) { if (o) o.crush = false; },
    clear(w) { w.orbs.length = 0; w.queue.length = 0; w.wells.length = 0; w.chainCount = 0; },
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function element(w, o, el, depth) {
    const S = w.settings, C = P.SANDBOX, R = o.r * (el.radius || 0);
    const near = w.orbs.filter((q) => Math.hypot(q.x - o.x, q.y - o.y) <= R);
    if (el.kind === 'heat') for (const q of near) { q.heat = 1; if (S.chains && q.color === o.color && !q.popAt && depth < C.chainDepth && w.chainCount < C.chainMax) { q.popAt = 1; w.chainCount++; w.queue.push({ id: q.id, at: 0.45, cause: 'heat', depth: depth + 1 }); } }
    else if (el.kind === 'arc') {
      const same = near.filter((q) => q.color === o.color && !q.popAt).sort((a, b) => Math.hypot(a.x - o.x, a.y - o.y) - Math.hypot(b.x - o.x, b.y - o.y)).slice(0, el.max);
      for (const q of same) { w.events.push({ t: 'arc', x1: o.x, y1: o.y, x2: q.x, y2: q.y, color: o.color }); if (depth < C.chainDepth && w.chainCount < C.chainMax) { q.popAt = 1; w.chainCount++; w.queue.push({ id: q.id, at: 0.08, cause: 'arc', depth: depth + 1 }); } }
    }
    else if (el.kind === 'well') w.wells.push({ x: o.x, y: o.y, r: R, t: el.time });
    else if (el.kind === 'absorb') for (const q of near) { q.vx *= 0.4; q.vy *= 0.4; }
    else if (el.kind === 'slow') for (const q of near) q.slowT = el.time;
    else if (el.kind === 'lift') for (const q of near) q.vy -= 520 / Math.sqrt(q.m);
    else if (el.kind === 'shards' && o.gen === 0 && o.r >= 40) {
      for (let s = -1; s <= 1; s += 2) { const a = Math.atan2(o.vy, o.vx || 1) + s * 1.2; P.sandbox.add(w, { x: o.x + Math.cos(a) * o.r * 0.4, y: o.y + Math.sin(a) * o.r * 0.4, r: o.r * 0.6, mat: o.mat, color: o.color, gen: 1, vx: Math.cos(a) * 380, vy: Math.sin(a) * 380 }); }
      w.events.push({ t: 'shards', x: o.x, y: o.y });
    }
  }
  function forces(w, h) {
    const S = w.settings, C = P.SANDBOX, gs = C.gravity * clamp(S.strength, 0, 2);
    let tools = 0;
    for (const o of w.orbs) {
      if (o.held) continue;
      const ph = P.MAT_PHYS[o.mat] || P.MAT_PHYS.tinta, g = gs * (1 - ph.buoy);
      o.vx += w.g.x * g * h; o.vy += w.g.y * g * h;
      // Flotación: lo que no pesa tiende a subir respecto a la gravedad actual.
      if (ph.buoy > 0.5) { o.vx -= w.g.x * gs * (ph.buoy - 0.5) * 0.6 * h; o.vy -= w.g.y * gs * (ph.buoy - 0.5) * 0.6 * h; }
    }
    // Imán y repulsión del dedo: bajan con la distancia, no actúan dentro de la bolita y tienen tope de aceleración.
    for (const t of w.tools.values()) {
      if (t.kind !== 'magnet' && t.kind !== 'repel') continue; let n = 0;
      for (const o of w.orbs) {
        if (o.held || n >= C.magnetMax) continue; const dx = t.x - o.x, dy = t.y - o.y, d = Math.hypot(dx, dy);
        if (d > C.magnetRadius || d < o.r * 0.6) continue; n++;
        const a = C.magnetAccel * (1 - d / C.magnetRadius) / Math.sqrt(o.m) * (t.kind === 'magnet' ? 1 : -1.2) * h;
        o.vx += dx / d * a; o.vy += dy / d * a; if (t.kind === 'magnet' && d < o.r * 1.4) { o.vx *= 0.9; o.vy *= 0.9; }
      }
      tools++;
    }
    for (const wl of w.wells) for (const o of w.orbs) { const dx = wl.x - o.x, dy = wl.y - o.y, d = Math.hypot(dx, dy); if (d > wl.r || d < o.r) continue; const a = 2600 * (1 - d / wl.r) * h; o.vx += dx / d * a; o.vy += dy / d * a; }
  }
  function integrate(w, h) {
    const S = w.settings, C = P.SANDBOX;
    for (const o of w.orbs) {
      o.px = o.x; o.py = o.y;
      if (o.held) { // la bolita sigue al dedo con un resorte crítico: al soltar conserva la velocidad (lanzamiento)
        const tx = o.held.x + o.held.ox, ty = o.held.y + o.held.oy; o.vx = (tx - o.x) / Math.max(h, 1 / 240) * 0.35; o.vy = (ty - o.y) / Math.max(h, 1 / 240) * 0.35;
      }
      const ph = P.MAT_PHYS[o.mat] || P.MAT_PHYS.tinta, damp = ph.damp + (o.slowT > 0 ? 2.2 : 0);
      const k = Math.exp(-damp * h); o.vx *= k; o.vy *= k;
      const sp = Math.hypot(o.vx, o.vy); if (sp > C.maxSpeed) { o.vx *= C.maxSpeed / sp; o.vy *= C.maxSpeed / sp; }
      o.x += o.vx * h; o.y += o.vy * h;
      if (!Number.isFinite(o.x) || !Number.isFinite(o.y) || !Number.isFinite(o.vx) || !Number.isFinite(o.vy)) { o.x = W / 2; o.y = H / 2; o.vx = 0; o.vy = 0; }
      // Bordes: rebote según material y ajuste, fricción tangencial (rueda en vez de patinar).
      const e = clamp(ph.e * S.bounce, 0, 0.98), fr = ph.f;
      if (o.x < o.r) { knock(w, o, Math.abs(o.vx)); o.x = o.r; o.vx = Math.abs(o.vx) * e; o.vy *= 1 - fr * 0.5; }
      else if (o.x > W - o.r) { knock(w, o, Math.abs(o.vx)); o.x = W - o.r; o.vx = -Math.abs(o.vx) * e; o.vy *= 1 - fr * 0.5; }
      if (o.y < o.r + w.top) { knock(w, o, Math.abs(o.vy)); o.y = o.r + w.top; o.vy = Math.abs(o.vy) * e; o.vx *= 1 - fr * 0.5; }
      else if (o.y > H - o.r) { knock(w, o, Math.abs(o.vy)); o.y = H - o.r; o.vy = -Math.abs(o.vy) * e; o.vx *= 1 - fr * 0.5; }
    }
  }
  function knock(w, o, sp) { if (sp > P.SANDBOX.knockMin) w.events.push({ t: 'knock', x: o.x, y: o.y, mat: o.mat, k: Math.min(1, sp / 1600) }); }
  function collide(w, h) {
    const S = w.settings, C = P.SANDBOX, os = w.orbs, fused = new Set(), n = os.length; // las fusionadas en este paso esperan al siguiente
    for (let i = 0; i < n; i++) {
      const a = os[i]; if (fused.has(a)) continue;
      for (let j = i + 1; j < n; j++) {
        const b = os[j]; if (fused.has(b)) continue;
        const dx = b.x - a.x, dy = b.y - a.y, min = a.r + b.r, d2 = dx * dx + dy * dy;
        if (d2 >= min * min) { if (a.contact[b.id]) delete a.contact[b.id]; continue; }
        const d = Math.sqrt(d2) || 0.01, nx = dx / d, ny = dy / d, rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        // Fusión: mismo color, opción activa, choque fuerte o contacto sostenido, y que el resultado no pase del tamaño máximo.
        if (S.fusion && a.color === b.color) {
          a.contact[b.id] = (a.contact[b.id] || 0) + h;
          const r = Math.sqrt(a.r * a.r + b.r * b.r);
          if (r <= C.maxR && (-rv > C.fuseSpeed || a.contact[b.id] > C.fuseContact)) { fuse(w, a, b, r); fused.add(a); fused.add(b); break; }
        }
        const ma = a.held ? 1e6 : a.m, mb = b.held ? 1e6 : b.m, inv = 1 / (ma + mb), pen = min - d;
        a.x -= nx * pen * mb * inv; a.y -= ny * pen * mb * inv; b.x += nx * pen * ma * inv; b.y += ny * pen * ma * inv;
        if (rv < 0) {
          const pa = P.MAT_PHYS[a.mat] || P.MAT_PHYS.tinta, pb = P.MAT_PHYS[b.mat] || P.MAT_PHYS.tinta;
          let e = clamp(Math.min(pa.e, pb.e) * S.bounce, 0, 0.98); if (pa.absorb || pb.absorb) e *= 1 - Math.max(pa.absorb || 0, pb.absorb || 0);
          const jn = -(1 + e) * rv / (1 / ma + 1 / mb);
          a.vx -= jn * nx / ma; a.vy -= jn * ny / ma; b.vx += jn * nx / mb; b.vy += jn * ny / mb;
          if (-rv > C.knockMin) w.events.push({ t: 'knock', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, mat: a.m > b.m ? a.mat : b.mat, k: Math.min(1, -rv / 1600) });
        }
      }
    }
    if (fused.size) w.orbs = w.orbs.filter((o) => !fused.has(o));
    // El empuje entre bolitas puede sacarlas unos píxeles del marco: se devuelven dentro sin tocar su velocidad.
    for (const o of w.orbs) { o.x = clamp(o.x, o.r, W - o.r); o.y = clamp(o.y, o.r + w.top, H - o.r); }
  }
  // La nueva bolita conserva el momento, toma el material de la mayor y no supera P.SANDBOX.maxR.
  function fuse(w, a, b, r) {
    const m = a.m + b.m, big = a.r >= b.r ? a : b;
    const o = { id: w.nid++, x: (a.x * a.m + b.x * b.m) / m, y: (a.y * a.m + b.y * b.m) / m, vx: (a.vx * a.m + b.vx * b.m) / m, vy: (a.vy * a.m + b.vy * b.m) / m,
      type: 'normal', life: 1e9, vis: 1, phase: big.phase || 0, r, mat: big.mat, color: a.color, m: (P.MAT_PHYS[big.mat] || P.MAT_PHYS.tinta).m * (r / 50) * (r / 50), age: 0, gen: Math.max(a.gen, b.gen), heat: 0, slowT: 0, squeeze: 0.35, contact: {}, held: a.held || b.held, popAt: 0, depth: 0 };
    o.px = o.x; o.py = o.y; a.fusedInto = o.id; b.fusedInto = o.id; w.orbs.push(o);
    w.events.push({ t: 'fuse', x: o.x, y: o.y, r, color: o.color, mat: o.mat, max: r >= P.SANDBOX.maxR - 1 });
  }
})(typeof window !== 'undefined' ? window : globalThis);
