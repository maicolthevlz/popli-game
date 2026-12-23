/* POPLI ui: pantallas, progresión, huella de reflejos (gráficos), colección, ajustes. */
(function () {
  'use strict';
  const P = window.P, UI = (P.UI = {});
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = (n) => Math.round(n).toLocaleString('es-ES').replace(/\./g, ' ');
  const pct = (x) => Math.round(x * 100) + '%';
  UI.fmt = fmt;

  // ---------- Perfil ----------
  const blankAgg = () => ({ h: new Array(144).fill(0), m: new Array(144).fill(0) });
  UI.profile = function () {
    const p = P.store.obj('profile'), d = { xp: 0, runs: 0, hits: 0, ach: {}, heat: blankAgg(), byColor: P.COLORS.map(() => ({ hit: 0, wrong: 0, miss: 0 })), byType: {}, records: {}, modes: {} };
    // Cada campo vuelve a su valor por defecto si un guardado antiguo o dañado trae otra forma.
    for (const k of ['xp', 'runs', 'hits']) if (!Number.isFinite(p[k])) delete p[k];
    for (const k of ['ach', 'byType', 'records', 'modes']) if (!p[k] || typeof p[k] !== 'object' || Array.isArray(p[k])) delete p[k];
    if (!p.heat || !Array.isArray(p.heat.h) || !Array.isArray(p.heat.m) || p.heat.h.length !== 144 || p.heat.m.length !== 144) delete p.heat;
    if (!Array.isArray(p.byColor) || p.byColor.length !== P.COLORS.length || p.byColor.some((c) => !c || typeof c !== 'object')) delete p.byColor;
    return Object.assign(d, p);
  };
  UI.saveProfile = (p) => P.store.set('profile', p);
  UI.level = () => P.levelFromXp(UI.profile().xp).level;
  const DIV = [[20, 'Diamante'], [15, 'Platino'], [10, 'Oro'], [5, 'Plata'], [1, 'Bronce']];
  UI.division = (lvl) => (DIV.find((d) => lvl >= d[0]) || DIV[4])[1];
  UI.season = () => { const d = new Date(); return 'Temporada ' + (d.getFullYear() - 2025) + '.' + (d.getMonth() + 1); };

  const ACH = [
    { id: 'first', name: 'Primer pop', desc: 'Completa tu primera partida', chk: () => true },
    { id: 'c25', name: 'Racha', desc: 'Combo de 25', chk: (s) => s.maxCombo >= 25 },
    { id: 'c50', name: 'Imparable', desc: 'Combo de 50', chk: (s) => s.maxCombo >= 50 },
    { id: 'acc90', name: 'Francotirador', desc: '90 % de precisión con 40+ toques', chk: (s) => s.taps >= 40 && s.accuracy >= 0.9 },
    { id: 'rt450', name: 'Reflejos de gato', desc: 'Reacción media bajo 450 ms (30+ aciertos)', chk: (s) => s.hits >= 30 && s.avgRt > 0 && s.avgRt < 450 },
    { id: 'chain3', name: 'Reacción en cadena', desc: '3 explosiones en cadena en una partida', chk: (s) => s.chains >= 3 },
    { id: 'dia5', name: 'Cazadiamantes', desc: '5 diamantes en una partida', chk: (s, G) => G.st.diamonds >= 5 },
    { id: 'clean', name: 'Mano limpia', desc: '60 aciertos sin bombas ni colores equivocados', chk: (s) => s.hits >= 60 && s.bombs === 0 && s.wrongs === 0 },
    { id: 'link5', name: 'Coordinación', desc: '5 enlaces en una partida', chk: (s, G) => G.st.links >= 5 },
    { id: 'hold3', name: 'Pulso firme', desc: '3 anclas en una partida', chk: (s, G) => G.st.holdsDone >= 3 },
    { id: 'k100', name: 'Cien mil', desc: '100 000 puntos en una partida', chk: (s) => s.score >= 100000 },
  ];
  const MISSIONS = [
    { id: 'hits50', name: '50 aciertos hoy', goal: 50, add: (s) => s.hits },
    { id: 'combo20', name: 'Combo de 20 en una partida', goal: 20, max: (s) => s.maxCombo },
    { id: 'modes3', name: 'Juega 3 modos distintos', goal: 3, mode: true },
    { id: 'perf30', name: '30 toques perfectos', goal: 30, add: (s) => s.perfects },
    { id: 'chain2', name: '2 explosiones en cadena', goal: 2, add: (s) => s.chains },
    { id: 'play5', name: 'Completa 5 partidas', goal: 5, add: () => 1 },
  ];
  const dayKey = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  UI.dayKey = dayKey;
  function todaysMissions() {
    const r = P.mulberry32(P.todaySeed()), pool = MISSIONS.slice(), out = [];
    while (out.length < 3) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0]); return out;
  }
  function missionState() { const m = P.store.obj('missions'); return m.day === dayKey() && m.prog && typeof m.prog === 'object' && m.done && typeof m.done === 'object' && Array.isArray(m.modes) ? m : { day: dayKey(), prog: {}, done: {}, modes: [] }; }

  // Aplica el resultado de una partida: XP, logros, misiones, récords, historial y mejor repetición.
  UI.finishRun = function (G, s) {
    const practice = G.mode === 'training', empty = G.overWhy === 'quit' && !s.hits;
    const prof = UI.profile(), before = P.levelFromXp(prof.xp), res = { newAch: [], missions: [], records: [], xp: practice || empty ? 0 : s.xp, levelUp: false, unlocked: [], isBest: false, rank: 0 };
    // Una partida terminada sin ningún acierto no cuenta: ni partidas, ni misiones, ni récords, ni historial.
    if (empty) { res.level = before; return res; }
    prof.runs++; prof.hits += s.hits;
    if(s.evolution){ const discovered=new Set(P.store.arr('discoveries'));s.evolution.discoveries.forEach(id=>discovered.add(id));P.store.set('discoveries',[...discovered]); }
    const day = G.dayKey || dayKey(), mk = G.mode + (G.mode==='evolution'&&G.ruleset===2?'.v2':G.mode === 'daily' ? '.' + day : G.mode === 'story' ? '.' + G.story : '');
    const prev = P.store.get('best.' + mk, null),profileKey=G.mode==='evolution'&&G.ruleset===2?'evolution.v2':G.mode;
    // Las partidas de reto no tocan récords: pueden usar otra semilla del día o reglas anteriores.
    // Odyssey tampoco: cada ronda tiene su propia meta y su ranking sería engañoso. La expedición guarda su mejor marca.
    if (G.mode !== 'training' && G.mode !== 'odyssey' && !G.challenge) {
      const top = P.store.arr('top.' + profileKey); top.push({ score: s.score, t: Date.now(), grade: s.grade }); top.sort((a, b) => b.score - a.score); res.rank = top.findIndex((x) => x.score === s.score && x.grade === s.grade) + 1; P.store.set('top.' + profileKey, top.slice(0, 10));
      if (!prev || s.score > prev.score) {
        res.isBest = true; const rep = P.makeReplay(G);
        const best = { score: s.score, timeline: G.st.timeline.slice(), t: Date.now(), grade: s.grade };
        if (JSON.stringify(rep).length < 180000) best.rep = rep; P.store.set('best.' + mk, best);
        // Solo se guarda el récord del día actual: los diarios anteriores ocupaban espacio para siempre.
        if (G.mode === 'daily') for (const k of P.store.keys()) if (k.startsWith('best.daily.') && k !== 'best.' + mk) P.store.del(k);
      }
    }
    // El Entrenamiento es práctica: no da XP, récords, misiones ni marca en el perfil.
    if (!practice) prof.modes[profileKey] = Math.max(prof.modes[profileKey] || 0, s.score);
    const st = G.st;
    for (let i = 0; i < 144; i++) { prof.heat.h[i] += st.heat.h[i]; prof.heat.m[i] += st.heat.m[i]; }
    st.byColor.forEach((c, i) => { prof.byColor[i].hit += c.hit; prof.byColor[i].wrong += c.wrong; prof.byColor[i].miss += c.miss; });
    for (const k in st.byType) { const b = (prof.byType[k] = prof.byType[k] || { hit: 0, miss: 0, wrong: 0, rt: 0, n: 0 }), t = st.byType[k]; b.hit += t.hit; b.miss += t.miss; b.wrong += t.wrong; b.rt += t.rt; b.n += t.n; }
    const rec = prof.records, tryRec = (k, v, better, label) => { if (!practice && v && (rec[k] == null || better(v, rec[k]))) { if (rec[k] != null) res.records.push(label); rec[k] = v; } };
    tryRec('bestRt', s.bestRt, (a, b) => a < b, 'Reacción más rápida'); tryRec('maxCombo', s.maxCombo, (a, b) => a > b, 'Combo máximo'); tryRec('tps', +s.tps.toFixed(2), (a, b) => a > b, 'Toques por segundo');
    if (s.taps >= 30) tryRec('acc', +s.accuracy.toFixed(3), (a, b) => a > b, 'Precisión'); tryRec('peakMult', s.peakMult, (a, b) => a > b, 'Multiplicador pico');
    const hist = P.store.arr('history'); hist.push({ t: Date.now(), mode: G.mode, ruleset:G.ruleset||0, score: s.score, rt: s.avgRt, acc: +s.accuracy.toFixed(3), tps: +s.tps.toFixed(2), combo: s.maxCombo, grade: s.grade, hits: s.hits, wr: s.wrongs, ms: s.misses }); P.store.set('history', hist.slice(-80));
    if (G.mode !== 'training') for (const a of ACH) if (!prof.ach[a.id] && a.chk(s, G)) { prof.ach[a.id] = Date.now(); res.newAch.push(a); res.xp += 100; }
    const ms = missionState(), todays = practice ? [] : todaysMissions();
    if (!practice && ms.modes.indexOf(G.mode) < 0) ms.modes.push(G.mode);
    for (const m of todays) { if (ms.done[m.id]) continue; let v = ms.prog[m.id] || 0; if (m.add) v += m.add(s); if (m.max) v = Math.max(v, m.max(s)); if (m.mode) v = ms.modes.length; ms.prog[m.id] = v; if (v >= m.goal) { ms.done[m.id] = 1; res.missions.push(m); res.xp += 150; } }
    if (!practice) P.store.set('missions', ms);
    prof.xp += res.xp; const after = P.levelFromXp(prof.xp); res.level = after; res.levelUp = after.level > before.level;
    if (res.levelUp) for (const m of P.MATERIALS) if (m.unlock > before.level && m.unlock <= after.level) res.unlocked.push(m);
    UI.saveProfile(prof); return res;
  };

  // ---------- Navegación ----------
  UI.show = function (id) {
    if(id==='collection'||document.body.dataset.screen==='collection')P.fx.clear();$('#tip')?.classList.remove('on');document.body.dataset.screen = id;$('#cv').tabIndex=id==='game'?0:-1;
    if (!['game','pause','replay'].includes(id)) {document.body.classList.remove('overdrive');document.documentElement.style.setProperty('--acc','#1f6fd1');}
    $$('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
    $('#hud').hidden = !(id === 'game' || id === 'pause' || id === 'replay');
    const sc = $('#ui'); if (sc) sc.scrollTop = 0;
    if (id === 'home') UI.renderHome(); if (id === 'modes') UI.renderModes(); if (id === 'profile') UI.renderProfile(); if (id === 'collection') UI.renderCollection(); if (id === 'settings') UI.syncSettings();
    // El foco pasa al título de la pantalla nueva: con teclado o TalkBack ya no se queda en un botón oculto.
    if (id !== 'game' && id !== 'replay') setTimeout(() => { if (document.body.dataset.screen !== id || $('#onboard').classList.contains('on')) return; const h = $('#' + id + ' h1, #' + id + ' h2'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }, 0);
  };
  let toastT = 0;
  UI.toast = function (msg, kind) { const t = $('#toast'); t.textContent = msg; t.className = 'show ' + (kind || ''); clearTimeout(toastT); toastT = setTimeout(() => (t.className = ''), 2600); };

  UI.renderHome = function () {
    const prof = UI.profile(), L = P.levelFromXp(prof.xp);
    $('#hLevel').textContent = 'NIV ' + L.level; $('#hDiv').textContent = UI.division(L.level) + ' · ' + UI.season();
    $('#hXp').style.setProperty('--p', Math.round((L.into / L.need) * 100) + '%'); $('#hXpTxt').textContent = fmt(L.into) + ' / ' + fmt(L.need) + ' XP';
    $('#hName').textContent = P.settings.name;
    const b = P.store.get('best.daily.' + dayKey(), null); $('#hDaily').textContent = b ? 'Tu mejor hoy: ' + fmt(b.score) : 'Sin jugar hoy';
  };

  // Mapa de modos
  UI.renderModes = function () {
    const box = $('#modeGrid'); box.innerHTML = '';
    const groups=[['Evolution',['evolution']],['Expedición',['odyssey']],['Arcade',['classic','rush','survival','chaos','gravity','rhythm','multitouch','memory','confusion']],['Laboratorio',['zen','training','daily']],['Requieren infraestructura',['voice','battle']]];
    for(const [label,ids] of groups){const group=document.createElement('div');group.className='mode-group';const title=document.createElement('h3');title.textContent=label;group.appendChild(title);box.appendChild(group);ids.forEach((id,i)=>{

      const m = P.MODES[id], best = P.store.get('best.' + id + (id==='evolution'?'.v2':id === 'daily' ? '.' + dayKey() : ''), null), c = P.COLORS[i % 6].hex;
      const b = document.createElement('button'); b.className = 'mode' + (m.locked ? ' locked' : ''); b.style.setProperty('--c', c); b.style.setProperty('--i', i); b.dataset.mode=id;if(m.locked)b.setAttribute('aria-disabled','true');
      b.innerHTML = '<span class="orbpip"></span><strong>' + m.name + '</strong><span class="tag">' + esc(m.tag) + '</span>' + (m.locked ? '<span class="lock">PRÓXIMAMENTE</span><span class="why">' + esc(m.locked) + '</span>' : '<span class="best">' + (best ? 'MEJOR ' + fmt(best.score) : id === 'training' ? 'CONFIGURABLE' : 'SIN JUGAR') + '</span>');
      b.addEventListener('mouseenter', () => P.audio.hover());
      b.addEventListener('click', () => { P.audio.click(); if (m.locked) { UI.toast(m.locked); return; } if (id === 'training') UI.show('training'); else if (id === 'odyssey') UI.show('odyssey'); else P.app.start(id); });
      group.appendChild(b);
    });}
  };

  // Entrenamiento
  const TR_TYPES = ['normal', 'fast', 'ghost', 'mutant', 'golden', 'splitter', 'bomb', 'prism', 'frozen', 'diamond'];
  UI.renderTraining = function () {
    const cfg = Object.assign({ d: 0.35, colors: 5, size: 1, speed: 1, dens: 1, dur: 60, types: TR_TYPES.slice() }, P.store.get('training', {}));
    const box = $('#trForm');
    const rng = (k, label, min, max, step, val, f) => '<label class="row"><span>' + label + '</span><input type="range" data-k="' + k + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '"><output>' + (f ? f(val) : val) + '</output></label>';
    box.innerHTML = rng('d', 'Dificultad fija', 0, 1, 0.05, cfg.d, (v) => Math.round(v * 100) + '%') + rng('colors', 'Colores', 3, 6, 1, cfg.colors) + rng('size', 'Tamaño', 0.6, 1.6, 0.1, cfg.size, (v) => '×' + (+v).toFixed(1)) + rng('speed', 'Velocidad', 0.5, 2, 0.1, cfg.speed, (v) => '×' + (+v).toFixed(1)) + rng('dens', 'Densidad', 0.5, 2, 0.1, cfg.dens, (v) => '×' + (+v).toFixed(1)) + rng('dur', 'Duración (s)', 30, 300, 30, cfg.dur) +
      '<div class="types">' + TR_TYPES.map((t) => '<label class="chk"><input type="checkbox" data-t="' + t + '"' + (cfg.types.indexOf(t) >= 0 ? ' checked' : '') + '><span>' + P.TYPES[t].name + '</span></label>').join('') + '</div>';
    $$('input[type=range]', box).forEach((r) => r.addEventListener('input', () => { const o = r.nextElementSibling, k = r.dataset.k; o.textContent = k === 'd' ? Math.round(r.value * 100) + '%' : /size|speed|dens/.test(k) ? '×' + (+r.value).toFixed(1) : r.value; }));
  };
  UI.readTraining = function () {
    const box = $('#trForm'), v = {}; $$('input[type=range]', box).forEach((r) => (v[r.dataset.k] = +r.value)); v.types = $$('input[data-t]', box).filter((c) => c.checked).map((c) => c.dataset.t); if (!v.types.length) v.types = ['normal']; P.store.set('training', v);
    return { fixedD: v.d, colors: v.colors, sizeMul: v.size, speedMul: v.speed, spawnMul: v.dens, dur: v.dur, types: v.types };
  };

  // ---------- Gráficos ----------
  function histogram(rts) {
    if (!rts.length) return '<p class="empty">Aún no hay aciertos directos.</p>';
    const step = 100, from = 150, n = 12, bins = new Array(n).fill(0); rts.forEach((r) => bins[Math.min(n - 1, Math.max(0, Math.floor((r - from) / step)))]++);
    const mx = Math.max(...bins), sorted = rts.slice().sort((a, b) => a - b), med = sorted[sorted.length >> 1], W = 360, H = 150, bw = W / n;
    const bars = bins.map((c, i) => { const h = (c / mx) * 104; return '<rect class="bar" style="--d:' + i * 30 + 'ms" x="' + (i * bw + 3) + '" y="' + (118 - h) + '" width="' + (bw - 6) + '" height="' + Math.max(1, h) + '" rx="4"><title>' + (from + i * step) + '–' + (from + (i + 1) * step) + ' ms: ' + c + '</title></rect>'; }).join('');
    const mx2 = Math.max(0, Math.min(W, ((med - from) / (step * n)) * W));
    const lab = [200, 400, 600, 800, 1000, 1200].map((v) => '<text x="' + ((v - from) / (step * n)) * W + '" y="140" text-anchor="middle">' + v + '</text>').join('');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="chart">' + bars + '<line x1="' + mx2 + '" x2="' + mx2 + '" y1="6" y2="118" class="med"/><text x="' + Math.min(W - 46, mx2 + 5) + '" y="16" class="medt">mediana ' + med + ' ms</text><line x1="0" x2="' + W + '" y1="118.5" y2="118.5" class="axis"/>' + lab + '</svg>';
  }
  function barList(items) {
    const mx = Math.max(1, ...items.map((i) => i.v));
    return '<div class="bars">' + items.map((i) => '<div class="bar-row"><span>' + esc(i.l) + '</span><div class="track"><b style="--w:' + (i.v / mx) * 100 + '%;--c:' + i.c + '"></b></div><em>' + esc(i.t != null ? i.t : i.v) + '</em></div>').join('') + '</div>';
  }
  function colorErrors(byColor) {
    const tot = byColor.reduce((a, c) => a + c.wrong + c.miss, 0);
    if (!tot) return '<p class="empty">Sin errores. Impecable.</p>';
    return barList(byColor.map((c, i) => ({ l: P.COLORS[i].name, v: c.wrong + c.miss, c: P.colorHex(i), t: c.wrong + ' mal · ' + c.miss + ' perdidas' })));
  }
  function typeBars(byType) {
    const rows = Object.keys(P.TYPES).filter((k) => k !== 'mini').map((k) => ({ k, b: byType[k] })).filter((x) => x.b && (x.b.hit + x.b.miss + x.b.wrong) > 0);
    if (!rows.length) return '<p class="empty">Sin datos.</p>';
    return barList(rows.map((x) => { const tot = x.b.hit + x.b.miss + x.b.wrong, ok = x.b.hit / tot, rt = x.b.n ? Math.round(x.b.rt / x.b.n) : 0; return { l: P.TYPES[x.k].name, v: ok * 100, c: ok > 0.8 ? 'var(--good)' : ok > 0.55 ? 'var(--warn)' : 'var(--bad)', t: pct(ok) + (rt ? ' · ' + rt + ' ms' : '') }; }));
  }
  function heatmap(heat) {
    let mx = 1; for (let i = 0; i < 144; i++) mx = Math.max(mx, heat.h[i] + heat.m[i]);
    let h = '<div class="heatgrid">'; for (let i = 0; i < 144; i++) { const a = heat.h[i], b = heat.m[i], n = a + b; const acc = n ? a / n : 0, hue = acc * 135, al = n ? 0.2 + (n / mx) * 0.8 : 0, cb = P.settings.colorblind; h += '<i data-i="' + i + '" style="' + (n ? 'background:' + (cb ? 'hsla(205,80%,' + Math.round(22 + acc * 53) + '%,' : 'hsla(' + hue + ',78%,' + Math.round(50 - acc * 14) + '%,') + al.toFixed(2) + ')' : '') + '"></i>'; } return h + '</div><div class="heatkey"><span>más fallos</span><b></b><span>más aciertos</span></div>';
  }
  function bindHeat(box, heat) {
    const tip = $('#tip'), g = $('.heatgrid', box); if (!g) return;
    // En el teléfono no hay cursor: tocar una zona muestra el mismo detalle.
    const showTip = (e) => { const c = e.target.closest('i'); if (!c) return; const i = +c.dataset.i, a = heat.h[i], b = heat.m[i], n = a + b, x = i % 16, y = Math.floor(i / 16); tip.innerHTML = '<b>Zona ' + (x + 1) + '·' + (y + 1) + '</b>' + (n ? a + ' aciertos · ' + b + ' fallos<br>' + pct(a / n) + ' de precisión' : 'Sin toques'); tip.style.left = Math.min(innerWidth - 180, e.clientX + 14) + 'px'; tip.style.top = e.clientY + 14 + 'px'; tip.classList.add('on'); };
    g.addEventListener('mousemove', showTip); g.addEventListener('click', showTip);
    g.addEventListener('mouseleave', () => tip.classList.remove('on'));
  }
  function zones(heat) {
    let best = null, worst = null; for (let i = 0; i < 144; i++) { const n = heat.h[i] + heat.m[i]; if (n < 4) continue; const a = heat.h[i] / n; if (!best || a > best.a) best = { i, a }; if (!worst || a < worst.a) worst = { i, a }; }
    if (!best) return ''; const nm = (i) => { const x = i % 16, y = Math.floor(i / 16); return (y < 3 ? 'arriba' : y > 5 ? 'abajo' : 'centro') + (x < 5 ? ' izquierda' : x > 10 ? ' derecha' : ' centro'); };
    return '<p class="zones"><b class="g">Zona fuerte</b> ' + nm(best.i) + ' · ' + pct(best.a) + '<br><b class="b">Zona débil</b> ' + nm(worst.i) + ' · ' + pct(worst.a) + '</p>';
  }
  function lineChart(hist, key, label, fmtv, lowerBetter) {
    if (hist.length < 2) return '<p class="empty">Juega al menos 2 partidas para ver tu evolución.</p>';
    const W = 640, H = 190, pad = 26, vals = hist.map((h) => h[key]), mn = Math.min(...vals), mx = Math.max(...vals), rg = mx - mn || 1;
    const pt = (v, i) => [pad + (i / (hist.length - 1)) * (W - pad * 2), H - 30 - ((v - mn) / rg) * (H - 60)];
    const pts = vals.map(pt), d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' '), area = d + ' L' + pts[pts.length - 1][0] + ' ' + (H - 30) + ' L' + pts[0][0] + ' ' + (H - 30) + ' Z';
    const last = pts[pts.length - 1], dots = pts.map((p, i) => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3.5" class="dot"><title>' + P.MODES[hist[i].mode].name + ' · ' + fmtv(vals[i]) + '</title></circle>').join('');
    const grid = [0, 0.5, 1].map((k) => '<line x1="' + pad + '" x2="' + (W - pad) + '" y1="' + (H - 30 - k * (H - 60)) + '" y2="' + (H - 30 - k * (H - 60)) + '" class="grid"/><text x="' + (pad - 4) + '" y="' + (H - 26 - k * (H - 60)) + '" text-anchor="end">' + fmtv(mn + rg * k) + '</text>').join('');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="chart line">' + grid + '<path d="' + area + '" class="area"/><path d="' + d + '" class="ln" pathLength="1"/>' + dots + '<circle cx="' + last[0] + '" cy="' + last[1] + '" r="6" class="end"/></svg>';
  }

  // ---------- Resultados ----------
  UI.showResults = function (G, s, res, opts) {
    UI.show('results'); const m = P.MODES[G.mode];
    $('#rMode').textContent = m.name + (G.mode === 'daily' ? ' · ' + dayKey() : '') + (s.why === 'victory' ? ' · TITÁN DERROTADO' : s.why === 'lives' ? ' · SIN VIDAS' : s.why === 'time' ? ' · TIEMPO' : ''); $('#rGrade').textContent = s.grade; $('#rGrade').dataset.g = s.grade; $('#rGrade').setAttribute('aria-label', 'Nota ' + s.grade); $('#rScore').setAttribute('aria-label', 'Resultado: ' + fmt(s.score) + ' puntos, nota ' + s.grade);
    const el = $('#rScore'), tgt = s.score, t0 = performance.now(); (function step(n) { const k = Math.min(1, (n - t0) / 1100), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(tgt * e); if (k < 1) requestAnimationFrame(step); })(t0);
    $('#rSub').innerHTML = (res.isBest ? '<b class="new">NUEVO RÉCORD</b> ' : '') + (res.rank && G.mode !== 'training' ? 'Puesto <b>' + res.rank + '</b> en tu ranking personal' : G.mode === 'training' ? 'Entrenamiento: no puntúa en rankings' : '');
    const chip = (l, v, hl) => '<div class="chip' + (hl ? ' hl' : '') + '"><span>' + l + '</span><b>' + v + '</b></div>';
    $('#rChips').innerHTML = chip('Reacción media', s.avgRt ? s.avgRt + ' ms' : '—') + chip('Más rápida', s.bestRt ? s.bestRt + ' ms' : '—') + chip('Precisión', pct(s.accuracy)) + chip('Toques / s', s.tps.toFixed(2)) + chip('Combo máx.', s.maxCombo, true) + chip('Mult. pico', '×' + s.peakMult.toFixed(1)) + chip('Perfectos', s.perfects) + chip('Cadenas', s.chains);
    $('#cHist').innerHTML = histogram(G.st.reactions); $('#cColor').innerHTML = colorErrors(G.st.byColor); $('#cType').innerHTML = typeBars(G.st.byType); $('#cHeat').innerHTML = heatmap(G.st.heat) + zones(G.st.heat); bindHeat($('#cHeat'), G.st.heat);
    const lv = res.level, ul = [];
    ul.push('<div class="xpline"><span>+' + fmt(res.xp) + ' XP</span><div class="xp"><i style="--p:' + Math.round((lv.into / lv.need) * 100) + '%"></i></div><span>NIV ' + lv.level + '</span></div>');
    if (res.levelUp) ul.push('<p class="gain">¡Subiste de nivel!</p>');
    res.unlocked.forEach((m2) => ul.push('<p class="gain">Material desbloqueado: <b>' + m2.name + '</b></p>'));
    res.newAch.forEach((a) => ul.push('<p class="gain">Logro: <b>' + esc(a.name) + '</b> · ' + esc(a.desc) + ' (+100 XP)</p>'));
    res.missions.forEach((a) => ul.push('<p class="gain">Misión cumplida: <b>' + esc(a.name) + '</b> (+150 XP)</p>'));
    res.records.forEach((a) => ul.push('<p class="gain">Récord personal: <b>' + esc(a) + '</b></p>'));
    $('#rUnlocks').innerHTML = ul.join('');
    $('#rReplay').disabled = !(opts && opts.hasReplay);
    $('#rExport').disabled = !(opts && opts.hasReplay);
    $('#rChallenge').disabled = !P.challenge.canChallenge(G.mode);
    if (G.challenge) { const d = s.score - G.challenge.score; $('#rChips').insertAdjacentHTML('afterbegin', chip('Reto', d > 0 ? 'Superado por ' + fmt(d) : d === 0 ? 'Empate' : 'Faltaron ' + fmt(-d))); }
    const evo=$('#rEvolution');evo.hidden=!s.evolution;
    if(s.evolution){const e=s.evolution;evo.innerHTML='<strong>'+ (e.titan?'TITÁN DERROTADO':'ARENA FINALIZADA')+'</strong><span>Fusiones '+e.fusions+'</span><span>Trazos '+e.traces+'</span><span>Descubrimientos '+e.discoveries.length+'</span><span>Momentos perfectos '+e.highlights.length+'</span>'+(e.circuits?'<span>Híbridos II '+e.level2+'</span><span>Reacciones '+e.reactions+'</span><span>Sinergias '+e.synergies+'</span><span>Precisión de trazos '+Math.round(e.precision*100)+'%</span>':'');}

  };

  // ---------- Perfil / Huella de reflejos ----------
  let profMetric = 'score', profMode = 'all';
  // ADN de juego: solo datos reales del historial; con pocas partidas lo dice en vez de inventar.
  UI.renderDna = function (hist) {
    const box = $('#pDna'); if (!box || !P.skillProfile) return; const d = P.skillProfile(hist), M = d.metrics;
    const val = (k) => { const v = M[k]; if (v.value == null) return '—'; return k === 'speed' ? v.value + ' ms' : k === 'precision' ? Math.round(v.value * 100) + ' %' : k === 'combo' ? '×' + v.value : Math.round(v.value * 100) + ' %'; };
    const row = (k, label, help) => '<div class="dna-row"><span>' + label + '</span><div class="track"><b style="--w:' + (M[k].value == null ? 0 : Math.round((M[k].score || 0) * 100)) + '%;--c:var(--ink)"></b></div><em>' + val(k) + '</em><small>' + (M[k].n ? help + ' · ' + M[k].n + (M[k].n === 1 ? ' dato' : ' datos') : 'sin datos aún') + '</small></div>';
    let html = d.enough ? '<p class="dna-style"><b>' + esc(d.style) + '</b>' + (d.strengths.length ? ' · Fuerte en ' + d.strengths.map(esc).join(' y ').toLowerCase() : '') + (d.improve.length ? ' · Para practicar: ' + d.improve.map(esc).join(' y ').toLowerCase() : '') + '</p>'
      : '<p class="dna-style dim">Juega ' + d.need + ' partida' + (d.need === 1 ? '' : 's') + ' más (fuera de Entrenamiento) para ver tu estilo. Hasta entonces no hay datos suficientes.</p>';
    html += '<div class="dna-rows">' + row('speed', 'Reacción', 'mediana por partida') + row('precision', 'Precisión', 'partidas de 20+ toques') + row('combo', 'Rachas', 'mediana del mejor combo') + row('consistency', 'Constancia', 'modos con 3+ partidas') + '</div>';
    if (d.trend && d.trend.change != null) { const c = Math.round(d.trend.change * 100), name = (P.MODES[d.trend.mode] || {}).name || d.trend.mode; html += '<p class="dim dna-trend">En ' + esc(name) + ', tus últimas 5 partidas ' + (Math.abs(c) < 3 ? 'están al nivel de las 5 anteriores' : (c > 0 ? 'mejoran un ' : 'bajan un ') + Math.abs(c) + ' % frente a las 5 anteriores') + '.</p>'; }
    html += '<p class="dim dna-note">Mide cómo juegas en POPLI, no tu inteligencia ni ninguna capacidad clínica. Memoria, Ritmo y Zen no cuentan para la reacción.</p>';
    box.innerHTML = html;
  };
  UI.renderProfile = function () {
    const prof = UI.profile(), L = P.levelFromXp(prof.xp), hist = P.store.arr('history').filter((h) => h && typeof h === 'object'), r = prof.records;
    UI.renderDna(hist);
    $('#pName').textContent = P.settings.name; $('#pLevel').textContent = 'NIVEL ' + L.level + ' · ' + UI.division(L.level).toUpperCase(); $('#pSeason').textContent = UI.season() + ' · liga local'; $('#pXp').style.setProperty('--p', Math.round((L.into / L.need) * 100) + '%'); $('#pXpTxt').textContent = fmt(L.into) + ' / ' + fmt(L.need) + ' XP';
    const rec = (l, v) => '<div class="chip"><span>' + l + '</span><b>' + v + '</b></div>';
    $('#pRecs').innerHTML = rec('Partidas', prof.runs) + rec('Aciertos', fmt(prof.hits)) + rec('Reacción récord', r.bestRt ? r.bestRt + ' ms' : '—') + rec('Combo récord', r.maxCombo || '—') + rec('Toques / s récord', r.tps || '—') + rec('Precisión récord', r.acc ? pct(r.acc) : '—') + rec('Mult. récord', r.peakMult ? '×' + r.peakMult.toFixed(1) : '—');
    const modes = ['all'].concat(P.MODE_ORDER.filter((m) => !P.MODES[m].locked)); const sel = $('#pMode'); sel.innerHTML = modes.map((m) => '<option value="' + m + '"' + (m === profMode ? ' selected' : '') + '>' + (m === 'all' ? 'TODOS LOS MODOS' : P.MODES[m].name) + '</option>').join('');
    const h2 = hist.filter((h) => profMode === 'all' || h.mode === profMode).slice(-30);
    const M = { score: ['Puntuación', (v) => fmt(v)], rt: ['Reacción (ms)', (v) => Math.round(v)], acc: ['Precisión', (v) => pct(v)], combo: ['Combo máximo', (v) => Math.round(v)], tps: ['Toques/s', (v) => v.toFixed(1)] };
    $('#pMetrics').innerHTML = Object.keys(M).map((k) => '<button data-m="' + k + '" aria-pressed="' + (k === profMetric) + '" class="' + (k === profMetric ? 'on' : '') + '">' + M[k][0] + '</button>').join('');
    $('#pLine').innerHTML = lineChart(h2, profMetric, M[profMetric][0], M[profMetric][1]);
    $('#pHeat').innerHTML = heatmap(prof.heat) + zones(prof.heat); bindHeat($('#pHeat'), prof.heat);
    $('#pColor').innerHTML = colorErrors(prof.byColor); $('#pType').innerHTML = typeBars(prof.byType);
    // Comparación: últimas dos partidas del filtro
    const two = h2.slice(-2); if (two.length < 2) $('#pCmp').innerHTML = '<p class="empty">Necesitas 2 partidas para comparar.</p>';
    else { const [a, b] = two, row = (l, k, f, low) => { const d = b[k] - a[k], good = low ? d < 0 : d > 0; return '<tr><th>' + l + '</th><td>' + f(a[k]) + '</td><td>' + f(b[k]) + '</td><td class="' + (d === 0 ? '' : good ? 'up' : 'down') + '">' + (d > 0 ? '+' : '') + f(d) + '</td></tr>'; };
      $('#pCmp').innerHTML = '<table class="cmp"><thead><tr><th></th><td>Anterior</td><td>Última</td><td>Δ</td></tr></thead><tbody>' + row('Puntos', 'score', fmt) + row('Reacción', 'rt', (v) => Math.round(v) + ' ms', true) + row('Precisión', 'acc', (v) => (v * 100).toFixed(0) + '%') + row('Combo', 'combo', (v) => Math.round(v)) + row('Toques/s', 'tps', (v) => v.toFixed(1)) + '</tbody></table>'; }
    $('#pAch').innerHTML = ACH.map((a) => '<div class="ach' + (prof.ach[a.id] ? ' on' : '') + '"><i></i><div><b>' + esc(a.name) + '</b><span>' + esc(a.desc) + '</span></div></div>').join('');
    const ms = missionState(); $('#pMis').innerHTML = todaysMissions().map((m) => { const v = Math.min(m.goal, ms.prog[m.id] || 0); return '<div class="mis' + (ms.done[m.id] ? ' done' : '') + '"><span>' + esc(m.name) + '</span><div class="xp"><i style="--p:' + (v / m.goal) * 100 + '%"></i></div><em>' + v + '/' + m.goal + '</em></div>'; }).join('');
    const bests = P.MODE_ORDER.filter((m) => m !== 'training' && !P.MODES[m].locked && prof.modes[m]).map((m) => '<div class="chip"><span>' + P.MODES[m].name + '</span><b>' + fmt(prof.modes[m]) + '</b></div>'); if(prof.modes['evolution.v2'])bests.unshift('<div class="chip"><span>EVOLUTION 0.2</span><b>'+fmt(prof.modes['evolution.v2'])+'</b></div>');$('#pBests').innerHTML = bests.join('') || '<p class="empty">Juega para registrar tus mejores marcas.</p>'; const savedList=P.MODE_ORDER.map(id=>({id,b:P.store.get('best.'+id+(id==='daily'?'.'+dayKey():''),null)})).filter(x=>x.b&&x.b.rep);const v2=P.store.get('best.evolution.v2',null);if(v2?.rep)savedList.unshift({id:'evolution',b:v2});for(const {id,b} of savedList){const button=document.createElement('button');button.className='btn sm';button.textContent='Repetir '+P.MODES[id].name+(id==='evolution'?(b.rep.ruleset===2?' 0.2':' 0.1'):'');button.onclick=()=>P.app.watchReplay(b.rep);$('#pBests').appendChild(button);}
  };

  // ---------- Colección ----------
  UI.preview = { mat:P.settings.material,ci:1,t0:0,hit:-1000,last:0,thumbKey:'' };
  UI.renderCollection = function () {
    const lvl = UI.level(), box = $('#matGrid'); box.innerHTML = '';
    const found=P.store.arr('discoveries'),total=Object.keys(P.evolution.recipes).length+Object.keys(P.evolution.advanced).length;
    $('#fusionCodex').innerHTML='<h3>Archivo elemental · '+found.length+'/'+total+'</h3><p>Funde, conserva y libera. El catalizador (+) mejora un híbrido I a nivel II.</p><div class="recipe-list">'+Object.entries(P.evolution.recipes).map(([k,r])=>{const pair=k.split(':').map(c=>P.evolution.elements[+c]);return '<div><b>'+esc(pair.join(' + '))+'</b><span>'+(found.includes(r.id)?esc(r.name):'Por descubrir')+'</span></div>';}).join('')+Object.entries(P.evolution.advanced).map(([id,r])=>'<div><b>'+esc(r.name)+'</b><span>'+ (found.includes(id)?'Descubierto':'Nivel II')+'</span></div>').join('')+'</div>';UI.preview.thumbKey='';

    P.MATERIALS.forEach((m) => {
      const un = P.matUnlocked(m, lvl), b = document.createElement('button'); b.className = 'mat' + (m.id === P.settings.material ? ' on' : '') + (un ? '' : ' locked'); b.dataset.id = m.id;b.setAttribute('aria-pressed',String(m.id===P.settings.material));
      b.innerHTML = '<canvas width="176" height="176" aria-hidden="true"></canvas><strong>' + m.name + '</strong><span>' + (un ? esc(m.desc) : 'Se desbloquea en nivel ' + m.unlock) + '</span>' + (m.id === P.settings.material ? '<em>EQUIPADO</em>' : '');
      b.addEventListener('click', () => { P.audio.click(); UI.preview.mat = m.id; UI.preview.t0 = performance.now(); if (un) { P.settings.material = m.id; P.saveSettings(); $$('.mat', box).forEach((x) => { x.classList.toggle('on', x.dataset.id === m.id);x.setAttribute('aria-pressed',String(x.dataset.id===m.id)); const e = $('em', x); if (e) e.remove(); }); b.insertAdjacentHTML('beforeend', '<em>EQUIPADO</em>'); } else UI.toast('Desbloquea ' + m.name + ' en el nivel ' + m.unlock); });
      box.appendChild(b);
    });
    UI.preview.mat = P.settings.material; $('#matName').textContent = P.MAT[UI.preview.mat].name; $('#matDesc').textContent = P.MAT[UI.preview.mat].desc;
  };
  const demo = { id: 3, type: 'normal', age: 9, life: 99, vis: 1, hp: 1, vx: 0, vy: 0, color: 1, phase: 0, holdT: 0 };
  UI.drawThumbs = function (t) {
    const pv=UI.preview,k=P.settings.colorblind+'|'+pv.ci;
    if(pv.thumbKey!==k){
      pv.thumbKey=k;$$('#matGrid .mat').forEach((b,i)=>{const cv=$('canvas',b),c=cv.getContext('2d');c.clearRect(0,0,176,176);P.drawOrb(c,{...demo,id:i+3,color:pv.ci},88,88,57,0,P.MATERIALS[i].id,{preview:true});});
    }
    const nm=P.MAT[pv.mat];if($('#matName').textContent!==nm.name){$('#matName').textContent=nm.name;$('#matDesc').textContent=nm.desc;}
    if(t-pv.last<1/30)return;pv.last=t;
    const cv=$('#materialStage'),c=cv.getContext('2d'),x=210,y=160,hit=t-pv.hit,p=P.MATERIAL_PROFILES[pv.mat];c.clearRect(0,0,420,320);
    c.strokeStyle='rgba(34,29,51,.3)';c.lineWidth=2;c.beginPath();c.arc(x,y,124,0,Math.PI*2);c.stroke();c.beginPath();c.arc(x,y,107,0,Math.PI*2);c.stroke();
    if(hit>=.72)P.drawOrb(c,{...demo,color:pv.ci},x,y,97,P.settings.motion&&!P.reducedMotion?t:0,pv.mat,{preview:true});
    P.fx.draw(c);
  };
  function previewImpact(){const pv=UI.preview;pv.hit=performance.now()/1000;P.fx.clear();P.fx.burst(pv.mat,210,160,P.colorHex(pv.ci),{r:97,scale:1.0});P.audio.resume();P.audio.pop(pv.mat,6,800,'normal');P.audio.vibrate(P.MATERIAL_PROFILES[pv.mat].impact>.2?20:10);}
  // ---------- Ajustes ----------

  UI.syncSettings = function () {
    $$('#settings [data-k]').forEach((el) => { const k = el.dataset.k; if (el.type === 'checkbox') el.checked = !!P.settings[k]; else el.value = P.settings[k]; const o = el.nextElementSibling; if (o && o.tagName === 'OUTPUT') o.textContent = el.type === 'range' ? Math.round(el.value * 100) + '%' : ''; if (el.type === 'range') el.setAttribute('aria-valuetext', Math.round(el.value * 100) + ' por ciento'); });
  };
  UI.applySettings = function () { P.reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;document.body.classList.toggle('reduce', !P.settings.motion||P.reducedMotion); document.body.classList.toggle('cb', !!P.settings.colorblind); P.audio.applyVolume(); };
  function bindSettings() {
    $$('#settings [data-k]').forEach((el) => { el.addEventListener('input', () => { const k = el.dataset.k; P.settings[k] = el.type === 'checkbox' ? (el.checked ? 1 : 0) : el.tagName === 'SELECT' ? (isNaN(+el.value) ? el.value : +el.value) : +el.value; const o = el.nextElementSibling; if (o && o.tagName === 'OUTPUT') o.textContent = Math.round(el.value * 100) + '%'; if (el.type === 'range') el.setAttribute('aria-valuetext', Math.round(el.value * 100) + ' por ciento'); P.saveSettings(); UI.applySettings(); if (k === 'colorblind') UI.renderModes(); }); });
    $('#setReset').addEventListener('click', () => { if (!confirmReset) { confirmReset = true; $('#setReset').textContent = 'Pulsa otra vez para borrar todo'; setTimeout(() => { confirmReset = false; $('#setReset').textContent = 'Borrar progreso y datos'; }, 3000); return; } P.store.keys().forEach((k) => P.store.del(k)); P.resetSettings(); UI.applySettings(); UI.syncSettings(); $('#nameIn').value = ''; UI.toast('Datos borrados'); confirmReset = false; $('#setReset').textContent = 'Borrar progreso y datos'; });
    $('#setTutorial').addEventListener('click', () => UI.onboard(true));
    $('#nameIn').addEventListener('input', (e) => { P.settings.name = (e.target.value || 'JUGADOR').toUpperCase().slice(0, 14); P.saveSettings(); });
  }
  let confirmReset = false;

  // ---------- Onboarding ----------
  const OB = [
    { h: 'Toca el color indicado', p: 'Arriba verás qué color tocar. Las demás bolitas son trampa: tocarlas rompe tu combo.', demo: 'pop' },
    { h: 'Encadena para multiplicar', p: 'Cada acierto seguido sube el multiplicador. Cada 10 de combo hay explosión en cadena. Apunta al centro para ganar puntos extra.', demo: 'combo' },
    { h: 'Conoce a las bolitas', p: 'Cada tipo se comporta distinto. Las bombas siempre restan. Las doradas, diamantes y congeladas son las que más valen.', demo: 'codex' },
    { h: 'Evolution: domina la materia', p: 'Fuego (rojo) + hielo (azul), electricidad (amarillo) + metal (naranja), gravedad (violeta) o cristal (verde). Arrastra dos elementos compatibles para crear un híbrido. Tócalo para liberar su reacción o combínalo con un catalizador (+) para subir a nivel II. Traza tres o más en una ruta coherente; cierra un circuito sin cruzarlo. Espera las aperturas del Titán, usa circuitos de su elemento débil, y descarga un híbrido II cerca del jefe durante Overdrive.', demo: 'evolution' },
    { h: 'Las reglas cambian', p: 'El color objetivo cambia sin vaciar la pantalla, con aviso. A veces habrá dos colores, colores prohibidos, secuencias o palabras con la tinta cambiada.', demo: 'rules' },
  ];
  let obI = 0,previousFocus=null;
  function closeOnboard(){ $('#onboard').classList.remove('on');$$('.screen').forEach(x=>x.inert=false);P.store.set('onboarded',true);(previousFocus?.isConnected&&previousFocus!==document.body?previousFocus:$('#homeEvolution')).focus(); }
  UI.onboard = function (force) {
    if(!force&&(P.store.get('onboarded',false)||document.body.dataset.screen!=='home'))return;previousFocus=document.activeElement;obI=0;$$('.screen').forEach(x=>x.inert=true);$('#onboard').classList.add('on');drawOb();$('#obNext').focus({preventScroll:true});
  };
  function drawOb() {
    const s = OB[obI], box = $('#obBody'); let demoHtml = '';
    if (s.demo === 'codex') demoHtml = '<div class="codex">' + ['normal', 'fast', 'ghost', 'mutant', 'golden', 'splitter', 'bomb', 'prism', 'frozen', 'diamond'].map((k, i) => '<div><canvas data-t="' + k + '" width="92" height="92"></canvas><b>' + P.TYPES[k].name + '</b><span>' + esc(P.TYPES[k].desc) + '</span></div>').join('') + '</div>';
    if(s.demo==='evolution')demoHtml='<div class="rulesdemo"><div><i style="--c:#f0414f"></i> + <i style="--c:#1f6fd1"></i> → VAPOR</div><div><i style="--c:#12a66b"></i>—<i style="--c:#ffd21a"></i>—<i style="--c:#8a5cc8"></i> TRACE</div></div>';
    if (s.demo === 'rules') demoHtml = '<div class="rulesdemo"><div><b>TOCA SOLO</b><i style="--c:#1f6fd1"></i></div><div><b>TOCA</b><i style="--c:#f0414f"></i><i style="--c:#12a66b"></i></div><div><b>NUNCA</b><i class="no" style="--c:#ffd21a"></i></div><div><b style="color:#8a5cc8">ROJO</b><small>¿tinta o palabra?</small></div></div>';
    if (s.demo === 'pop') demoHtml = '<div class="popdemo"><canvas id="obPop" width="300" height="160"></canvas><p>Prueba: toca la bolita.</p></div>';
    if (s.demo === 'combo') demoHtml = '<div class="combodemo"><span>×1</span><span>×2</span><span>×4</span><span>×8</span></div>';
    const card = box.closest('.ob-card'); if (card) card.scrollTop = 0; // cada paso empieza por su título
    box.innerHTML = '<p class="eyebrow">PASO ' + (obI + 1) + ' DE ' + OB.length + '</p><h2>' + s.h + '</h2><p>' + s.p + '</p>' + demoHtml;
    $$('canvas[data-t]', box).forEach((cv) => { const t = cv.dataset.t, c = cv.getContext('2d'); P.drawOrb(c, Object.assign({}, demo, { type: t, id: 5 + t.length, color: (t.length * 3) % 6, hp: 3, mutAt: 0, color2: -1, vis: 1 }), 46, 46, 28, 2, P.settings.material, { preview: true }); });
    $('#obNext').textContent = obI === OB.length - 1 ? 'Empezar' : 'Siguiente'; $$('#obDots i').forEach((d, i) => d.classList.toggle('on', i === obI));
    const pc = $('#obPop'); if (pc) { const c = pc.getContext('2d'); let popped = 0; const draw = (t) => { if (!document.body.contains(pc)||!$('#onboard').classList.contains('on')) return; c.clearRect(0, 0, 300, 160); if (!popped) P.drawOrb(c, Object.assign({}, demo, { color: 1 }), 150, 80, 50, t / 1000, P.settings.material, { preview: true }); else { P.drawOrb(c, Object.assign({}, demo, { color: 1, age: (t - popped) / 1000 - 0.0 > 0.2 ? 0 : 9 }), 150, 80, 50, t / 1000, P.settings.material, { preview: true }); } requestAnimationFrame(draw); }; requestAnimationFrame(draw); pc.addEventListener('click', () => { popped = performance.now(); P.audio.resume(); P.audio.pop(P.settings.material, 3, 150, 'normal'); UI.toast('¡Pop!'); }); }
  }
  UI.init = function () {
    P.store.subscribe(() => { const el = $('#storageWarning'); el.hidden = false; el.textContent = 'Sin almacenamiento persistente: el progreso nuevo solo se conserva en esta sesión.'; });
    $('#materialImpact').addEventListener('click',previewImpact);$('#materialStage').addEventListener('pointerdown',previewImpact);bindSettings(); $('#obDots').innerHTML = OB.map(() => '<i></i>').join('');
    $('#obNext').addEventListener('click', () => { P.audio.resume(); P.audio.click(); if (obI < OB.length - 1) { obI++; drawOb(); } else closeOnboard(); });
    $('#obSkip').addEventListener('click',closeOnboard);$('#onboard').addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();closeOnboard();}if(e.key==='Tab'){const first=$('#obSkip'),last=$('#obNext');if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}});matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change',UI.applySettings);
    $('#pMode').addEventListener('change', (e) => { profMode = e.target.value; UI.renderProfile(); });
    $('#pMetrics').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { profMetric = b.dataset.m; UI.renderProfile(); } });
    $$('[data-go]').forEach((b) => b.addEventListener('click', () => { P.audio.resume(); P.audio.click(); UI.show(b.dataset.go); }));
    $$('button').forEach((b) => b.addEventListener('mouseenter', () => P.audio.hover()));
    UI.renderTraining(); UI.syncSettings(); UI.applySettings(); $('#nameIn').value = P.settings.name === 'JUGADOR' ? '' : P.settings.name;
  };
})();
