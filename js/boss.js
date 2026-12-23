/* POPLI jefes de la historia: Solaris, Prisma, Void y Leviatán. Deterministas (usan G.rng y DT), sin DOM salvo P.drawBoss.
   Mismo esquema para todos, para que se aprendan rápido:
   - El jefe está blindado mientras le queden guardianes (bolitas que siempre valen, como las monedas).
   - Al romper todos los guardianes se abre una ventana: cada toque al jefe le quita 1 de vida (3 por fase).
   - Tres fases (9 de vida). En cada fase hay más guardianes y la ventana es algo más corta.
   - Tocar al jefe blindado no castiga: solo avisa de que primero van los guardianes.
   - Los guardianes brotan del núcleo de uno en uno (LIMIT.stagger) y entre fases se rearma (LIMIT.regroup):
     así el combate dura lo que un jefe y nunca hay tiempo muerto, porque las bolitas normales siguen saliendo.
   Lo que cambia es su truco: Solaris empuja con ondas, Prisma mete copias falsas (punteadas y con ×),
   Void atrae y absorbe bolitas, Leviatán exige romper sus guardianes en orden. */
(function (root) {
  'use strict';
  const P = (root.P = root.P || {});
  const TAU = Math.PI * 2;
  P.BOSSES = {
    solaris:   { name: 'Solaris',  color: 3, hp: 9, guards: [4, 5, 6], window: [3.4, 3, 2.6], orbit: 235, spin: 0.55, wave: 3.4, waveR: 520, push: 300,
                 intro: 'Rompe sus guardianes y golpéalo. Cada onda empuja a todas las bolitas.' },
    prisma:    { name: 'Prisma',   color: 5, hp: 9, guards: [4, 5, 5], fakes: [1, 2, 2], window: [3.4, 3, 2.6], orbit: 210, spin: 0.7, cycle: 1.4,
                 intro: 'Solo valen los guardianes de trazo lleno. Las copias punteadas con × son trampa.' },
    void:      { name: 'Void',     color: 1, hp: 9, guards: [4, 5, 6], window: [3.4, 3, 2.6], orbit: 175, spin: 0.5, pull: 190, pullR: 430, maxPull: 240,
                 intro: 'Atrae a las bolitas y se traga las que tocan su núcleo. No castiga, pero date prisa.' },
    leviathan: { name: 'Leviatán', color: 0, hp: 9, guards: [4, 5, 6], window: [3.6, 3.2, 2.8], orbit: 215, spin: 0.42,
                 intro: 'Rompe sus guardianes en orden: 1, 2, 3… Fuera de orden no cuentan (ni castigan).' },
  };
  const LIMIT = { perPhase: 3, guardR: 40, coreR: 112, stagger: 0.7, regroup: 1.6, reshield: 0.5 };
  P.BOSS_LIMIT = LIMIT;

  const B = (P.boss = {});
  B.init = function (G, kind, api) {
    const D = P.BOSSES[kind]; if (!D) return;
    G.boss = { kind, name: D.name, x: P.W / 2, y: 430, r: LIMIT.coreR, hp: D.hp, maxHp: D.hp, phase: 0, dmg: 0, vulnT: 0, t: 0, waveT: D.wave || 0, color: D.color, hitT: 0, down: false, blockT: 0, queue: [], nextG: 0.6 };
    guards(G); api.ev(G, { t: 'bossIn', name: D.name, intro: D.intro, x: G.boss.x, y: G.boss.y });
  };
  // Prepara la tanda de la fase: no aparecen de golpe, brotan del núcleo con LIMIT.stagger de separación.
  function guards(G, wait) {
    const b = G.boss, D = P.BOSSES[b.kind], n = D.guards[b.phase], f = D.fakes ? D.fakes[b.phase] : 0, tot = n + f;
    // Las copias falsas se reparten entre las verdaderas para que haya que mirar, no solo barrer.
    const order = []; for (let i = 0; i < tot; i++) order.push(i < n ? 0 : 1);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(G.rng() * (i + 1)); const t = order[i]; order[i] = order[j]; order[j] = t; }
    // Leviatán: los números se barajan, así que el orden de salida no es el orden en que hay que romperlos.
    const ords = []; for (let i = 1; i <= n; i++) ords.push(i);
    if (b.kind === 'leviathan') for (let i = ords.length - 1; i > 0; i--) { const j = Math.floor(G.rng() * (i + 1)); const t = ords[i]; ords[i] = ords[j]; ords[j] = t; }
    let k = 0;
    b.queue = order.map((fake, i) => ({ ang: (i / tot) * TAU, fake: !!fake, ord: fake || b.kind !== 'leviathan' ? 0 : ords[k++] }));
    b.nextG = wait || 0;
  }
  function release(G, api) {
    const b = G.boss, q = b.queue.shift();
    api.mk(G, 'guard', { x: b.x, y: b.y, r: LIMIT.guardR, life: 999, color: b.color, ang: q.ang, fake: q.fake, ord: q.ord, noPenalty: true, boss: 1, born: b.t });
    api.ev(G, { t: 'bossGuard', x: b.x, y: b.y, fake: q.fake });
  }
  const alive = (G) => G.orbs.filter((o) => o.type === 'guard' && !o.dead);
  B.nextOrder = function (G) { let m = 1e9; for (const o of alive(G)) if (!o.fake && o.ord < m) m = o.ord; for (const q of G.boss.queue) if (!q.fake && q.ord < m) m = q.ord; return m; };

  B.update = function (G, api) {
    const b = G.boss; if (!b || b.down) return;
    const D = P.BOSSES[b.kind], k = G.slowK || 1, dt = P.DT * k; b.t += dt;
    if (b.hitT > 0) b.hitT -= P.DT; if (b.blockT > 0) b.blockT -= P.DT;
    // Recorre la parte central despacio (una figura de ocho): nunca sale de la zona de juego.
    b.x = P.W / 2 + Math.sin(b.t * 0.33) * P.W * 0.26; b.y = 470 + Math.sin(b.t * 0.66) * 110;
    if (b.kind === 'prisma') b.color = Math.floor(b.t / D.cycle) % G.nColors;
    if (b.queue.length && b.vulnT <= 0) { b.nextG -= dt; if (b.nextG <= 0) { release(G, api); b.nextG = LIMIT.stagger; } }
    const gs = alive(G);
    gs.forEach((o) => { const a = o.ang + b.t * D.spin, R = (D.orbit + Math.sin(b.t * 1.3 + o.ang) * 12) * Math.min(1, 0.25 + (b.t - (o.born || 0)) / 0.45); o.px = o.x; o.py = o.y; o.x = b.x + Math.cos(a) * R; o.y = b.y + Math.sin(a) * R; o.vx = 0; o.vy = 0; o.age = Math.min(o.age, 1); if (b.kind === 'prisma' && !o.fake) o.color = b.color; });
    if (b.vulnT > 0) {
      b.vulnT -= dt;
      if (b.vulnT <= 0) { b.vulnT = 0; b.dmg = 0; guards(G, LIMIT.reshield); api.ev(G, { t: 'bossShield', x: b.x, y: b.y }); }
    } else if (!b.queue.length && !gs.some((o) => !o.fake)) {
      for (const o of gs) o.dead = true; // las copias falsas se deshacen al abrirse la ventana
      b.vulnT = D.window[b.phase]; api.ev(G, { t: 'bossOpen', x: b.x, y: b.y, time: b.vulnT });
    }
    if (b.kind === 'solaris') {
      b.waveT -= dt;
      if (b.waveT <= 0) {
        b.waveT = D.wave - b.phase * 0.4;
        for (const o of G.orbs) { if (o.dead || o.type === 'guard' || o.type === 'link' || o.type === 'hold') continue; const dx = o.x - b.x, dy = o.y - b.y, d = Math.hypot(dx, dy) || 1; if (d > D.waveR) continue;
          const imp = D.push * (1 - d / D.waveR); o.vx += dx / d * imp; o.vy += dy / d * imp; const sp = Math.hypot(o.vx, o.vy); if (sp > 420) { o.vx *= 420 / sp; o.vy *= 420 / sp; } }
        api.ev(G, { t: 'bossWave', x: b.x, y: b.y, r: D.waveR });
      }
    }
    if (b.kind === 'void') {
      for (const o of G.orbs) { if (o.dead || o.type === 'guard' || o.type === 'link' || o.type === 'hold') continue; const dx = b.x - o.x, dy = b.y - o.y, d = Math.hypot(dx, dy) || 1; if (d > D.pullR) continue;
        if (d < b.r * 0.85) { o.dead = true; api.ev(G, { t: 'bossAbsorb', x: o.x, y: o.y, bx: b.x, by: b.y, color: o.color }); continue; } // tragada: sin castigo
        const a = D.pull * (1 - d / D.pullR) * P.DT; o.vx += dx / d * a; o.vy += dy / d * a; const sp = Math.hypot(o.vx, o.vy); if (sp > D.maxPull) { o.vx *= D.maxPull / sp; o.vy *= D.maxPull / sp; } }
    }
  };
  // Toque sobre el jefe (solo si no tocó una bolita). Devuelve true si lo consumió.
  B.tap = function (G, x, y, api) {
    const b = G.boss; if (!b || b.down || Math.hypot(x - b.x, y - b.y) > b.r + 12) return false;
    if (b.vulnT <= 0) { b.blockT = 0.3; api.ev(G, { t: 'bossBlock', x, y, kind: b.kind }); return true; }
    b.hp--; b.dmg++; b.hitT = 0.16; G.combo++; G.maxCombo = Math.max(G.maxCombo, G.combo);
    const pts = api.score(G, 250 * (b.phase + 1)); api.ev(G, { t: 'bossHit', x, y, hp: b.hp, pts, bx: b.x, by: b.y });
    if (b.hp <= 0) {
      b.down = true; for (const o of alive(G)) o.dead = true;
      const bonus = api.score(G, 2000 + Math.round((G.timeLeft || 0) * 250)); // vencerlo antes vale más api.ev(G, { t: 'bossDown', x: b.x, y: b.y, name: b.name, bonus });
      api.end(G, 'victory');
    } else if (b.dmg >= LIMIT.perPhase) { b.phase++; b.dmg = 0; b.vulnT = 0; guards(G, LIMIT.regroup); api.ev(G, { t: 'bossPhase', x: b.x, y: b.y, phase: b.phase + 1 }); }
    return true;
  };
  // Leviatán: un guardián fuera de orden no cuenta ni castiga. Devuelve true si el toque debe ignorarse.
  B.outOfOrder = function (G, o) { return !!(G.boss && G.boss.kind === 'leviathan' && o.type === 'guard' && !o.fake && o.ord !== B.nextOrder(G)); };

  // ---------- Dibujo (estilo Imprenta: tinta, trama y papel) ----------
  P.drawBoss = function (ctx, G, t) {
    const b = G.boss; if (!b || b.down) return;
    const D = P.BOSSES[b.kind], col = P.colorHex(b.color), INK = P.INK, PAPER = P.PAPER, x = b.x, y = b.y, r = b.r * (1 + (b.hitT > 0 ? 0.06 : 0));
    const shake = b.blockT > 0 ? Math.sin(t * 80) * 4 : 0;
    ctx.save(); ctx.translate(shake, 0);
    if (b.kind === 'void') { ctx.save(); ctx.globalAlpha = 0.25; ctx.setLineDash([4, 12]); for (let i = 0; i < 3; i++) { ctx.lineDashOffset = t * 30 * (i + 1); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, D.pullR * (0.45 + i * 0.27), 0, TAU); ctx.stroke(); } ctx.restore(); }
    if (b.kind === 'solaris') { ctx.fillStyle = col; ctx.strokeStyle = INK; ctx.lineWidth = 3; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + t * 0.4, l = r * (1.32 + 0.08 * Math.sin(t * 4 + i)); ctx.beginPath(); ctx.moveTo(x + Math.cos(a - 0.13) * r * 0.98, y + Math.sin(a - 0.13) * r * 0.98); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.lineTo(x + Math.cos(a + 0.13) * r * 0.98, y + Math.sin(a + 0.13) * r * 0.98); ctx.closePath(); ctx.fill(); ctx.stroke(); } }
    if (b.kind === 'leviathan') { ctx.strokeStyle = INK; ctx.lineWidth = 10; ctx.lineCap = 'round'; ctx.beginPath(); for (let i = 0; i <= 20; i++) { const k = i / 20, a = Math.PI * 0.7 + k * Math.PI * 1.1, rr = r * (1.15 + k * 0.55); const px = x + Math.cos(a + Math.sin(t * 2 + k * 6) * 0.08) * rr, py = y + Math.sin(a) * rr * 0.75; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.stroke(); ctx.lineCap = 'butt'; }
    // Sombra de tinta, cuerpo plano, trama de puntos y contorno.
    ctx.fillStyle = 'rgba(34,29,51,.28)'; ctx.beginPath(); ctx.arc(x + r * 0.07, y + r * 0.09, r, 0, TAU); ctx.fill();
    ctx.fillStyle = b.kind === 'void' ? INK : col; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    if (b.kind === 'prisma') for (let i = 0; i < 6; i++) { ctx.fillStyle = P.colorHex(i); ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r, i / 6 * TAU + t * 0.5, (i + 1) / 6 * TAU + t * 0.5); ctx.closePath(); ctx.globalAlpha = i === b.color % 6 ? 1 : 0.45; ctx.fill(); } ctx.globalAlpha = 1;
    ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip(); ctx.fillStyle = b.kind === 'void' ? 'rgba(243,234,214,.18)' : 'rgba(34,29,51,.22)';
    for (let yy = y - r; yy < y + r; yy += 11) for (let xx = x - r + ((yy / 11) % 2) * 5.5; xx < x + r; xx += 11) { const d = Math.hypot(xx - x + r * 0.35, yy - y + r * 0.35) / (r * 2); ctx.beginPath(); ctx.arc(xx, yy, 1 + d * 3.2, 0, TAU); ctx.fill(); } ctx.restore();
    ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
    // Cara: un ojo de tinta que sigue la ventana (abierto cuando se le puede golpear).
    const open = b.vulnT > 0 ? 1 : 0.25; ctx.fillStyle = PAPER; ctx.beginPath(); ctx.ellipse(x, y - r * 0.08, r * 0.36, r * 0.36 * open, 0, 0, TAU); ctx.fill(); ctx.lineWidth = 4; ctx.stroke();
    if (open > 0.5) { ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x + Math.sin(t * 3) * r * 0.1, y - r * 0.08, r * 0.15, 0, TAU); ctx.fill(); }
    // Blindaje: aro grueso punteado mientras le queden guardianes. Ventana: aro que se vacía con el tiempo que queda.
    if (b.vulnT <= 0) { ctx.setLineDash([18, 12]); ctx.lineDashOffset = -t * 20; ctx.lineWidth = 9; ctx.strokeStyle = INK; ctx.beginPath(); ctx.arc(x, y, r * 1.12, 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
    else { const k = b.vulnT / D.window[b.phase]; ctx.lineWidth = 10; ctx.strokeStyle = '#e2580f'; ctx.beginPath(); ctx.arc(x, y, r * 1.14, -Math.PI / 2, -Math.PI / 2 + TAU * k); ctx.stroke(); }
    // Vida: 9 casillas en tres grupos (fases), sobre el jefe.
    const pw = 22, gap = 6, gg = 14, total = b.maxHp * pw + (b.maxHp - 1) * gap + 2 * gg, sx = x - total / 2, sy = y - r * 1.45 - 26;
    for (let i = 0; i < b.maxHp; i++) { const px = sx + i * (pw + gap) + Math.floor(i / 3) * gg; ctx.fillStyle = i < b.hp ? col : PAPER; ctx.fillRect(px, sy, pw, 14); ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.strokeRect(px, sy, pw, 14); }
    ctx.fillStyle = INK; ctx.font = '900 30px ' + (P.DISPLAY_FONT || 'sans-serif'); ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillText(b.name.toUpperCase(), x, sy - 6);
    ctx.restore();
  };
  // Guardián: bolita con un escudo de tinta; número si hay orden (Leviatán); copia falsa punteada y con ×.
  P.drawGuardMark = function (ctx, o, x, y, r) {
    const INK = P.INK, PAPER = P.PAPER;
    if (o.fake) { ctx.save(); ctx.setLineDash([r * 0.18, r * 0.14]); ctx.lineWidth = Math.max(2, r * 0.1); ctx.strokeStyle = INK; ctx.beginPath(); ctx.arc(x, y, r * 1.12, 0, TAU); ctx.stroke(); ctx.restore();
      ctx.strokeStyle = INK; ctx.lineWidth = Math.max(3, r * 0.14); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x - r * 0.32, y - r * 0.32); ctx.lineTo(x + r * 0.32, y + r * 0.32); ctx.moveTo(x + r * 0.32, y - r * 0.32); ctx.lineTo(x - r * 0.32, y + r * 0.32); ctx.stroke(); ctx.lineCap = 'butt'; return; }
    ctx.lineWidth = Math.max(2, r * 0.1); ctx.strokeStyle = INK; ctx.beginPath(); ctx.arc(x, y, r * 1.12, 0, TAU); ctx.stroke();
    ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(x, y - r * 0.5); ctx.lineTo(x + r * 0.42, y - r * 0.32); ctx.lineTo(x + r * 0.34, y + r * 0.18); ctx.lineTo(x, y + r * 0.52); ctx.lineTo(x - r * 0.34, y + r * 0.18); ctx.lineTo(x - r * 0.42, y - r * 0.32); ctx.closePath(); ctx.fill();
    if (o.ord) { ctx.fillStyle = PAPER; ctx.font = '900 ' + Math.round(r * 0.56) + 'px ' + (P.DISPLAY_FONT || 'sans-serif'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(o.ord), x, y + r * 0.02); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
