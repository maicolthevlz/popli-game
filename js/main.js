/* POPLI main: bucle fijo a 60 Hz con interpolación, render, entrada multitouch, HUD, repeticiones y fantasmas. */
(function () {
  'use strict';
  const P = window.P, UI = P.UI, fx = P.fx, DT = P.DT, W = P.W, H = P.H, $ = (s) => document.querySelector(s), fmt = UI.fmt;
  const cv = $('#cv'), ctx = cv.getContext('2d', { alpha: false });
  const view = { w: 0, h: 0, dpr: 1, s: 1, ox: 0, oy: 0 };
  const app = (P.app = { G: null, mode: null, paused: false, acc: 0, pending: [], apending: [], attract: null, abot: null, countdown: 0, rep: null, run: null, slow: 0, last: 0, mouse: { x: -999, y: -999 }, bg: [61, 123, 255], overT: 0, ghost: null, disp: 0, pv: { born: 0, hidden: 0, ci: 1 }, lowT: 0, lowN: 0, fpsA: 0, fpsN: 0, lastCfg: null, cache: {} });
  const GAME = { game: 1, pause: 1, replay: 1 }, ATTRACT = { home: 1, modes: 1, training: 1, settings: 1, results: 1, profile: 1 };
  const screen = () => document.body.dataset.screen;
  const hexArr = (ci) => P.hex2rgb(P.colorHex(ci));

  // Capa fija del fondo: grano de papel, trama de semitono en las esquinas y marcas de registro.
  // Se dibuja una vez por tamaño de pantalla, no en cada fotograma.
  const bgLayer = document.createElement('canvas'); let bgLayerKey = '';
  function buildBgLayer() {
    const key = cv.width + 'x' + cv.height; if (key === bgLayerKey) return; bgLayerKey = key;
    bgLayer.width = cv.width; bgLayer.height = cv.height; const b = bgLayer.getContext('2d'); if (!b) return;
    b.setTransform(view.dpr, 0, 0, view.dpr, 0, 0); const w = view.w, h = view.h;
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    // Fibras y motas del papel.
    b.fillStyle = 'rgba(34,29,51,.05)'; const n = Math.round(w * h / 260);
    for (let i = 0; i < n; i++) { const x = rnd() * w, y = rnd() * h, r = 0.4 + rnd() * 0.9; b.fillRect(x, y, r, r); }
    b.strokeStyle = 'rgba(120,92,52,.07)'; b.lineWidth = 0.8; b.beginPath();
    for (let i = 0; i < n / 40; i++) { const x = rnd() * w, y = rnd() * h, a = rnd() * 6.28, l = 4 + rnd() * 10; b.moveTo(x, y); b.quadraticCurveTo(x + Math.cos(a + 1) * l * 0.5, y + Math.sin(a + 1) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); }
    b.stroke();
    // Trama de semitono: puntos que crecen hacia dos esquinas opuestas, como una tinta que se acaba.
    const step = 11, R = Math.hypot(w, h) * 0.42;
    for (const [cx, cy, col] of [[0, h, 'rgba(240,65,79,.16)'], [w, 0, 'rgba(31,111,209,.14)']]) {
      b.fillStyle = col;
      for (let y = 0; y < h + step; y += step) for (let x = ((y / step) % 2) * step / 2; x < w + step; x += step) {
        const d = Math.hypot(x - cx, y - cy) / R; if (d >= 1) continue; const r = (1 - d) * step * 0.46; if (r < 0.35) continue;
        b.beginPath(); b.arc(x, y, r, 0, 6.2832); b.fill();
      }
    }
    // Bordes tostados, como un pliego que ha pasado por muchas manos.
    const g = b.createRadialGradient(w / 2, h / 2, Math.max(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75); g.addColorStop(0, 'rgba(150,110,60,0)'); g.addColorStop(1, 'rgba(150,110,60,.2)'); b.fillStyle = g; b.fillRect(0, 0, w, h);
  }
  function resize() {
    view.dpr = Math.min(window.devicePixelRatio || 1, 2); view.w = innerWidth; view.h = innerHeight;
    cv.width = Math.round(view.w * view.dpr); cv.height = Math.round(view.h * view.dpr); cv.style.width = view.w + 'px'; cv.style.height = view.h + 'px'; app.dirty = true;
    const compact=view.h<540&&view.w>view.h; const inset=compact?40:0; view.s = Math.min(view.w / W, (view.h-inset*2) / H); view.ox = (view.w - W * view.s) / 2; view.oy = (view.h - H * view.s) / 2;
  }
  // En un teléfono en vertical la arena queda diminuta: se pausa la partida y se pide girar (ver #rotate en CSS).
  const tallPhone = () => innerHeight > innerWidth && innerWidth < 700;
  addEventListener('resize', () => { resize(); if (tallPhone() && screen() === 'game' && app.G && !app.G.over) pause(true); }); resize();
  app.toScreen = (x,y) => ({x:view.ox+x*view.s,y:view.oy+y*view.s});
  app.toWorld = (cx, cy) => ({ x: (cx - view.ox) / view.s, y: (cy - view.oy) / view.s });
  const toV = (e) => ({ x: (e.clientX - view.ox) / view.s, y: (e.clientY - view.oy) / view.s });

  // ---------- Entrada ----------
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  const pointers = new Set(), moves = new Map();
  const enqueue = i => { if (app.pending.length < 64) app.pending.push(i); };
  // Dedos que tocan durante la cuenta atrás: cuentan en cuanto aparece "¡YA!" si siguen apoyados.
  const early = new Map();
  cv.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return; // clic derecho o central no revientan orbes
    P.audio.resume(); const p = toV(e); app.mouse = p; app.pointerType = e.pointerType; const sc = screen();
    try { cv.setPointerCapture(e.pointerId); } catch (x) {}
    const inArena = p.x>=0 && p.x<=W && p.y>=0 && p.y<=H;
    if (sc === 'game' && !app.paused && app.countdown > 0 && app.G && inArena) { early.set(e.pointerId, p); return; }
    if (sc === 'game' && !app.paused && app.countdown <= 0 && app.G && !app.G.over && inArena) { if(app.G.evo&&pointers.size>=3)return; pointers.add(e.pointerId); enqueue({ k: 'd', x: p.x, y: p.y, id: e.pointerId }); }
    else if (sc === 'replay') { /* la repetición no acepta entrada */ }

    else if (ATTRACT[sc] && sc !== 'results') app.apending.push({ k: 'd', x: p.x, y: p.y, id: e.pointerId });
  });
  const up = (e) => {
    early.delete(e.pointerId); if (e.type === 'pointerup') P.audio.resume(); // soltar el dedo sí cuenta como gesto para desbloquear el audio
    const p = toV(e), sc = screen(), canceled = e.type !== 'pointerup';
    if (pointers.delete(e.pointerId) && sc === 'game' && app.G && !app.G.over) {
      const ms=moves.get(e.pointerId)||[];if(!canceled)for(const m of ms)enqueue(m);
      enqueue({k:canceled&&app.G.evo?'c':'u',x:p.x,y:p.y,id:e.pointerId});
    } else if (ATTRACT[sc]) app.apending.push({k:'u',x:p.x,y:p.y,id:e.pointerId});
    moves.delete(e.pointerId);
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('lostpointercapture', e=>{if(pointers.has(e.pointerId))up(e);});
  cv.addEventListener('pointermove',e=>{
    app.mouse=toV(e);app.pointerType=e.pointerType;if(early.has(e.pointerId))early.set(e.pointerId,app.mouse);
    if(!app.G?.evo||!pointers.has(e.pointerId))return;
    const samples=e.getCoalescedEvents?.()||[],all=samples.length?samples:[e],old=moves.get(e.pointerId)||[];
    // Keep a middle and final sample each tick to preserve bends, bounded for replay.
    for(const p of all){const v={...toV(p),k:'m',id:e.pointerId};if(old.length===2)old[1]=v;else old.push(v);}
    moves.set(e.pointerId,old);
  });
  function inputs(){const q=app.pending.splice(0);for(const ms of moves.values())for(const m of ms)if(q.length<64)q.push(m);moves.clear();return q;}
  // Al terminar la cuenta atrás, los dedos que siguen apoyados empiezan a contar en su posición actual.
  function releaseEarly(){const G=app.G;if(!G||G.over){early.clear();return;}for(const [id,p] of early){if(G.evo&&pointers.size>=3)break;pointers.add(id);enqueue({k:'d',x:p.x,y:p.y,id});}early.clear();}
  function cancelPointers(){early.clear();if(!app.G)return;for(const id of pointers)enqueue({k:app.G.evo?'c':'u',x:0,y:0,id});pointers.clear();moves.clear();}
  const keyboard={x:800,y:500,down:false,id:2147483000};app.keyboard=keyboard;
  addEventListener('keydown', (e) => {
    if (screen() !== 'pause') P.audio.resume();
    if(screen()==='game'&&app.G&&!app.paused&&app.countdown<=0&&document.activeElement===cv){
      const d={ArrowLeft:[-42,0],ArrowRight:[42,0],ArrowUp:[0,-42],ArrowDown:[0,42]}[e.key];
      if(d){e.preventDefault();keyboard.x=P.clamp(keyboard.x+d[0],20,W-20);keyboard.y=P.clamp(keyboard.y+d[1],140,H-22);app.mouse={x:keyboard.x,y:keyboard.y};if(keyboard.down)enqueue({k:'m',x:keyboard.x,y:keyboard.y,id:keyboard.id});return;}
      if(e.key==='Enter'&&!keyboard.down&&!e.repeat){e.preventDefault();enqueue({k:'d',x:keyboard.x,y:keyboard.y,id:keyboard.id});enqueue({k:'u',x:keyboard.x,y:keyboard.y,id:keyboard.id});return;}
      if(e.code==='Space'&&app.G.evo&&!e.repeat){e.preventDefault();keyboard.down=!keyboard.down;enqueue({k:keyboard.down?'d':'u',x:keyboard.x,y:keyboard.y,id:keyboard.id});return;}
    }
    if (e.key === 'Escape' || e.key.toLowerCase() === 'p') { if (screen() === 'game') pause(true); else if (screen() === 'pause') pause(false); else if (screen() === 'replay') exitReplay(); }
    if (e.key.toLowerCase() === 'r' && screen() === 'pause') app.restart();
  });
  // Al ocultar la página (cambio de app, bloqueo, cierre) la partida queda en pausa y el audio se detiene.
  const leave = () => { if (screen() === 'game') pause(true); P.audio.suspend(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });
  addEventListener('pagehide', leave);
  // Puente con el contenedor Android: el sistema llama a estas funciones en onPause y con el botón Atrás.
  app.androidPause = leave;
  app.androidBack = function () {
    const a = P.backAction(screen(), { onboardOpen: $('#onboard').classList.contains('on') });
    if (a === 'closeOnboard') $('#obSkip').click();
    else if (a === 'pause') pause(true);
    else if (a === 'resume') pause(false);
    else if (a === 'exitReplay') exitReplay();
    else if (a.startsWith('go:')) UI.show(a.slice(3));
    return a !== 'exit';
  };

  // ---------- Flujo ----------
  app.start = function (modeId, opts) {
    opts = opts || {}; if (!P.MODES[modeId] || P.MODES[modeId].locked) return; P.audio.resume(); pointers.clear(); moves.clear(); early.clear();keyboard.down=false;
    // Odyssey: la semilla de cada ronda sale de la expedición, así la ronda es siempre la misma para esa expedición.
    const seed = opts.duel ? opts.duel.seed : opts.seed != null ? opts.seed : modeId === 'daily' ? P.todaySeed() : modeId === 'odyssey' && opts.run ? (opts.run.seed + opts.run.round * 7919) >>> 0 : (Math.random() * 4294967296) >>> 0;
    // Historia: el nivel y los potenciadores que de verdad había (se gastan aquí) van en la configuración.
    const cfg = modeId === 'odyssey' ? (opts.run ? P.odyssey.userCfg(opts.run) : P.odyssey.DEFAULT()) : modeId === 'training' ? opts.cfg || UI.readTraining() : modeId === 'story' ? { level: opts.level || 1, boosts: P.story.takeBoosts(opts.boosts), ...(opts.assist ? { assist: true } : {}) } : null;
    if (modeId === 'training' && !cfg) return; // configuración del taller no válida: el formulario ya lo explica
    // Un reto juega con exactamente las reglas de su código (rev o ruleset), aunque el juego tenga otras más nuevas.
    const rules = opts.challenge ? P.challenge.gameOpts(opts.challenge) : opts.duel ? { rev: opts.duel.rev } : {};
    const G = P.createGame({ mode: modeId, seed, cfg, events: true, ...rules }); if (modeId !== 'story') G.cfgUser = cfg; G.dayKey = UI.dayKey(); G.challenge = opts.challenge || null; G.duel = !!opts.duel; app.lastOpts = opts;
    app.G = G; app.mode = modeId; app.paused = false; app.acc = 0; app.pending = []; app.countdown = 2.7; app.overT = 0; app.disp = 0; app.cache = {}; app.slow = 0; fx.clear();
    const best = P.store.get('best.' + modeId + (modeId==='evolution'?'.v2':modeId === 'daily' ? '.' + UI.dayKey() : modeId === 'story' ? '.' + G.story : ''), null); app.ghost = best && best.timeline ? best.timeline : null;
    $('#replayBadge').hidden = true; UI.show('game');cv.focus({preventScroll:true}); buildTarget(G); P.audio.musicStart(G.story ? P.STORY.chapters[P.STORY.levels[G.story - 1].chapter - 1].mood : modeId === 'odyssey' && opts.run ? P.STORY.chapters[Math.min(4, Math.floor(opts.run.round * 5 / P.odyssey.ROUNDS))].mood : undefined); hudTick(G, true);
    if (tallPhone()) pause(true);
  };
  // Odyssey no repite rondas: volver a jugar lleva a la expedición, que decide la siguiente.
  app.restart = function () { if (app.mode === 'odyssey') { app.G = null; UI.show('odyssey'); return; } if (app.lastOpts && app.lastOpts.duel) { app.G = null; UI.show('duel'); return; } const c = app.lastOpts && app.lastOpts.challenge; app.start(app.mode, c || app.mode === 'story' || app.mode === 'training' ? app.lastOpts : app.mode === 'daily' ? { seed: P.todaySeed() } : {}); };
  function pause(on) { $('#pRestart').hidden = !!(app.G && (app.G.mode === 'odyssey' || app.G.duel)); /* Odyssey y el duelo no repiten la partida */ if (!app.G || app.G.over) { if (!on) { app.paused = false; UI.show('game'); } return; } if(on) {cancelPointers();if(keyboard.down){enqueue({k:'c',x:keyboard.x,y:keyboard.y,id:keyboard.id});keyboard.down=false;}P.audio.suspend();}else P.audio.resume(); app.paused = on; UI.show(on ? 'pause' : 'game'); if (!on) cv.focus({ preventScroll: true }); P.audio.musicIntensity(on ? 0 : Math.min(1, app.G.combo / 40)); app.last = performance.now(); }
  $('#btnPause').addEventListener('click', () => pause(true));
  $('#pResume').addEventListener('click', () => pause(false));
  $('#pRestart').addEventListener('click', () => app.restart());
  $('#pQuit').addEventListener('click', () => { P.audio.resume(); P.audio.musicStop(); app.G = null; app.paused = false; UI.show('home'); });
  $('#pFinish').addEventListener('click', () => { P.audio.resume(); app.paused = false; app.countdown = 0; /* terminar durante la cuenta atrás no la espera */ UI.show('game'); P.endGame(app.G, 'quit'); });
  $('#rAgain').addEventListener('click', () => app.restart());
  $('#rMenu').addEventListener('click', () => UI.show('home'));
  $('#homeEvolution').addEventListener('click',()=>app.start('evolution'));
  $('#rExport').addEventListener('click',()=>{
    if(!app.run)return;const name='popli-'+app.run.mode+'-'+app.run.seed+'.json';
    // En el WebView de Android un enlace de descarga no hace nada; el contenedor abre el selector de archivos del sistema.
    const bridge=window.PopliAndroid;
    if(bridge&&typeof bridge.saveReplay==='function'){try{bridge.saveReplay(name,JSON.stringify(app.run));}catch(e){UI.toast('No se pudo exportar la repetición');}return;}
    const blob=new Blob([JSON.stringify(app.run,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  // Respuesta del contenedor Android tras guardar o cancelar la exportación.
  app.replaySaved=function(ok){UI.toast(ok?'Repetición guardada':'No se pudo guardar la repetición');};

  // ---------- Retos y repeticiones importadas ----------
  const MAX_REPLAY_BYTES = 2 * 1024 * 1024;
  let pendingChallenge = null, mine = null;
  $('#rChallenge').addEventListener('click', () => {
    const run = app.run; if (!run) return;
    try {
      const code = P.challenge.encode({ mode: run.mode, seed: run.seed, rules: run.mode === 'evolution' ? run.ruleset : run.rev, score: run.claimedScore });
      mine = { name: P.MODES[run.mode].name, score: run.claimedScore, code };
      $('#chMine').hidden = false; $('#chMineCode').value = code;
      $('#chMineTxt').textContent = mine.name + ' · ' + fmt(mine.score) + ' puntos. Quien use el código juega la misma partida (misma semilla y reglas) e intenta superarte.';
      UI.show('challenge');
    } catch (e) { UI.toast(e.message); }
  });
  const shareText = () => 'Reto POPLI en ' + mine.name + ': supera ' + fmt(mine.score) + ' puntos. Código: ' + mine.code;
  $('#chCopy').addEventListener('click', () => {
    const v = $('#chMineCode').value, done = () => UI.toast('Código copiado');
    const fallback = () => { const i = $('#chMineCode'); i.focus(); i.select(); try { document.execCommand('copy') ? done() : UI.toast('Selecciona el código y cópialo'); } catch (e) { UI.toast('Selecciona el código y cópialo'); } };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v).then(done, fallback); else fallback();
  });
  $('#chShare').addEventListener('click', () => {
    if (!mine) return; const text = shareText(), bridge = window.PopliAndroid;
    if (bridge && typeof bridge.shareText === 'function') bridge.shareText(text);
    else if (navigator.share) navigator.share({ text }).catch(() => {});
    else $('#chCopy').click();
  });
  $('#chCode').addEventListener('input', () => {
    const v = $('#chCode').value.trim(); pendingChallenge = null; $('#chPlay').disabled = true;
    if (!v) { $('#chInfo').textContent = ''; return; }
    try {
      const c = P.challenge.decode(v), current = c.mode === 'evolution' ? 2 : P.ARCADE_REV;
      pendingChallenge = c; $('#chPlay').disabled = false;
      $('#chInfo').textContent = P.MODES[c.mode].name + ' · supera ' + fmt(c.score) + ' · semilla ' + c.seed + (c.rules === current ? '' : ' · reglas anteriores (versión ' + c.rules + '): la partida usa esas reglas');
    } catch (e) { $('#chInfo').textContent = e.message; }
  });
  $('#chPlay').addEventListener('click', () => { const c = pendingChallenge; if (c) app.start(c.mode, { seed: c.seed, challenge: c }); });
  // Comprueba una repetición importada: formato y límites (normalizeReplay), y que la puntuación declarada coincide al reproducirla.
  app.openReplayText = function (text) {
    if (typeof text !== 'string' || text.length > MAX_REPLAY_BYTES) { UI.toast('La repetición es demasiado grande (máximo 2 MB)'); return false; }
    let run; try { run = P.normalizeReplay(JSON.parse(text)); } catch (e) { UI.toast(e instanceof SyntaxError ? 'El archivo no es una repetición de POPLI' : e.message); return false; }
    let real; try { real = P.runReplay(run); } catch (e) { UI.toast('Repetición incompatible: ' + e.message); return false; }
    if (run.claimedScore != null && real.score !== run.claimedScore) UI.toast('Ojo: dice ' + fmt(run.claimedScore) + ' puntos, pero reproducida da ' + fmt(real.score));
    else UI.toast('Repetición comprobada: ' + fmt(real.score) + ' puntos');
    app.watchReplay(run, 'challenge'); return true;
  };
  $('#chImport').addEventListener('click', () => {
    const bridge = window.PopliAndroid; // el WebView de Android no abre selectores de archivos por sí solo
    if (bridge && typeof bridge.openReplay === 'function') bridge.openReplay(); else $('#chFile').click();
  });
  $('#chFile').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
    if (f.size > MAX_REPLAY_BYTES) { UI.toast('La repetición es demasiado grande (máximo 2 MB)'); return; }
    f.text().then(app.openReplayText, () => UI.toast('No se pudo leer el archivo'));
  });
  $('#rReplay').addEventListener('click', () => { if (app.run) watch(app.run); });
  $('#btnReplayExit').addEventListener('click', exitReplay);
  $('#btnReplaySpeed').addEventListener('click', (e) => { if (!app.rep) return; app.rep.speed = app.rep.speed === 1 ? 2 : app.rep.speed === 2 ? 0.5 : 1; e.target.textContent = app.rep.speed + '×'; });
  $('#trStart').addEventListener('click', () => app.start('training'));

  function finish(G) {
    P.audio.musicStop(); P.audio.over();
    // Duelo local: el turno se apunta y se vuelve a la pantalla del duelo; no toca perfil, récords ni monedas.
    if (G.duel) { try { UI.duelTurn(G); } catch (e) { UI.toast('No se pudo guardar el turno del duelo'); } app.G = null; UI.show('duel'); return; }
    const s = P.summary(G); let res;
    // Si el guardado falla, los resultados se muestran igual y el bucle de juego sigue vivo.
    try { res = UI.finishRun(G, s); } catch (e) { res = { newAch: [], missions: [], records: [], xp: 0, levelUp: false, unlocked: [], isBest: false, rank: 0, level: P.levelFromXp(UI.profile().xp) }; UI.toast('No se pudo guardar el progreso de esta partida'); }
    app.run = P.makeReplay(G);
    // Estrellas y monedas: si el guardado falla, se avisa y los resultados se ven igual.
    let story = null, coins = 0, ody = null;
    try { if (G.story) story = P.story.finish(G, s); else if (G.mode === 'odyssey') ody = UI.odysseyRound(G); else coins = P.story.arcadeCoins(G, s); } catch (e) { UI.toast('No se pudieron guardar las monedas de esta partida'); }
    UI.showResults(G, s, res, { hasReplay: G.rec.length > 0 && G.rec.length <= P.MAX_INPUTS });
    if (story) UI.storyResults(G, story); else if (ody) UI.odysseyResults(G, ody); else UI.arcadeCoins(coins);
    if (res.newAch.length) setTimeout(() => UI.toast('Logro: ' + res.newAch[0].name), 900);
    if (res.isBest && !story) setTimeout(() => { if (document.body.dataset.screen === 'results') { P.audio.ui('record'); P.feel.haptic('record'); } }, 350);
  }
  function watch(run,returnTo='results') {
    try {run = P.normalizeReplay(run);}catch(e){UI.toast('Repetición incompatible: '+e.message);return;} const G = P.createGame({ mode: run.mode, seed: run.seed, cfg: run.cfg, ruleset:run.ruleset, rev:run.rev, events:true });
    app.rep = { G, inputs: run.inputs, idx: 0, ticks: run.ticks, speed: 1, acc: 0, why:run.why,returnTo }; app.acc = 0; app.G = null; fx.clear(); app.cache = {}; app.disp = 0;
    P.audio.resume(); $('#replayBadge').hidden = false; $('#btnReplaySpeed').textContent = '1×'; UI.show('replay'); buildTarget(G); P.audio.musicStart();
  }
  app.watchReplay=(run,back='profile')=>watch(run,back);
  function exitReplay() { P.audio.musicStop(); const back=app.rep&&app.rep.returnTo||'results'; app.rep = null; UI.show(back); }

  // ---------- Atracción de fondo (menús) ----------
  function ensureAttract() {
    if (!app.attract || app.attract.over || app.attract.t > 180) { /* zen no termina: se renueva para que su historial no crezca sin límite */ app.attract = P.createGame({ mode: 'zen', seed: (Math.random() * 4e9) >>> 0, events: true, cfg: { fixedD: 0.45, spawnMul: 1.1 } }); app.abot = P.makeBot({ delay: 1.1, err: 0.5, gap: 1.1 }, 11); app.attract.t = 0; }
  }

  // ---------- Eventos de simulación -> fx/audio ----------
  function rgbOf(ci) { return hexArr(ci); }
  function onEvents(G, o) {
    const mat = P.settings.material, snd = o.sound !== false, small = o.small, vib = o.haptic === false ? () => {} : (k, op) => P.feel.haptic(k, op); // las repeticiones no vibran
    for (const e of G.events) {
      switch (e.t) {
        case 'pop': {
          const hex = P.colorHex(e.color), rgb = hexArr(e.color);
          // ~30 % de los pops normales llevan una variante sensorial (feel.js). Solo cosmético: no toca puntos ni repeticiones.
          const variant = P.feel.pick(mat, { chain: e.chain, small }), mod = variant && P.FEEL.mods[variant];
          fx.burst(mat, e.x, e.y, hex, { vx: e.vx, vy: e.vy, r: e.r, chain: e.chain, variant, scale: small ? 0.8 : Math.min(1.5,1+(e.combo||0)/100) });
          if (!small) { if (e.pts && (!e.chain || Math.random() < 0.5)) fx.text(e.x, e.y - e.r * 0.3, '+' + fmt(e.pts), e.perfect ? [255, 255, 255] : rgb, e.perfect ? 40 : 30); if (e.perfect) fx.text(e.x, e.y + e.r * 0.5, 'PERFECTO', [255, 255, 255], 17); }
          if (mat === 'jelly' || mat === 'rubber') fx.ring(e.x, e.y, rgb, e.r * 1.7, 0.4, 3);
          if (snd) { P.audio.pop(mat, e.combo, e.x, e.otype, e.chain, { r: e.r, special: mod && mod.snd }); if (!small) vib('pop', { mat, chain: e.chain, variant }); }
          if (!small) fx.shake(e.otype === 'diamond' ? 4 : e.combo >= 20 ? 2.6 : 1.3);
          if (!small) { bump('hCombo'); P.audio.musicIntensity(P.evolution.active(G)?1:Math.min(1, G.combo / 40)); }
          break; }
        case 'bolt': fx.shock(e.x, e.y, 260, hexArr(e.color)); fx.burst('energy', e.x, e.y, P.colorHex(e.color), { r: 60, scale: 0.9 }); if (!small) banner('RAYO', 'Todas las ' + P.COLORS[e.color].name.toLowerCase() + ' válidas', hexArr(e.color)); if (snd) { P.audio.power('bolt', e.x); vib('power'); } break;
        case 'clock': fx.ring(e.x, e.y, [34, 29, 51], 300, 0.9, 4); if (!small) banner('CÁMARA LENTA', 'Media velocidad 5 s' + (G.cfg.dur ? ' · +4 s' : ''), [31, 111, 209]); if (snd) { P.audio.power('clock', e.x); vib('power'); } break;
        case 'rainbow': for (let i = 0; i < 6; i++) fx.ring(e.x, e.y, hexArr(i), 60 + i * 26, 0.5 + i * 0.05, 4); if (!small) banner('ARCOÍRIS', 'Combo +4', [138, 92, 200]); if (snd) { P.audio.power('rainbow', e.x); vib('power'); } break;
        case 'shield': fx.ring(e.x, e.y, [34, 29, 51], 120, 0.45, 6); if (!small) banner('ESCUDO', e.n === 1 ? 'Perdona tu próximo error' : 'Perdona tus 2 próximos errores', [18, 166, 107]); if (snd) { P.audio.power('shield', e.x); vib('shield'); } break;
        case 'shieldUse': fx.ring(e.x, e.y, [18, 166, 107], 110, 0.4, 7); if (!small) { fx.text(e.x, e.y - 30, 'ESCUDO', [18, 166, 107], 26); fx.text(e.x, e.y + 26, 'ERROR PERDONADO', [34, 29, 51], 16); } if (snd) { P.audio.power('shieldUse', e.x); vib('shieldUse', { force: true }); } break;
        case 'coin': if (!small) { fx.text(e.x, e.y - 30, '+1', [196, 128, 0], 32); const el = $('#hPower'), b = el && el.getBoundingClientRect(); if (b && b.width) { const tp = toV({ clientX: b.left + b.width / 2, clientY: b.top + b.height / 2 }); fx.fly(e.x, e.y, tp.x, tp.y); } } fx.burst('diamond', e.x, e.y, '#ffd21a', { r: 40, scale: 0.6 }); if (snd) { P.audio.power('coin', e.x); vib('coin'); } break;
        case 'fusion': fx.ring(e.x,e.y,e.unstable?[255,173,100]:[112,255,185],104,.42,5);fx.burst('energy',e.x,e.y,'#a6ffcb',{r:55,scale:.65});banner(e.name,e.level===2?'HÍBRIDO II · TOCA PARA LIBERAR':'HÍBRIDO I · COMBINA O LIBERA',e.unstable?[255,178,108]:[160,255,206]);if(snd){P.audio.fusion(e.id,e.level,e.x);vib('fuse');} break;
        case 'trace': for(let j=1;j<e.points.length;j++)fx.arc(...e.points[j-1],...e.points[j],[166,255,204]);if(e.closed)fx.arc(...e.points.at(-1),...e.points[0],[166,255,204]);banner(e.closed?'CIRCUITO CERRADO':'TRACE ×'+e.n,e.kind?e.kind.toUpperCase()+' · '+e.precision+'%':e.same?'BONO MONOCROMO':'CADENA', [160,255,206]);if(snd)P.audio.combo(e.n*3);break;
        case 'shift': if(e.state!=='normal'){banner(e.state==='warning'?'ANOMALÍA EN 2 S':P.evolution.shiftNames[e.state]||'GRAVEDAD LATERAL',P.evolution.shiftNames[e.kind]||'Flujo hacia la izquierda',[255,188,99]);if(snd)P.audio.rule();}break;
        case 'overdrive': if(e.on){banner('OVERDRIVE','×1.5 PUNTOS · 8 S',[164,255,212]);fx.pulse([120,255,180],.22);if(snd)P.audio.golden();}P.audio.musicIntensity(e.on?1:.25);break;
        case 'titanWarning': banner('TITÁN EN APROXIMACIÓN','LEVIATÁN DE CRISTAL',[204,205,255]);if(snd)P.audio.rule();break;
        case 'titanPhase': banner('LEVIATÁN / 0'+e.phase,(G.ruleset===2?['','ESPERA LA APERTURA','CIERRA CIRCUITOS ELEMENTALES','HÍBRIDO II + OVERDRIVE']:['','ROMPE LA CORAZA','FUSIONA O TRAZA','APUNTA AL PUNTO DÉBIL'])[e.phase],[204,205,255]);if(snd)P.audio.rule();break;
        case 'titanHit': fx.shock(e.x,e.y,135,[212,209,255]);fx.burst('glass',e.x,e.y,'#c7bfff',{r:75});if(snd){P.audio.crack(e.x,e.hp);vib('crack');}break;
        case 'titanBlocked': fx.ring(e.x,e.y,[255,175,117],64,.3,4);if(snd)P.audio.whiff(e.x);break;
        case 'titanAttackWarning': if(snd)P.audio.rule();break;
        case 'titanPulse': fx.shock(e.x,e.y,600,[255,180,120]);fx.shake(6);if(snd)P.audio.chain(e.x);break;
        case 'titanVictory': banner('TITÁN DERROTADO','REACTOR ESTABILIZADO',[166,255,204]);if(snd)P.audio.golden();break;
        case 'reaction': fx.shock(e.x,e.y,e.radius,e.active?[185,255,210]:[187,174,255]);fx.burst(e.kind==='unstable'?'magma':'energy',e.x,e.y,'#bdb6ff',{r:75,scale:1.2});if(snd){P.audio.reaction(e.kind,e.n,e.x);vib('chain');}if(e.n>=3||e.active)banner(e.active?'REACCIÓN OVERDRIVE':'REACCIÓN',e.n+' OBJETIVOS',[192,255,221]);break;
        case 'hybridLink':fx.arc(e.x1,e.y1,e.x2,e.y2,[196,171,255]);if(snd)P.audio.arc(e.x1);break;
        case 'portal':fx.ring(e.x,e.y,[120,216,255],105,.38,6);break;
        case 'invocation':banner('INVOCACIÓN','NUEVOS ELEMENTOS',[225,196,255]);if(snd)P.audio.rule();break;
        case 'titanCounterWarning':fx.ring(e.x,e.y,[255,146,100],300,1,3);if(snd)P.audio.rule();break;
        case 'titanCounter':fx.shock(e.x,e.y,300,[255,146,100]);if(snd)P.audio.chain(e.x);break;
        case 'titanFinalCharge':banner('NÚCLEO EN COLAPSO','PREPARA EL GOLPE FINAL',[210,255,185]);if(snd)P.audio.golden();break;
        case 'titanFinal':banner('¡AHORA!','TOCA EL PUNTO DÉBIL',[255,240,180]);if(snd)P.audio.combo(40);break;
        case 'bossIn': if (!small) banner('JEFE · ' + e.name.toUpperCase(), e.intro, [34, 29, 51]); if (snd && !small) { P.audio.ui('unlock'); vib('heavy', { force: true }); } break;
        case 'bossGuard': if (!small) fx.ring(e.x, e.y, [34, 29, 51], 150, 0.3, 3); if (snd && !small) P.audio.puff(e.x, true); break;
        case 'bossOpen': if (!small) banner('¡AHORA!', 'Golpea al jefe: ' + e.time.toFixed(0) + ' s', [226, 88, 15]); fx.ring(e.x, e.y, [226, 88, 15], 240, 0.45, 7); if (snd) { P.audio.power('shield', e.x); vib('power'); } break;
        case 'bossShield': fx.ring(e.x, e.y, [34, 29, 51], 220, 0.4, 6); if (snd && !small) P.audio.knock('metal', e.x, 0.5); break;
        case 'bossHit': fx.splat(e.x, e.y, [226, 88, 15], 10); fx.text(e.x, e.y - 40, '+' + e.pts, [226, 88, 15], 40); fx.shake(7); if (snd) { P.audio.knock('metal', e.x, 1); P.audio.bomb && P.audio.knock('ceramic', e.x, 0.8); vib('heavy', { force: true }); } break;
        case 'bossBlock': fx.ring(e.x, e.y, [34, 29, 51], 60, 0.2, 4); fx.text(e.x, e.y - 30, 'BLINDADO', [34, 29, 51], 26); if (snd) P.audio.knock('metal', e.x, 0.3); break;
        case 'bossPhase': if (!small) banner('FASE ' + e.phase, 'Más guardianes, ventana más corta', [34, 29, 51]); fx.shock(e.x, e.y, 360, [34, 29, 51]); if (snd) P.audio.chain(e.x); break;
        case 'bossDown': if (!small) banner(e.name.toUpperCase() + ' VENCIDO', '+' + e.bonus + ' puntos', [196, 128, 0]); fx.shock(e.x, e.y, 700, [196, 128, 0]); fx.splat(e.x, e.y, [34, 29, 51], 30); fx.shake(16); fx.pulse([255, 214, 100], 0.5); if (snd) { P.audio.ui('record'); P.audio.chain(e.x); vib('record', { force: true }); } break;
        case 'bossWave': fx.shock(e.x, e.y, e.r, [255, 179, 26]); if (snd && !small) P.audio.knock('magma', e.x, 0.6); vib('soft'); break;
        case 'bossAbsorb': fx.ring(e.x, e.y, hexArr(e.color), 40, 0.25, 3); break;
        case 'bossOrder': fx.text(e.x, e.y - 30, 'PRIMERO EL ' + e.next, [34, 29, 51], 26); if (snd) P.audio.whiff(e.x); break;
        case 'shiftWarn': if (!small) banner('SE ACERCA: ' + e.name, 'En un momento', [34, 29, 51]); if (snd && !small) P.audio.rule(); break;
        case 'shift': if (!small) banner(e.name, e.sub + ' · 6 s', [31, 111, 209]); fx.pulse([31, 111, 209], 0.15); if (snd && !small) { P.audio.slowmo(0.6); vib('power'); } break;
        case 'shiftEnd': if (!small) fx.text(P.W / 2, 200, 'TODO VUELVE A LA NORMALIDAD', [34, 29, 51], 26); if (snd && !small) P.audio.slowmo(1); break;
        case 'ninjaOut': fx.smoke(e.x, e.y, e.r, true); if (snd && !small) { P.audio.puff(e.x, false); vib('soft'); } break;
        case 'ninjaIn': fx.smoke(e.x, e.y, e.r * 0.8, false); fx.ring(e.x, e.y, [34, 29, 51], e.r * 1.6, 0.25, 3); if (snd && !small) P.audio.puff(e.x, true); break;
        case 'echo': fx.ring(e.x, e.y, hexArr(e.color), e.r * 2, 0.4, 3); if (snd && !small) P.audio.echo(e.x); break;
        case 'gulp': fx.ring(e.gx, e.gy, hexArr(e.color), 70, 0.2, 3); if (snd && !small) P.audio.gulp(e.gx, e.n); break;
        case 'release': fx.ring(e.x, e.y, hexArr(e.color), 140, 0.35, 4); break;
        case 'dodge': fx.ring(e.x, e.y, [226, 88, 15], 70, 0.25, 3); if (snd && !small) P.audio.whiff(e.x); break;
        case 'gestureFail': fx.ring(e.x,e.y,[255,185,108],54,.3,3);break;
        case 'wrong': fx.ring(e.x, e.y, [255, 70, 90], 90, 0.35, 5); fx.shake(5); fx.pulse([255, 40, 70], 0.25); if (snd) { P.audio.wrong(e.x); vib('wrong', { force: true }); } shakeEl('#hud'); break;
        case 'bomb': fx.shock(e.x, e.y, 460, [255, 70, 80]); fx.splat(e.x, e.y, [30, 30, 40], 14); fx.shake(18); fx.pulse([255, 40, 60], 0.55); if (snd) { P.audio.bomb(e.x); vib('bomb', { force: true }); } shakeEl('#hud'); break;
        case 'miss': fx.ring(e.x, e.y, [255, 255, 255], 70, 0.35, 3); if (snd && !small) P.audio.miss(); break;
        case 'whiff': if (snd) P.audio.whiff(e.x); fx.ring(e.x, e.y, [255, 255, 255], 36, 0.25, 2); break;
        case 'crack': fx.splat(e.x, e.y, [200, 235, 255], 8); fx.ring(e.x, e.y, [200, 235, 255], 80, 0.3, 4); if (snd) { P.audio.crack(e.x, e.hp); vib('crack'); } fx.shake(2.5); break;
        case 'split': fx.ring(e.x, e.y, hexArr(e.color), 110, 0.35, 4); break;
        case 'golden': if(small)break;fx.pulse([255, 214, 100], 0.4); if (snd) P.audio.golden(); banner('×2 DORADA', '6 segundos de puntos dobles', [255, 214, 100]); break;
        case 'mutate': fx.ring(e.x, e.y, hexArr(e.color), 80, 0.3, 4); if (snd && !small) P.audio.mutate(e.x); break;
        case 'perkStorm': fx.arc(e.x1, e.y1, e.x2, e.y2, hexArr(e.color)); fx.ring(e.x2, e.y2, hexArr(e.color), 120, 0.3, 4); if (snd) P.audio.power('bolt', e.x2); break;
        case 'perkBurst': fx.ring(e.x, e.y, [226, 88, 15], e.r, 0.35, 5); if (snd) P.audio.knock ? P.audio.knock('magma', e.x) : P.audio.arc(e.x); break;
        case 'perkCryo': if (!small) banner('CRIOGENIA', 'Todo va lento un momento', [31, 111, 209]); fx.ring(e.x, e.y, [31, 111, 209], 260, 0.6, 4); if (snd) P.audio.power('clock', e.x); break;
        case 'arc': fx.arc(e.x1, e.y1, e.x2, e.y2, hexArr(e.color)); if (snd) P.audio.arc(e.x1); break;
        case 'chain': fx.shock(e.x, e.y, e.radius, hexArr(e.color)); if (!small) { fx.shake(11); fx.pulse(hexArr(e.color), 0.35); } /* el fondo de los menús no sacude ni destella */ if (snd) { P.audio.chain(e.x); vib('combo'); } if (!small) { banner('EXPLOSIÓN EN CADENA', '', hexArr(e.color)); } break;
        case 'combo': if (!small) { if (snd) P.audio.combo(e.combo); banner('COMBO ' + e.combo, 'Multiplicador ×' + e.mult.toFixed(1), [255, 255, 255]); fx.pulse([255, 255, 255], 0.18); } break;
        case 'rule': if (!small) { buildTarget(G); if (!e.first) { if (snd) P.audio.rule(); banner('NUEVA REGLA', e.rule.text + (e.rule.sub ? ' · ' + e.rule.sub : ''), hexArr(P.validColors(e.rule)[0] || 0)); fx.pulse(hexArr(P.validColors(e.rule)[0] || 0), 0.22); } } break;
        case 'seq': buildTarget(G); if (snd) P.audio.linkTap(600, e.idx); break;
        case 'seqDone': fx.pulse([255, 255, 255], 0.3); banner('SECUENCIA COMPLETA', '+' + (300 * e.n), [255, 255, 255]); break;
        case 'life': if (snd) P.audio.life(e.gain); hudLives(G); break;
        case 'linkTap': fx.ring(e.x, e.y, hexArr(e.color), 70, 0.3, 4); if (snd) P.audio.linkTap(e.x, e.color); break;
        case 'linkDone': fx.text(e.x, e.y, '+' + fmt(e.pts), hexArr(e.color), 40); fx.shock(e.x, e.y, 200 + e.n * 50, hexArr(e.color)); fx.shake(7); if (snd) P.audio.chain(e.x); banner('ENLACE ×' + e.n, '', hexArr(e.color)); break;
        case 'holdStart': if (snd) P.audio.hold(e.x); break;
        case 'perfectStreak': fx.text(e.x, e.y - 70, 'RACHA PERFECTA ×' + e.n, [255, 255, 255], 24); break;
        case 'rhythm': fx.text(e.x, e.y + 56, e.off < 0.09 ? 'AL COMPÁS' : e.off < 0.2 ? 'BIEN' : '', [255, 255, 255], 18); break;
        case 'beat': if (snd && !small) P.audio.beat(e.n); { const el = $('#hud'); } break;
      }
    }
    G.events.length = 0;
  }
  const bumped = {};
  function bump(id) { if (bumped[id] === app.frameN) return; bumped[id] = app.frameN; const el = $('#' + id); if (!el) return; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
  function shakeEl(sel) { const el = $(sel); if (!el || !(P.settings.motion&&!P.reducedMotion)) return; el.classList.remove('shk'); void el.offsetWidth; el.classList.add('shk'); }
  let bannerT = 0;
  function banner(t, sub, rgb) { const b = $('#banner'); b.innerHTML = '<b>' + t + '</b>' + (sub ? '<span>' + sub + '</span>' : ''); b.style.setProperty('--c', P.rgba(rgb || [255, 255, 255], 1)); b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove('on'), 1700); }

  // ---------- HUD ----------
  const GL = { tri: '▲', sq: '■', dia: '◆', star: '★', hex: '⬢', cross: '✚' };
  const pip = (ci, cls) => '<i class="pip ' + (cls || '') + '" style="--c:' + P.colorHex(ci) + '">' + (P.settings.colorblind ? GL[P.COLORS[ci].glyph] : '') + '</i>';
  function buildTarget(G) {
    const r = G.rule, box = $('#hTarget'); let h = '';
    if (r.kind === 'single') h = '<small>TOCA SOLO</small><div class="pips">' + pip(r.targets[0]) + '</div><strong>' + P.COLORS[r.targets[0]].name + '</strong>';
    else if (r.kind === 'double') h = '<small>TOCA CUALQUIERA</small><div class="pips">' + pip(r.targets[0]) + pip(r.targets[1]) + '</div><strong>' + P.COLORS[r.targets[0]].name + ' · ' + P.COLORS[r.targets[1]].name + '</strong>';
    else if (r.kind === 'forbidden') h = '<small>TOCA ESTOS</small><div class="pips">' + pip(r.targets[0]) + pip(r.targets[1]) + '<span class="sep">NUNCA</span>' + pip(r.forbidden[0], 'no') + '</div>';
    else if (r.kind === 'sequence' || r.kind === 'memory') {
      const show = r.kind === 'sequence' || G.t < r.showUntil;
      h = '<small>' + (r.kind === 'memory' ? (show ? 'MEMORIZA' : 'REPITE LA SECUENCIA') : 'EN ORDEN') + '</small><div class="pips seq">' + r.seq.map((c, i) => (i < r.seqIdx ? pip(c, 'done') : show ? pip(c, i === r.seqIdx ? 'cur' : '') : '<i class="pip hid' + (i === r.seqIdx ? ' cur' : '') + '">?</i>')).join('<span class="arr">›</span>') + '</div>';
      app.cache.mem = show;
    }
    else if (r.kind === 'word') h = '<small>' + (r.wordMode === 'ink' ? 'TOCA EL COLOR DE LA TINTA' : 'TOCA EL COLOR QUE DICE LA PALABRA') + '</small><strong class="word" style="color:' + P.colorHex(r.word.ink) + '">' + P.COLORS[r.word.idx].name + '</strong>' + (P.settings.colorblind ? '<div class="pips">' + pip(r.word.ink) + '</div>' : ''); // en daltónico la tinta lleva su símbolo
    box.innerHTML = h; box.dataset.kind = r.kind;
    document.documentElement.style.setProperty('--acc', P.colorHex(P.validColors(r)[0] || 0));
  }
  function hudLives(G) { const el = $('#hLives'); if (!G.cfg.lives) { el.innerHTML = ''; return; } let h = ''; for (let i = 0; i < Math.max(G.cfg.lives, G.lives); i++) h += '<i class="life' + (i < G.lives ? '' : ' off') + '"></i>'; el.innerHTML = h; }
  const setT = (id, v) => { if (app.cache[id] !== v) { app.cache[id] = v; $('#' + id).textContent = v; } };
  // Escrituras del HUD solo cuando cambia el valor: cada escritura de estilo puede forzar un recálculo de diseño.
  const setS = (sel, prop, v) => { const k = sel + '|' + prop; if (app.cache[k] !== v) { app.cache[k] = v; const el = $(sel); if (prop.startsWith('--')) el.style.setProperty(prop, v); else el.style[prop] = v; } };
  const setA = (sel, prop, v) => { const k = sel + '#' + prop; if (app.cache[k] !== v) { app.cache[k] = v; $(sel)[prop] = v; } };
  function hudTick(G, force) {
    app.disp += (G.score - app.disp) * 0.22; if (Math.abs(G.score - app.disp) < 1) app.disp = G.score;
    setT('hScore', fmt(app.disp)); setT('hMult', '×' + G.mult.toFixed(1)); setT('hCombo', G.combo > 1 ? 'COMBO ' + G.combo : '');
    setS('#hMultBar', 'width', (G.mult >= 8 ? 100 : (G.combo % 5) * 20) + '%');
    if (G.cfg.dur) { const t = Math.max(0, G.timeLeft), m = Math.floor(t / 60), s = Math.floor(t % 60); setT('hTime', m + ':' + (s < 10 ? '0' : '') + s); $('#hTime').classList.toggle('warn', t < 10); } else { const t = Math.floor(G.t); setT('hTime', Math.floor(t / 60) + ':' + (t % 60 < 10 ? '0' : '') + (t % 60)); }
    if (force || app.cache.lives !== G.lives) { app.cache.lives = G.lives; hudLives(G); }
    const r = G.rule, bar = $('#hRuleBar i'); if (r.endsAt < 1e8) { const k = Math.max(0, Math.min(1, (r.endsAt - G.t) / Math.max(0.1, r.endsAt - r.startT))); bar.style.transform = 'scaleX(' + k + ')'; $('#hRuleBar').classList.toggle('warn', r.endsAt - G.t < 3); } else bar.style.transform = 'scaleX(1)';
    if ((r.kind === 'memory') && (G.t < r.showUntil) !== app.cache.mem) buildTarget(G);
    { const bits = []; if (G.shield) bits.push('ESCUDO ×' + G.shield); if (G.slowT > 0) bits.push('LENTO ' + G.slowT.toFixed(1) + 's'); if (G.cfg.powers) bits.push('● ' + G.coins); setT('hPower', bits.join('  ·  ')); setA('#hPower', 'className', 'gold power' + (bits.length ? ' on' : '')); }
    if (G.story) { const sg = P.story.progress(G); setT('hGoal', sg.text); setA('#hGoal', 'className', 'goal on'); } else setA('#hGoal', 'className', 'goal');
    if (G.goldT > 0) { setT('hGold', '×2 DORADA ' + G.goldT.toFixed(1) + 's'); setA('#hGold', 'className', 'gold on'); } else setA('#hGold', 'className', 'gold');
    if (app.ghost && !app.rep) { const i = Math.min(app.ghost.length - 1, Math.floor(G.t)), a = app.ghost[i] || 0, b = app.ghost[Math.min(app.ghost.length - 1, i + 1)] || a, gs = a + (b - a) * (G.t - Math.floor(G.t)), d = G.score - gs; setT('hGhost', 'FANTASMA ' + fmt(gs) + '  ' + (d >= 0 ? '+' : '−') + fmt(Math.abs(d))); setA('#hGhost', 'className', 'ghost on ' + (d >= 0 ? 'up' : 'down')); } else setA('#hGhost', 'className', 'ghost');
    const e=G.evo;setA('#hEvolution','hidden',!e);setA('#evoStatus','hidden',!e);
    document.body.classList.toggle('overdrive',P.evolution.active(G));
    if(e){const b=e.boss,active=P.evolution.active(G);setT('hEnergy',active?'OVERDRIVE '+Math.ceil((e.until-G.tick)/60)+'s':'ENERGÍA '+e.charge+'%');setS('#hEnergyBar','transform','scaleX('+(Math.max(0,Math.min(100,active?(e.until-G.tick)/480*100:e.charge))/100).toFixed(3)+')');
      setT('evoShift',e.shift==='warning'?'AVISO · '+(P.evolution.shiftNames[e.nextShift]||'GRAVEDAD'):P.evolution.shiftNames[e.shift]||'CAMPO ESTABLE');
      setT('evoInstruction',G.ruleset===2?(b.phase===1?(b.stage==='exposed'?'TOCA EL NÚCLEO':'CORAZA · ESPERA EL PULSO'):b.phase===2?(b.hp===2?'CIRCUITO CERRADO · '+P.COLORS[b.weakColor].name:'CIRCUITO CON HÍBRIDO · '+P.COLORS[b.weakColor].name):b.phase===3?(b.stage==='final'?'¡GOLPE FINAL!':b.finalReady?'NÚCLEO EN COLAPSO':'LIBERA HÍBRIDO II EN OVERDRIVE'):'FUSIONA 2 · TRAZA 3+ · TOCA HÍBRIDO'):(b.phase===2?'TRAZA 3+ ORBES O FUSIONA':'TOQUE · FUSIÓN 2 · TRACE 3+'));
      setS('#evoStatus','--weak',b.phase&&G.ruleset===2?P.colorHex(b.weakColor):'#ddd8ff');
      setT('evoBoss',b.defeated?'TITÁN DERROTADO':b.phase?'LEVIATÁN '+b.phase+'/3  ·  '+b.hp+'/'+b.max+(b.warning?'  ·  PULSO INMINENTE':''):'LEVIATÁN EN '+Math.max(0,Math.ceil(20-G.t))+'s');}
    if (G.rule.id !== app.cache.rid) { app.cache.rid = G.rule.id; }
  }
  function countdownTick(dt) {
    const c = $('#countdown'), v = Math.ceil(app.countdown - 0.3);
    if (app.countdown > 0) { app.countdown -= dt; const n = Math.ceil(app.countdown - 0.3), txt = n > 0 ? String(n) : app.countdown > 0 ? '¡YA!' : ''; if (app.cache.cd !== txt) { app.cache.cd = txt; c.textContent = txt; c.classList.remove('on'); void c.offsetWidth; c.classList.add('on'); if (txt) P.audio.tick(txt === '¡YA!'); } if (app.countdown <= 0) { c.textContent = ''; c.classList.remove('on'); app.cache.cd = ''; releaseEarly(); } }
  }

  // ---------- Actualización ----------
  function stepGame(G, dt, feed) {
    app.acc += dt * (feed.speed || 1); let n = 0;
    while (app.acc >= DT && n++ < 6 && !G.over) { P.step(G, feed.inputs()); onEvents(G, { sound: true }); app.acc -= DT; if (feed.after) feed.after(G); }
    if (n >= 6) app.acc = 0;
  }
  function update(dt) {
    app.fpsA += dt; app.fpsN++; if (app.fpsA > 2) { const f = app.fpsN / app.fpsA; app.fpsA = 0; app.fpsN = 0; if (P.settings.fps) $('#fps').textContent = Math.round(f) + ' FPS'; if (f < 42 && GAME[screen()] && P.settings.particles > 0) { if (++app.lowN >= 2) { P.settings.particles--; app.lowN = 0; UI.toast('Calidad de partículas reducida para mantener la fluidez'); } } else app.lowN = 0; }
    app.slow = 0;
    const sc = screen();
    if (sc === 'game' && app.G) {
      const G = app.G;
      if (app.countdown > 0) { countdownTick(dt); fx.update(dt); hudTick(G); return; }
      fx.update(dt);
      if (!G.over) { stepGame(G, dt, { inputs }); if (G.slowK != null) P.audio.slowmo(G.slowK); } else if ((app.overT += dt) > 1.1) { const g = G; app.G = null; finish(g); return; } else if (app.overT === dt) { banner(G.overWhy === 'victory' ? 'VICTORIA' : G.overWhy === 'lives' ? 'SIN VIDAS' : G.overWhy === 'quit' ? 'FIN' : '¡TIEMPO!', '', [255, 255, 255]); }
      hudTick(G);
    } else if (sc === 'pause') { /* congelado */ }
    else if (sc === 'replay' && app.rep) {
      const R = app.rep, G = R.G; fx.update(dt);
      if (!G.over && G.tick < R.ticks) { app.acc += dt * R.speed; let n = 0; while (app.acc >= DT && n++ < 8 && !G.over && G.tick < R.ticks) { const cur = []; while (R.idx < R.inputs.length && R.inputs[R.idx].k === G.tick + 1) { const i = R.inputs[R.idx++]; cur.push({ k: i.t, x: i.x, y: i.y, id: i.id }); if (i.t === 'd') fx.ring(i.x, i.y, [255, 255, 255], 44, 0.3, 3); } P.step(G, cur); onEvents(G, { sound: true, haptic: false }); app.acc -= DT; } }
      if(G.tick===R.ticks&&R.why==='quit'&&!G.over)P.endGame(G,'quit');
      hudTick(G);
    } else if (sc === 'collection') { fx.update(dt); UI.drawThumbs(performance.now() / 1000); }
    else if (sc === 'sandbox') { fx.update(dt); P.sandboxUI.update(dt); }
    else if (ATTRACT[sc]) {
      ensureAttract(); const G = app.attract; fx.update(dt); app.acc += dt; let n = 0;
      while (app.acc >= DT && n++ < 4 && !G.over) { const user = app.apending.splice(0), bot = app.abot(G); P.step(G, user.length ? user : bot); onEvents(G, { sound: user.length > 0, small: true }); app.acc -= DT; }
      if (n >= 4) app.acc = 0;
    }
  }

  // ---------- Render ----------
  function currentG() { const sc = screen(); if (sc === 'game' || sc === 'pause') return app.G; if (sc === 'replay') return app.rep && app.rep.G; if (sc === 'collection' || sc === 'sandbox') return null; return app.attract; }
  function drawEvolution(G,t) {
    if(!G.evo)return;const e=G.evo,b=e.boss,active=P.evolution.active(G);
    ctx.save();
    if(e.shift!=='normal'){
      ctx.strokeStyle=e.shift==='warning'?'#e2580f88':'#e2580f77';ctx.lineWidth=3;
      for(let x=100;x<W;x+=200){ctx.beginPath();ctx.moveTo(x+22,165);ctx.lineTo(x,165);ctx.lineTo(x+11,154);ctx.moveTo(x,165);ctx.lineTo(x+11,176);ctx.stroke();}
    }
    if(active){ctx.strokeStyle='#0d8a58';ctx.lineWidth=6;ctx.setLineDash([25,9]);ctx.strokeRect(13,114,W-26,H-128);ctx.setLineDash([]);}
    if(b.phase&&!b.defeated){
      ctx.translate(b.x,b.y);const c=b.phase===2?'#e2580f':'#6b3fb0';
      ctx.fillStyle='#0e1422';ctx.strokeStyle=c;ctx.lineWidth=5;
      if(b.warning){ctx.strokeStyle='#e2580f';ctx.setLineDash([25,15]);ctx.beginPath();ctx.arc(0,0,Math.min(600,150+450*(1-(b.attackAt-G.tick)/120)),0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);}
      ctx.strokeStyle=c;ctx.beginPath();for(let j=0;j<8;j++){const a=j*Math.PI/4+((P.settings.motion&&!P.reducedMotion)?t*.12:0);const x=Math.cos(a)*123,y=Math.sin(a)*123;j?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.closePath();ctx.fill();ctx.stroke();
      for(let j=0;j<6;j++){const a=j*Math.PI/3;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(Math.cos(a)*91,Math.sin(a)*91);ctx.lineTo(Math.cos(a+.45)*88,Math.sin(a+.45)*88);ctx.closePath();ctx.fillStyle=j%2?'#777aa6':'#a8a2de';ctx.fill();ctx.strokeStyle='#121827';ctx.lineWidth=3;ctx.stroke();}
      ctx.fillStyle='#0b1120';ctx.beginPath();ctx.arc(0,0,42,0,Math.PI*2);ctx.fill();ctx.strokeStyle=c;ctx.lineWidth=3;ctx.stroke();
      ctx.fillStyle=c;ctx.font='700 27px ui-monospace,monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(b.phase===2?'⇄':b.phase===3?'◎':'×'+b.hp,0,0);
      if(b.phase===3){ctx.fillStyle='#ffd21a';ctx.beginPath();ctx.arc(b.weakX-b.x,b.weakY-b.y,30,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=4;ctx.stroke();}
      ctx.translate(-b.x,-b.y);
    }
    for(const g of Object.values(e.gestures)){const pts=g.ids.map(id=>G.orbs.find(o=>o.id===id)).filter(Boolean);ctx.strokeStyle='#0d8a58';ctx.lineWidth=6;ctx.lineJoin='round';ctx.setLineDash([12,7]);ctx.beginPath();ctx.moveTo(g.sx,g.sy);for(const o of pts)ctx.lineTo(o.x,o.y);ctx.lineTo(g.x,g.y);ctx.stroke();ctx.setLineDash([]);for(const o of pts){ctx.beginPath();ctx.arc(o.x,o.y,o.r+13,0,Math.PI*2);ctx.stroke();}}
    ctx.restore();
  }
  function drawBackground(t, G) {
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0); ctx.fillStyle = P.PAPER; ctx.fillRect(0, 0, view.w, view.h);
    let tg = [61, 123, 255];
    if (G) { const vc = P.validColors(G.rule); if (vc.length) { tg = [0, 0, 0]; vc.forEach((c) => { const r = hexArr(c); tg[0] += r[0] / vc.length; tg[1] += r[1] / vc.length; tg[2] += r[2] / vc.length; }); } }
    else tg = hexArr(UI.preview.ci === undefined ? 1 : UI.preview.ci);
    for (let i = 0; i < 3; i++) app.bg[i] += (tg[i] - app.bg[i]) * 0.05;
    const inten = 0.16 + (G ? Math.min(G.combo, 60) / 60 * 0.2 : 0.04), R = Math.max(view.w, view.h);
    const x1 = view.w * (0.25 + 0.08 * Math.sin(t * 0.21)), y1 = view.h * (0.35 + 0.1 * Math.cos(t * 0.17)), x2 = view.w * (0.78 + 0.06 * Math.cos(t * 0.15)), y2 = view.h * (0.72 + 0.08 * Math.sin(t * 0.23));
    // Manchas de color del ambiente: tinta que se multiplica sobre el papel, no luz que se suma.
    ctx.globalCompositeOperation = 'multiply';
    let g = ctx.createRadialGradient(x1, y1, 0, x1, y1, R * 0.62); g.addColorStop(0, P.rgba(app.bg, inten)); g.addColorStop(1, P.rgba(app.bg, 0)); ctx.fillStyle = g; ctx.fillRect(0, 0, view.w, view.h);
    g = ctx.createRadialGradient(x2, y2, 0, x2, y2, R * 0.5); g.addColorStop(0, P.rgba(P.mix(app.bg, P.INK_RGB, 0.15), inten * 0.6)); g.addColorStop(1, P.rgba(app.bg, 0)); ctx.fillStyle = g; ctx.fillRect(0, 0, view.w, view.h);
    ctx.globalCompositeOperation = 'source-over';
    // Papel, trama y bordes: estructura fija, ya dibujada en bgLayer.
    buildBgLayer(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bgLayer, 0, 0); ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  }
  function drawLinks(G, a, t) {
    const groups = {}; for (const o of G.orbs) if (o.type === 'link') (groups[o.gid] = groups[o.gid] || []).push(o);
    ctx.globalCompositeOperation = 'multiply'; ctx.lineJoin = 'round';
    for (const k in groups) { const g = groups[k]; if (g.length < 2) continue; const rgb = hexArr(g[0].color), lit = g.filter((o) => o.tapped >= 0).length / g.length;
      for (let i = 0; i < g.length; i++) { const A = g[i], B = g[(i + 1) % g.length]; if (g.length === 2 && i === 1) break; ctx.beginPath(); ctx.moveTo(A.x, A.y); const n = 6; for (let s = 1; s < n; s++) { const f = s / n, j = Math.sin(t * 30 + s * 2.1 + i) * 8 * Math.sin(f * 3.14); ctx.lineTo(A.x + (B.x - A.x) * f - (B.y - A.y) * j / 120, A.y + (B.y - A.y) * f + (B.x - A.x) * j / 120); } ctx.lineTo(B.x, B.y); ctx.strokeStyle = P.rgba(rgb, 0.35 + lit * 0.45); ctx.lineWidth = 9; ctx.stroke(); ctx.strokeStyle = 'rgba(34,29,51,' + (0.45 + lit * 0.5) + ')'; ctx.lineWidth = 2.2; ctx.stroke(); } }
    ctx.globalCompositeOperation = 'source-over';
  }
  function render(ms) {
    const t = (P.settings.motion&&!P.reducedMotion) ? ms / 1000 : 0, sc = screen(), G = currentG(), inGame = !!GAME[sc], a = Math.min(1, app.acc / DT);
    drawBackground(t, G);
    const sx = (Math.random() - 0.5) * fx.shakeV, sy = (Math.random() - 0.5) * fx.shakeV;
    ctx.save(); ctx.translate(view.ox + sx, view.oy + sy); ctx.scale(view.s, view.s);
    if (inGame) { ctx.strokeStyle = 'rgba(34,29,51,0.28)'; ctx.lineWidth = 2.5; const x0 = 8, y0 = 96, x1 = W - 8, y1 = H - 8, L = 44; ctx.beginPath(); [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]].forEach((c) => { ctx.moveTo(c[0], c[1] + c[3] * L); ctx.lineTo(c[0], c[1]); ctx.lineTo(c[0] + c[2] * L, c[1]); }); ctx.stroke(); }
    if(sc==='collection'){ /* dedicated accessible material stage in UI */ }
    else if (sc === 'sandbox') P.sandboxUI.draw(ctx, t);
    else if (G) {
      if(inGame&&G.ruleset===2)P.evoRender.field(ctx,G,t);
      if (sc !== 'collection') fx.drawUnder(ctx);
      drawLinks(G, a, t);
      if (G.boss && P.drawBoss) P.drawBoss(ctx, G, t);
      const sk = G.sizeK || 1;
      for (const o of G.orbs) { const x = o.px + (o.x - o.px) * a, y = o.py + (o.y - o.py) * a; P.drawOrb(ctx, o, x, y, o.r * sk, t, P.settings.material); }
    }
    if(inGame&&G){if(G.ruleset===2)P.evoRender.foreground(ctx,G,t);else drawEvolution(G,t);}
    if(sc!=='collection')fx.draw(ctx);
    if (sc === 'game' && !app.paused && app.pointerType !== 'touch' && app.pointerType !== 'pen') { const m = app.mouse; ctx.strokeStyle = 'rgba(34,29,51,0.85)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(m.x, m.y, 18, 0, 6.2832); ctx.stroke(); ctx.fillStyle = 'rgba(34,29,51,0.9)'; ctx.beginPath(); ctx.arc(m.x, m.y, 2.5, 0, 6.2832); ctx.fill(); }
    ctx.restore();
    if (P.settings.flashes && fx.flash > 0.01) { ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0); ctx.fillStyle = P.rgba(fx.flashRgb, Math.min(0.4, fx.flash * 0.5)); ctx.fillRect(0, 0, view.w, view.h); }
    const cur = sc === 'game' ? 'crosshair' : 'default'; if (app.cursor !== cur) { app.cursor = cur; cv.style.cursor = cur; }
  }

  // Ritmo de dibujo: la simulación va a 60 Hz, así que no se dibuja más de 60 veces por segundo (pantallas de 90/120 Hz),
  // los menús se dibujan a 30 y la pausa solo una vez. Ahorra batería y calor en el teléfono.
  let nextDraw = 0, drawnScreen = '';
  function shouldDraw(ts) {
    const sc = screen();
    if (sc === 'pause') { if (drawnScreen === 'pause' && !app.dirty) return false; }
    else if (ts + 1.5 < nextDraw) return false;
    const step = GAME[sc] || sc === 'sandbox' ? 1000 / 60 : 1000 / 30;
    nextDraw = ts - nextDraw > 100 ? ts + step : nextDraw + step;
    drawnScreen = sc; app.dirty = false; return true;
  }
  function frame(ts) {
    const dt = Math.min(0.1, (ts - (app.last || ts)) / 1000); app.last = ts; app.frameN = (app.frameN || 0) + 1;
    try { update(dt); if (shouldDraw(ts)) render(ts); } catch (e) { console.error(e); if (P.errors) P.errors.record(e, 'bucle'); }
    requestAnimationFrame(frame);
  }
  UI.init(); UI.show('home'); requestAnimationFrame((t) => { app.last = t; frame(t); });
  setTimeout(() => UI.onboard(false), 600);
  $('#fps').hidden = false; setInterval(() => { $('#fps').style.display = P.settings.fps ? 'block' : 'none'; }, 800);
})();
