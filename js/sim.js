/* POPLI sim: simulación determinista a 60 Hz. Sin DOM, sin Math.random.
   Misma semilla + mismas entradas = misma puntuación (base de repeticiones, fantasmas y validación). */
(function (root) {
  'use strict';
  const P = (root.P = root.P || {});
  if (!P.evolution && typeof require === 'function') require('./evolution.js');
  if (!P.evolutionLegacy && typeof require === 'function') require('./evolution-legacy.js');
  if (!P.STORY && typeof require === 'function') require('./story.js');
  if (!P.boss && typeof require === 'function') require('./boss.js');
  if (!P.odyssey && typeof require === 'function') require('./odyssey.js');
  const E = P.evolution, evoFor=G=>G.ruleset===1?P.evolutionLegacy:E;
  const { clamp, lerp, DT, W, H } = P;
  const TOP = 120, GX = 16, GY = 9;

  P.TYPES = {
    normal:  { name: 'Normal',   pts: 100, desc: 'Aparece, flota y desaparece. La base de todo.' },
    fast:    { name: 'Veloz',    pts: 140, desc: 'Cruza la pantalla rebotando. Apunta por delante.' },
    ghost:   { name: 'Fantasma', pts: 160, desc: 'Parpadea. Solo se puede tocar cuando se ve.' },
    mutant:  { name: 'Mutante',  pts: 170, desc: 'Cambia de color una vez. Un aro avisa antes.' },
    golden:  { name: 'Dorada',   pts: 200, desc: 'Duplica toda la puntuación durante 6 s.' },
    splitter:{ name: 'Divisible',pts: 120, desc: 'Al romperla suelta 3 mini-bolitas.' },
    bomb:    { name: 'Bomba',    pts: -300, desc: 'No la toques: resta puntos, rompe el combo y empuja a las demás.' },
    prism:   { name: 'Prisma',   pts: 190, desc: 'Recorre colores. Tócala cuando muestre el objetivo.' },
    frozen:  { name: 'Congelada',pts: 240, desc: 'Necesita 3 toques para romperse.' },
    diamond: { name: 'Diamante', pts: 500, desc: 'Pequeña, rapidísima y muy valiosa.' },
    link:    { name: 'Enlace',   pts: 150, desc: 'Grupo conectado: toca todas en menos de 0,6 s.' },
    hold:    { name: 'Ancla',    pts: 300, desc: 'Mantén pulsado 0,7 s sin soltar.' },
    mini:    { name: 'Mini',     pts: 60,  desc: 'Fragmento de una Divisible.' },
    // Bolitas con poder: solo aparecen en los niveles que las activan (cfg.powers), así los modos de siempre no cambian.
    bolt:    { name: 'Rayo',     pts: 150, power: true, desc: 'Revienta todas las bolitas válidas de su color.' },
    clock:   { name: 'Reloj',    pts: 120, power: true, desc: 'Todo va a media velocidad 5 s y suma 4 s al reloj.' },
    rainbow: { name: 'Arcoíris', pts: 250, power: true, desc: 'Siempre es válida y sube el combo 4 de golpe.' },
    shield:  { name: 'Escudo',   pts: 100, power: true, desc: 'Perdona tu próximo error (máximo 2 a la vez).' },
    coin:    { name: 'Moneda',   pts: 50,  power: true, desc: 'Siempre es válida. Suma una moneda para la tienda.' },
  };
  P.POWERS = ['bolt', 'clock', 'rainbow', 'shield', 'coin'];
  // Bolitas con comportamiento desafiante. Como los poderes, solo salen en niveles que las piden (cfg.behaviors),
  // así que los modos arcade y sus repeticiones no cambian. Cada una lleva su señal visual (materials.js).
  Object.assign(P.TYPES, {
    evasive: { name: 'Esquiva', pts: 180, behavior: true, desc: 'Da un salto corto cada poco. Un aro punteado avisa antes.' },
    magnet:  { name: 'Imán',    pts: 160, behavior: true, desc: 'Atrae (+) o aparta (−) a las bolitas cercanas. Su campo se ve.' },
    pulse:   { name: 'Latido',  pts: 150, behavior: true, desc: 'Crece y se encoge al compás. Su zona táctil no cambia.' },
    ninja:   { name: 'Ninja',   pts: 220, behavior: true, desc: 'Suelta una bomba de humo y reaparece lejos. Antes asoma el humo; salta 2 veces como mucho.' },
    echo:    { name: 'Eco',     pts: 150, behavior: true, desc: 'Al reventarla vuelve una vez, más pequeña y en el mismo sitio. Tócala otra vez.' },
    glutton: { name: 'Tragona', pts: 170, behavior: true, desc: 'Se traga las bolitas pequeñas que roza y engorda. Al reventarla las suelta.' },
    guard:   { name: 'Guardián', pts: 120, desc: 'Protege a un jefe. Siempre vale (salvo las copias punteadas con ×). Rómpelos para abrir su ventana.' },
  });
  // Alteraciones del entorno (Reality Shift) para las láminas que las declaran: se anuncian 1,2 s antes, duran 6 s,
  // entran y salen en 0,5 s y nunca se solapan. Cambian el ritmo, el viento o el tamaño, no las reglas de color.
  P.SHIFTS = {
    slow:  { name: 'MAREA LENTA', sub: 'Todo va más despacio', speed: 0.6 },
    fast:  { name: 'CORRIENTE', sub: 'Todo va más deprisa', speed: 1.35 },
    wind:  { name: 'VIENTO', sub: 'Las bolitas derivan de lado', wind: 170 },
    big:   { name: 'LUPA', sub: 'Las bolitas crecen', size: 1.25 },
    small: { name: 'MINIATURA', sub: 'Las bolitas encogen', size: 0.82 },
  };
  P.SHIFT_LIMIT = { dur: 6, warn: 1.2, ramp: 0.5, maxWind: 380 };
  // Límites centralizados: cuántas a la vez, cuánto pesan al elegir y sus parámetros físicos acotados.
  P.BEHAVIORS = {
    evasive: { maxAlive: 2, weight: 9, every: 1.6, warn: 0.4, dash: 480, dashT: 0.22 },
    magnet:  { maxAlive: 1, weight: 6, radius: 240, accel: 260, maxSpeed: 380 },
    pulse:   { maxAlive: 3, weight: 9, amp: 0.2, period: 1.4 },
    // Ninja: avisa con humo `warn` s antes, desaparece `hide` s (no se puede tocar ni castiga), reaparece a `minJump` o más.
    ninja:   { maxAlive: 2, weight: 7, every: 2.1, warn: 0.5, hide: 0.2, minJump: 320, maxJumps: 2 },
    // Eco: su réplica sale `delay` s después, al `scale` del tamaño; la réplica no tiene eco (una sola generación) ni castiga.
    echo:    { maxAlive: 3, weight: 8, delay: 0.9, scale: 0.72, life: 1.7 },
    // Tragona: traga hasta `maxEat` bolitas menores que ella; crece un `grow` por bocado sin pasar de ×1,45.
    glutton: { maxAlive: 1, weight: 5, maxEat: 4, grow: 0.11, maxGrow: 1.45, seek: 240, accel: 140, maxSpeed: 150 },
  };

  const ALL_RULES = ['single', 'double', 'forbidden', 'sequence'];
  P.MODES = {
    evolution: {id:'evolution',name:'EVOLUTION',tag:'Funde, traza y derrota al Titán. 120 s.',dur:120,lives:0,ramp:85,dMax:.85,colors:6,spawnMul:1.45,ruleEvery:[13,16],rules:['single','double'],evolution:true},
    classic:   { id: 'classic', name: 'CLASSIC', tag: 'La experiencia original. 90 s.', dur: 90, lives: 0, ramp: 80, dMax: 1, ruleEvery: [9, 13], rules: ALL_RULES },
    rush:      { id: 'rush', name: 'RUSH', tag: 'Contrarreloj de 30 s. Cada acierto suma tiempo.', dur: 30, lives: 0, ramp: 24, dMax: 1.15, spawnMul: 1.4, ruleEvery: [6, 8], rules: ['single', 'double'], timeBonus: 0.2, timeMax: 60 },
    survival:  { id: 'survival', name: 'SURVIVAL', tag: '3 vidas, dificultad infinita.', dur: 0, lives: 3, ramp: 140, dMax: 1.7, ruleEvery: [8, 11], rules: ALL_RULES },
    chaos:     { id: 'chaos', name: 'CHAOS', tag: 'Las reglas cambian sin parar.', dur: 90, lives: 0, ramp: 60, dMax: 1.1, ruleEvery: [5, 8], rules: ['single', 'double', 'forbidden', 'sequence', 'word'], gate: { double: 0, forbidden: 0.1, sequence: 0.2, word: 0.1 } },
    zen:       { id: 'zen', name: 'ZEN', tag: 'Sin penalizaciones. Solo el sonido.', dur: 0, lives: 0, ramp: 200, dMax: 0.4, ruleEvery: [14, 20], rules: ['single'], zen: true },
    memory:    { id: 'memory', name: 'MEMORY', tag: 'Memoriza la secuencia y repítela.', dur: 0, lives: 3, ramp: 150, dMax: 0.7, ruleEvery: [20, 20], rules: ['memory'] },
    confusion: { id: 'confusion', name: 'CONFUSION', tag: 'La palabra dice una cosa; la tinta, otra.', dur: 75, lives: 0, ramp: 60, dMax: 1, ruleEvery: [7, 10], rules: ['word', 'single'], gate: { word: 0 } },
    gravity:   { id: 'gravity', name: 'GRAVITY', tag: 'Caen, botan y ruedan.', dur: 75, lives: 0, ramp: 70, dMax: 1, gravity: true, ruleEvery: [8, 12], rules: ['single', 'double'] },
    rhythm:    { id: 'rhythm', name: 'RHYTHM', tag: 'Toca cuando el aro se cierra, al compás.', dur: 80, lives: 0, ramp: 80, dMax: 0.8, rhythm: true, bpm: 112, ruleEvery: [14, 18], rules: ['single', 'double'] },
    multitouch:{ id: 'multitouch', name: 'MULTITOUCH', tag: 'Enlaces de 2 a 4 y anclas de pulsación larga.', dur: 75, lives: 0, ramp: 60, dMax: 1, link: true, hold: true, ruleEvery: [10, 14], rules: ['single', 'double'] },
    daily:     { id: 'daily', name: 'DAILY', tag: 'La misma partida para todos hoy. 60 s.', dur: 60, lives: 0, ramp: 55, dMax: 1, ruleEvery: [8, 11], rules: ALL_RULES, daily: true },
    story:     { id: 'story', name: 'HISTORIA', tag: '30 láminas con estrellas, monedas y poderes.', dur: 60, lives: 0, ramp: 45, dMax: 0.5, ruleEvery: [9, 13], rules: ['single', 'double'] },
    odyssey:   { id: 'odyssey', name: 'ODYSSEY', tag: 'Expedición de 6 rondas y un jefe. Elige mejoras.', dur: 35, lives: 0, ramp: 30, dMax: 0.5, ruleEvery: [9, 13], rules: ['single', 'double'] },
    training:  { id: 'training', name: 'TRAINING', tag: 'Taller: crea, guarda y comparte retos.', dur: 60, lives: 0, ramp: 1, dMax: 1, ruleEvery: [10, 14], rules: ['single', 'double'], training: true },
    voice:     { id: 'voice', name: 'VOICE', tag: 'Instrucciones por voz.', locked: 'Necesita micrófono y reconocimiento de voz. Esta vista no permite acceder al micrófono.' },
    battle:    { id: 'battle', name: 'BATTLE', tag: 'Duelos 1 vs. 1 con obstáculos.', locked: 'Necesita un servidor de partidas (emparejamiento + validación). Para jugar con alguien a tu lado, usa Duelo local (arriba).' },
  };
  P.MODE_ORDER = ['evolution', 'classic', 'rush', 'survival', 'chaos', 'zen', 'memory', 'confusion', 'gravity', 'rhythm', 'multitouch', 'daily', 'training', 'voice', 'battle', 'story', 'odyssey']; // añadir siempre al final: los códigos de reto guardan el índice
  const GATES = { single: 0, double: 0.28, forbidden: 0.5, sequence: 0.7, word: 0.35, memory: 0 };

  P.todaySeed = function (d) { d = d || new Date(); return P.hashStr('popli-' + d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate()); };

  P.createGame = function (o) {
    // Historia: la configuración del usuario es {level, boosts}; sin ella se juega el nivel 1.
    const su = o.mode === 'story' ? (P.validStoryUser(o.cfg) ? o.cfg : { level: 1 }) : null;
    const mode = P.MODES[o.mode], ruleset=o.mode==='evolution'?(o.ruleset??2):0, rev=o.mode==='evolution'?0:(o.rev??P.ARCADE_REV);
    // Odyssey: la configuración del usuario es {v, seed, round, perks}; la ronda se deriva de ella (odyssey.js).
    const ou = o.mode === 'odyssey' ? P.odyssey.cfg(o.cfg) : null;
    const cfg = Object.assign({ colors: 0, spawnMul: 1, sizeMul: 1, speedMul: 1, fixedD: null, types: null }, mode, ruleset===1?{dur:90}:null, su ? P.storyCfg(su) : ou || o.cfg || {});
    const G = {
      mode: o.mode, story: o.mode === 'story' ? cfg.storyLevel || 1 : 0, ruleset, rev, seed: o.seed >>> 0, cfg, rng: P.mulberry32(o.seed), tick: 0, t: 0, d: 0, nColors: 4,
      orbs: [], nid: 1, gid: 1, events: [], wantEvents: o.events !== false, rec: [], over: false, overWhy: '',
      score: 0, combo: 0, maxCombo: 0, mult: 1, goldT: 0, lives: cfg.lives, timeLeft: cfg.dur || 0,
      rule: null, prevRule: null, ruleId: 0, ruleNextAt: 0, memLen: 3, spawnT: 0.4, cool: { golden: 6, diamond: 9, link: 3, hold: 8 },
      chains: [], perfectStreak: 0, beat: 0, beatT: 0, holds: {}, lastPopT: -9, shield: 0, slowT: 0, coins: 0, echoes: [],
      st: { reactions: [], taps: 0, hits: 0, wrongs: 0, misses: 0, whiffs: 0, perfects: 0, chains: 0, bombs: 0, perfectStreakMax: 0,
        byColor: P.COLORS.map(() => ({ hit: 0, wrong: 0, miss: 0 })), byType: {}, heat: { h: new Array(GX * GY).fill(0), m: new Array(GX * GY).fill(0) },
        timeline: [], spawned: {}, rules: 0, diamonds: 0, golds: 0, links: 0, holdsDone: 0, peakMult: 1 },
    };
    for (const k in P.TYPES) G.st.byType[k] = { hit: 0, miss: 0, wrong: 0, rt: 0, n: 0 };
    if (su) G.cfgUser = { level: su.level, boosts: (su.boosts || []).slice(), ...(su.assist === true ? { assist: true } : {}) };
    if (cfg.powers) { G.cool.power = cfg.powerFirst ?? 5; G.shield = cfg.shield || 0; G.slowT = cfg.slowStart || 0; G.slowK = G.slowT > 0 ? 0.5 : 1; G.st.powers = 0; }
    if (cfg.evolution) evoFor(G).init(G);
    updateDifficulty(G);
    newRule(G, true);
    if (cfg.boss && P.BOSSES[cfg.boss]) P.boss.init(G, cfg.boss, bossApi);
    if (cfg.shifts) { G.shift = null; G.shiftK = 0; G.shiftNext = cfg.shiftFirst || 12; G.shiftWarned = false; G.shiftN = 0; }
    return G;
  };

  function ev(G, e) { if (G.wantEvents) G.events.push(e); }
  function updateDifficulty(G) {
    const c = G.cfg;
    G.d = c.fixedD != null ? c.fixedD : Math.min(c.dMax, G.t / c.ramp);
    G.nColors = c.colors ? c.colors : clamp(4 + Math.floor(G.d * 2.6), 4, 6);
  }
  const pick = (G, arr) => arr[Math.floor(G.rng() * arr.length)];
  function distinct(G, n, not) {
    const pool = []; for (let i = 0; i < G.nColors; i++) if (!not || not.indexOf(i) < 0) pool.push(i);
    const out = []; while (out.length < n && pool.length) out.push(pool.splice(Math.floor(G.rng() * pool.length), 1)[0]);
    return out;
  }

  // ---------- Reglas (Color Shift) ----------
  function newRule(G, first) {
    const c = G.cfg, N = G.nColors, d = G.d, gate = Object.assign({}, GATES, c.gate || {});
    let kinds = c.rules.filter((k) => d >= (gate[k] || 0) || (first && k === c.rules[0]));
    if (!kinds.length) kinds = [c.rules[0]];
    let kind = first ? (kinds.indexOf('word') >= 0 && c.rules[0] === 'word' ? 'word' : kinds[0] === 'memory' ? 'memory' : 'single') : pick(G, kinds);
    if (kind === 'forbidden' && N < 4) kind = 'double';
    const prev = G.rule;
    const r = { id: ++G.ruleId, kind, startT: G.t, targets: [], forbidden: [], seq: null, seqIdx: 0, word: null, wordMode: null, showUntil: 0, text: '', sub: '' };
    const avoid = prev && prev.targets.length === 1 && kind === 'single' ? prev.targets : null;
    if (kind === 'single') { r.targets = distinct(G, 1, avoid); r.text = 'TOCA SOLO ' + P.COLORS[r.targets[0]].name; }
    else if (kind === 'double') { r.targets = distinct(G, 2); r.text = 'TOCA ' + P.COLORS[r.targets[0]].name + ' O ' + P.COLORS[r.targets[1]].name; }
    else if (kind === 'forbidden') { r.targets = distinct(G, 2); r.forbidden = distinct(G, 1, r.targets); r.text = 'TOCA ' + P.COLORS[r.targets[0]].name + ' Y ' + P.COLORS[r.targets[1]].name; r.sub = 'NUNCA ' + P.COLORS[r.forbidden[0]].name; }
    else if (kind === 'sequence') { const L = d < 0.85 ? 3 : 4; r.seq = distinct(G, Math.min(L, N)); r.text = 'EN ORDEN'; r.sub = r.seq.map((i) => P.COLORS[i].name).join(' → '); }
    else if (kind === 'memory') { r.seq = []; for (let i = 0; i < G.memLen; i++) r.seq.push(Math.floor(G.rng() * N)); r.showUntil = G.t + 1.2 + G.memLen * 0.7; r.text = 'MEMORIZA'; r.sub = 'Repite la secuencia'; }
    else if (kind === 'word') {
      const w = Math.floor(G.rng() * N); let ink = Math.floor(G.rng() * N); if (ink === w) ink = (ink + 1 + Math.floor(G.rng() * (N - 1))) % N;
      r.word = { idx: w, ink }; r.wordMode = G.rng() < 0.5 ? 'ink' : 'meaning';
      r.text = r.wordMode === 'ink' ? 'TOCA EL COLOR DE LA TINTA' : 'TOCA EL COLOR QUE DICE LA PALABRA';
    }
    const span = c.ruleEvery; const base = lerp(span[1], span[0], Math.min(1, d));
    r.endsAt = kind === 'memory' ? 1e9 : G.t + base * (0.85 + 0.3 * G.rng());
    r.grace = first ? 0 : G.t + 1.1;
    G.prevRule = first ? null : prev; G.rule = r; G.st.rules++;
    for (const o of G.orbs) o.colorT = G.t; // la reacción se mide desde el cambio de regla
    ev(G, { t: 'rule', rule: r, first });
  }
  function colorOk(rule, ci) {
    if (!rule) return false;
    switch (rule.kind) {
      case 'single': case 'double': case 'forbidden': return rule.targets.indexOf(ci) >= 0;
      case 'sequence': case 'memory': return rule.seq[rule.seqIdx] === ci;
      case 'word': return ci === (rule.wordMode === 'ink' ? rule.word.ink : rule.word.idx);
    }
    return false;
  }
  P.validColors = function (rule) {
    if (!rule) return [];
    if (rule.kind === 'word') return [rule.wordMode === 'ink' ? rule.word.ink : rule.word.idx];
    if (rule.kind === 'sequence' || rule.kind === 'memory') return [rule.seq[rule.seqIdx]];
    return rule.targets;
  };
  function judge(G, o) {
    if (o.type === 'bomb') return 'bomb';
    if (o.type === 'rainbow' || o.type === 'coin') return 'ok';
    if (o.type === 'guard') return o.fake ? 'wrong' : 'ok';
    if (colorOk(G.rule, o.color)) return 'ok';
    if (G.t < G.rule.grace && G.prevRule && colorOk(G.prevRule, o.color)) return 'ok';
    return G.rule.kind === 'forbidden' && G.rule.forbidden.indexOf(o.color) >= 0 ? 'forbidden' : 'wrong';
  }
  P.judge = judge;

  // ---------- Orbes ----------
  function diffParams(G) {
    // Pasado d=1 (supervivencia) la presión sigue creciendo hasta un suelo: la partida acaba siendo letal.
    const d = G.d, c = G.cfg;
    return {
      interval: Math.max(0.1, lerp(0.46, 0.16, d)) / c.spawnMul, cap: Math.min(44, Math.round(lerp(13, 34, d) * Math.max(0.6, c.spawnMul * 0.9))),
      life: Math.max(0.85, lerp(3.4, 1.55, d)), r: Math.max(27, lerp(60, 34, d)) * c.sizeMul, speed: Math.min(300, lerp(28, 130, d) * c.speedMul),
    };
  }
  function place(G, r) {
    let x = 0, y = 0;
    for (let k = 0; k < 8; k++) {
      x = r + 24 + G.rng() * (W - 2 * r - 48); y = TOP + r + G.rng() * (H - TOP - 2 * r - 20);
      let ok = !G.boss || G.boss.down || Math.hypot(G.boss.x - x, G.boss.y - y) > G.boss.r + r + 40; // no nacer encima del jefe
      if (ok) for (const o of G.orbs) { const dx = o.x - x, dy = o.y - y; if (dx * dx + dy * dy < (r + o.r) * (r + o.r) * 0.7) { ok = false; break; } }
      if (ok) break;
    }
    return [x, y];
  }
  function mk(G, type, p) {
    const o = Object.assign({ id: G.nid++, type, x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, r: 50, age: 0, life: 3, color: 0, hp: 1, vis: 1, phase: G.rng(), colorT: G.t, spawnT: G.t, validT: 0, dead: false, color2: -1, mutAt: 0 }, p);
    o.px = o.x; o.py = o.y; G.orbs.push(o);
    G.st.spawned[type] = (G.st.spawned[type] || 0) + 1;
    return o;
  }
  function randVel(G, sp) { const a = G.rng() * 6.2832; return [Math.cos(a) * sp, Math.sin(a) * sp]; }
  function pickColor(G, forceValid) {
    const vc = P.validColors(G.rule);
    if (forceValid && vc.length) return pick(G, vc);
    if (G.rule.kind === 'sequence' || G.rule.kind === 'memory') {
      // Para que la secuencia sea jugable aparecen todos sus colores, no solo el siguiente.
      return G.rng() < 0.6 ? pick(G, G.rule.seq) : Math.floor(G.rng() * G.nColors);
    }
    return Math.floor(G.rng() * G.nColors);
  }
  function chooseType(G, dp) {
    const c = G.cfg, d = G.d, w = [];
    const add = (t, wt) => { if (wt > 0 && (!c.types || c.types.indexOf(t) >= 0)) w.push([t, wt]); };
    add('normal', 50); add('fast', d > 0.12 ? 12 : 0); add('ghost', d > 0.25 ? 8 : 0); add('mutant', d > 0.3 ? 7 : 0);
    add('splitter', d > 0.2 ? 6 : 0); add('prism', d > 0.4 ? 5 : 0); add('frozen', d > 0.45 ? 5 : 0);
    add('bomb', c.zen ? 0 : d > 0.1 ? 8 : 0);
    if (G.cool.golden <= 0 && d > 0.08) add('golden', 100);
    if (G.cool.diamond <= 0 && d > 0.2) add('diamond', 100);
    if (c.behaviors) for (const k of c.behaviors) { const B = P.BEHAVIORS[k]; if (!B) continue; let n = 0; for (const o of G.orbs) if (o.type === k && !o.dead) n++; if (n < B.maxAlive) w.push([k, B.weight]); }
    if (c.powers && G.cool.power <= 0) for (const k of c.powers) w.push([k, k === 'coin' ? 160 : 100]); // los poderes no pasan por el filtro de tipos del nivel
    if (!w.length) return 'normal';
    let sum = 0; for (const x of w) sum += x[1];
    let r = G.rng() * sum; for (const x of w) { r -= x[1]; if (r <= 0) return x[0]; } return 'normal';
  }
  function validCount(G) { let n = 0; for (const o of G.orbs) if (!o.dead && o.type !== 'bomb' && o.type !== 'mini' && judge(G, o) === 'ok') n++; return n; }

  function spawn(G) {
    const c = G.cfg;
    for (const k in G.cool) G.cool[k] -= DT;
    if (c.rhythm) return spawnRhythm(G);
    if (c.link && G.cool.link <= 0 && G.orbs.length < 26) { spawnLink(G); G.cool.link = lerp(6.5, 3.6, Math.min(1, G.d)); }
    if (c.hold && G.cool.hold <= 0 && G.orbs.length < 26) { spawnHold(G); G.cool.hold = lerp(11, 7, Math.min(1, G.d)); }
    G.spawnT -= DT;
    const dp = diffParams(G);
    if (G.spawnT > 0 || G.orbs.length >= dp.cap) return;
    G.spawnT = dp.interval * (0.7 + 0.6 * G.rng());
    const force = validCount(G) < 2 || G.rng() < 0.42;
    const type = chooseType(G, dp);
    let r = dp.r * (0.85 + 0.3 * G.rng()), life = dp.life * (0.85 + 0.3 * G.rng()), sp = dp.speed * (0.4 + 0.9 * G.rng());
    const p = { r, life, color: pickColor(G, force && type !== 'bomb') };
    let v = randVel(G, sp);
    if (type === 'fast') { v = randVel(G, dp.speed * 3.2); p.r = r * 0.85; p.life = life * 1.1; }
    if (type === 'diamond') { v = randVel(G, 300); p.r = 28 * c.sizeMul; p.life = 2.1; G.cool.diamond = 14 + G.rng() * 6; }
    if (type === 'golden') { p.r = r * 0.9; p.life = life * 1.15; G.cool.golden = 11 + G.rng() * 6; p.color = pickColor(G, true); }
    if (type === 'frozen') { p.life = life * 1.9; p.hp = 3; p.r = r * 1.1; v = randVel(G, sp * 0.3); }
    if (type === 'ghost') { p.life = life * 1.25; }
    if (type === 'bomb') { p.life = life * 1.2; p.color = Math.floor(G.rng() * G.nColors); }
    if (type === 'prism') { p.life = life * 1.5; p.color = Math.floor(G.rng() * G.nColors); }
    if (P.TYPES[type].power) {
      p.life = life * 1.35; v = randVel(G, sp * 0.5); G.cool.power = (c.powerEvery || 8) * (0.75 + 0.5 * G.rng()); G.st.powers++;
      if (type === 'bolt') p.color = pickColor(G, true);
    }
    if (type === 'evasive') { p.life = life * 1.3; p.dashAt = 0.9 + G.rng() * 0.6; }
    if (type === 'magnet') { p.life = life * 1.4; v = randVel(G, sp * 0.4); p.pol = G.rng() < 0.65 ? 1 : -1; }
    if (type === 'pulse') { p.life = life * 1.2; }
    if (type === 'ninja') { p.life = life * 1.9; p.tpAt = 0.9 + G.rng() * 0.5; p.jumps = 0; p.hideT = 0; v = randVel(G, sp * 0.6); }
    if (type === 'echo') { p.life = life * 1.1; }
    if (type === 'glutton') { p.life = life * 2.1; p.r = r * 1.05; p.r0 = p.r; p.eaten = []; v = randVel(G, sp * 0.5); }
    if (type === 'mutant') {
      p.life = life * 1.4; const vc = P.validColors(G.rule); const toValid = G.rng() < 0.65;
      const other = Math.floor(G.rng() * G.nColors); const v0 = vc.length ? pick(G, vc) : 0;
      let a = toValid ? other : v0, b = toValid ? v0 : other; if (a === b) b = (a + 1) % G.nColors;
      p.color = a; p.color2 = b; p.mutAt = p.life * 0.45;
    }
    if (c.gravity) { v = [(G.rng() - 0.5) * 220, 0]; p.life = life * 2.6; }
    const pos = c.gravity ? [p.r + 30 + G.rng() * (W - 2 * p.r - 60), TOP + p.r] : place(G, p.r);
    mk(G, type, Object.assign(p, { x: pos[0], y: pos[1], vx: v[0], vy: v[1] }));
    ev(G, { t: 'spawn', x: pos[0], y: pos[1], type });
  }
  function spawnRhythm(G) {
    const per = 60 / G.cfg.bpm; G.beatT -= DT;
    if (G.beatT > 0) return; G.beatT += per; G.beat++;
    ev(G, { t: 'beat', n: G.beat });
    if (G.beat % 2 === 0 || G.d > 0.5) {
      const dp = diffParams(G), r = 54 * G.cfg.sizeMul, pos = place(G, r);
      // rev 1: un jugador rápido vaciaba la pantalla y todos los orbes salían del color válido; ahora hay señuelos reales.
      let force;
      if (G.rev >= 1) { const roll = G.rng() < 0.6; force = roll || (validCount(G) === 0 && (G.rDecoy || 0) >= 1); G.rDecoy = force ? 0 : (G.rDecoy || 0) + 1; }
      else force = validCount(G) < 2 || G.rng() < 0.5;
      mk(G, 'normal', { x: pos[0], y: pos[1], r, life: per * 4, rhythm: true, color: pickColor(G, force), vx: 0, vy: 0 });
    }
  }
  function spawnLink(G) {
    const n = G.d < 0.4 ? 2 : G.d < 0.75 ? 3 : 4, vc = P.validColors(G.rule), col = vc.length ? pick(G, vc) : 0, gid = G.gid++;
    const rad = 110 + n * 14, r = 44, m = G.rev >= 1 ? rad + r + 8 : 170; // rev 1: el anillo entero cabe bajo el HUD y dentro de la pantalla
    const cx = 260 + G.rng() * (W - 520), cy = TOP + m + G.rng() * (H - TOP - 2 * m), ang = G.rng() * 6.28;
    for (let i = 0; i < n; i++) {
      const a = ang + (i / n) * 6.2832;
      mk(G, 'link', { x: cx + Math.cos(a) * rad, y: cy + Math.sin(a) * rad, r, life: 3.4, color: col, gid, gn: n, tapped: -1, vx: 0, vy: 0 });
    }
    ev(G, { t: 'spawn', x: cx, y: cy, type: 'link' });
  }
  function spawnHold(G) {
    const vc = P.validColors(G.rule), col = vc.length ? pick(G, vc) : 0, r = 62, pos = place(G, r);
    mk(G, 'hold', { x: pos[0], y: pos[1], r, life: 3.6, color: col, holdT: 0, holdPid: null, vx: 0, vy: 0 });
    ev(G, { t: 'spawn', x: pos[0], y: pos[1], type: 'hold' });
  }

  // ---------- Entrada ----------
  function cell(x, y) { return clamp(Math.floor(y / H * GY), 0, GY - 1) * GX + clamp(Math.floor(x / W * GX), 0, GX - 1); }
  function hitTest(G, x, y) {
    let best = null, bd = 1e9;
    for (const o of G.orbs) {
      if (o.dead || (o.type === 'ghost' && o.vis < 0.35) || o.hideT > 0) continue; // ninja escondida: ni se toca ni castiga
      const dx = o.x - x, dy = o.y - y, d = Math.sqrt(dx * dx + dy * dy), pad = o.type === 'diamond' ? 16 : 8, rr = o.r * (G.sizeK || 1);
      if (d <= rr + pad && d / rr < bd) { bd = d / rr; best = o; }
    }
    return best;
  }
  function addScore(G, v) { const prev=G.score; G.score = Math.max(0, G.score + (v > 0 && E.active(G) ? Math.round(v * 1.5) : v));return G.score-prev; }
  function failCommon(G, why, x, y, orb) {
    const z = G.cfg.zen;
    if (!z) {
      G.combo = 0; G.perfectStreak = 0;
      if (G.cfg.lives && !(G.rev >= 1 && G.over)) { G.lives--; ev(G, { t: 'life', lives: G.lives }); if (G.lives <= 0) endGame(G, 'lives'); }
      if (G.cfg.dur && G.cfg.timeBonus) G.timeLeft = Math.max(0, G.timeLeft - 1);
    }
    ev(G, { t: why, x, y, orb: orb ? orb.id : 0, color: orb ? orb.color : 0, otype: orb ? orb.type : '' });
  }
  // El escudo se gasta en lugar del castigo: ni resta, ni rompe el combo, ni quita vida.
  function useShield(G, x, y) { if (!G.shield || G.cfg.zen) return false; G.shield--; ev(G, { t: 'shieldUse', x, y, left: G.shield }); return true; }
  function handleInput(G, i) {
    const x = Math.round(i.x), y = Math.round(i.y);
    if (i.k === 'm') return;
    if (i.k === 'u' || i.k === 'c') {
      for (const o of G.orbs) if (o.type === 'hold' && o.holdPid === i.id) { o.holdPid = null; if (o.holdT > 0) ev(G, { t: 'holdCancel', x: o.x, y: o.y }); o.holdT = 0; }
      delete G.holds[i.id]; return;
    }
    // rev 1: mientras la secuencia de Memoria está a la vista no se puede tocar (antes bastaba con copiarla).
    if (G.rev >= 1 && G.rule.kind === 'memory' && G.t < G.rule.showUntil) return;
    G.st.taps++;
    const o = hitTest(G, x, y), ci = cell(x, y);
    if (!o) { if (G.boss && P.boss.tap(G, x, y, bossApi)) return; G.st.whiffs++; G.st.heat.m[ci]++; ev(G, { t: 'whiff', x, y }); return; }
    if (P.boss.outOfOrder(G, o)) { ev(G, { t: 'bossOrder', x: o.x, y: o.y, next: P.boss.nextOrder(G) }); return; } // Leviatán: fuera de orden no cuenta ni castiga
    const j = judge(G, o), bt = G.st.byType[o.type];
    if (j === 'bomb') { bombHit(G, o); return; }
    if (j !== 'ok') {
      if (useShield(G, o.x, o.y)) return;
      G.st.wrongs++; G.st.byColor[o.color].wrong++; bt.wrong++; G.st.heat.m[ci]++;
      if (!G.cfg.zen) addScore(G, -50);
      if (G.rule.kind === 'memory') G.rule.showUntil = G.t + 1.6;
      failCommon(G, 'wrong', o.x, o.y, o); return;
    }
    // Acierto
    if (o.type === 'hold') { o.holdPid = i.id; o.holdT = 0.0001; G.holds[i.id] = o.id; ev(G, { t: 'holdStart', x: o.x, y: o.y }); return; }
    if (o.type === 'link') { linkTap(G, o, x, y, ci); return; }
    if (o.type === 'frozen' && o.hp > 1) { o.hp--; o.shake = 0.15; addScore(G, 20); ev(G, { t: 'crack', x: o.x, y: o.y, hp: o.hp, color: o.color }); return; }
    const dist = Math.hypot(o.x - x, o.y - y) / o.r;
    popOrb(G, o, { tap: true, dist, ci });
  }
  function bombHit(G, o) {
    if (G.shield && !G.cfg.zen) { o.dead = true; useShield(G, o.x, o.y); ev(G, { t: 'expire', x: o.x, y: o.y, color: o.color, otype: 'bomb', r: o.r }); return; }
    o.dead = true; G.st.bombs++; G.st.byType.bomb.wrong++;
    if (!G.cfg.zen) { addScore(G, -300); if (G.cfg.dur) G.timeLeft = Math.max(0, G.timeLeft - 2); }
    for (const q of G.orbs) { if (q === o || q.dead) continue; const dx = q.x - o.x, dy = q.y - o.y, d = Math.hypot(dx, dy) || 1; if (d < 420) { const f = (1 - d / 420) * 520; q.vx += dx / d * f; q.vy += dy / d * f; } }
    failCommon(G, 'bomb', o.x, o.y, o);
  }
  function linkTap(G, o, x, y, ci) {
    o.tapped = G.t; ev(G, { t: 'linkTap', x: o.x, y: o.y, color: o.color });
    const grp = G.orbs.filter((q) => q.gid === o.gid && !q.dead), win = 0.45 + 0.08 * o.gn;
    const done = grp.filter((q) => q.tapped >= 0 && G.t - q.tapped <= win);
    if (done.length === grp.length) {
      G.st.links++; let sum = 0;
      for (const q of grp) { q.dead = true; ev(G, { t: 'pop', x: q.x, y: q.y, color: q.color, otype: 'link', pts: 0, combo: G.combo, perfect: false, vx: q.vx, vy: q.vy, r: q.r }); }
      G.combo += grp.length; G.maxCombo = Math.max(G.maxCombo, G.combo); updMult(G);
      sum = Math.round(P.TYPES.link.pts * grp.length * grp.length * G.mult * (G.goldT > 0 ? 2 : 1));
      addScore(G, sum); G.st.hits += grp.length; G.st.byType.link.hit += grp.length; G.st.byColor[o.color].hit += grp.length; G.st.heat.h[ci]++;
      ev(G, { t: 'linkDone', x: o.x, y: o.y, n: grp.length, pts: sum, color: o.color }); comboEvents(G);
    }
  }
  function updMult(G) { G.mult = Math.min(8, 1 + Math.floor(G.combo / 5) * 0.5); if (G.mult > G.st.peakMult) G.st.peakMult = G.mult; }
  function comboEvents(G) {
    if (G.combo > 0 && G.combo % 10 === 0) {
      ev(G, { t: 'combo', combo: G.combo, mult: G.mult });
    }
    if (G.cfg.lives && G.combo > 0 && G.combo % 25 === 0 && G.lives < 5) { G.lives++; ev(G, { t: 'life', lives: G.lives, gain: true }); }
  }
  function popOrb(G, o, how) {
    if (o.dead) return 0;
    o.dead = true;
    const T = P.TYPES[o.type], bt = G.st.byType[o.type];
    let base = T.pts, perfect = false, rtms = 0, mul = 1;
    if (how.tap) {
      const rt = Math.max(0, G.t - Math.max(o.spawnT, o.colorT)); rtms = Math.round(rt * 1000);
      const fast = Math.max(0, 1 - rt / Math.max(0.5, o.life) * 1.4); mul *= 1 + 0.5 * fast;
      if (how.dist < 0.38) { perfect = true; mul *= 1.25; G.st.perfects++; G.perfectStreak++; G.st.perfectStreakMax = Math.max(G.st.perfectStreakMax, G.perfectStreak); } else G.perfectStreak = 0;
      if (o.rhythm) { const off = Math.abs(o.age - o.life); mul *= off < 0.09 ? 2 : off < 0.2 ? 1.5 : 1; ev(G, { t: 'rhythm', off, x: o.x, y: o.y }); }
      G.st.reactions.push(rtms); bt.rt += rtms; bt.n++;
      G.st.heat.h[how.ci]++;
    } else mul *= 0.5;
    G.combo++; G.maxCombo = Math.max(G.maxCombo, G.combo); updMult(G);
    const gold = G.goldT > 0 ? 2 : 1;
    let pts = Math.round(base * mul * G.mult * gold * (G.cfg.perks ? P.odyssey.gild(G) : 1));
    pts=addScore(G, pts); G.st.hits++; bt.hit++; G.st.byColor[o.color].hit++;
    // rev 1: solo los toques directos dan tiempo y el bono se agota hacia los 150 s, para que Rush termine.
    if (G.cfg.timeBonus && G.cfg.dur && (G.rev < 1 || how.tap)) G.timeLeft = Math.min(G.cfg.timeMax, G.timeLeft + G.cfg.timeBonus * (G.rev >= 1 ? Math.max(0, 1 - G.t / 150) : 1));
    ev(G, { t: 'pop', x: o.x, y: o.y, color: o.color, otype: o.type, pts, combo: G.combo, perfect, chain: !how.tap, vx: o.vx, vy: o.vy, r: o.r, rt: rtms });
    if (o.type === 'golden') { G.goldT = 6; G.st.golds++; ev(G, { t: 'golden' }); }
    if (T.power) power(G, o);
    if (o.type === 'diamond') G.st.diamonds++;
    if (o.type === 'echo' && !o.gen) { const B = P.BEHAVIORS.echo; G.echoes.push({ at: G.t + B.delay, x: o.x, y: o.y, r: o.r * B.scale, color: o.color }); }
    if (o.type === 'glutton' && o.eaten && o.eaten.length) {
      // Suelta lo que se tragó como mini-bolitas sin castigo, hacia fuera.
      o.eaten.forEach((c, k) => { const a = (k / o.eaten.length) * 6.2832 + G.rng() * 0.6, sp = 220 + G.rng() * 60; mk(G, 'mini', { x: o.x, y: o.y, r: 24, life: 1.8, color: c, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, noPenalty: true }); });
      ev(G, { t: 'release', x: o.x, y: o.y, n: o.eaten.length, color: o.color });
    }
    if (o.type === 'splitter') {
      for (let k = 0; k < 3; k++) { const a = G.rng() * 6.28, sp = 200 + G.rng() * 80; mk(G, 'mini', { x: o.x, y: o.y, r: 24, life: 1.7, color: o.color, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, noPenalty: true }); }
      ev(G, { t: 'split', x: o.x, y: o.y, color: o.color });
    }
    // rev 2: el bono crecía sin límite (cuadrático con la racha); ahora se queda en 1000 por cada 5 perfectos.
    if (how.tap && G.perfectStreak > 0 && G.perfectStreak % 5 === 0) { addScore(G, 250 * (G.rev >= 2 ? Math.min(4, G.perfectStreak / 5) : G.perfectStreak / 5)); ev(G, { t: 'perfectStreak', n: G.perfectStreak, x: o.x, y: o.y }); }
    // Rayos eléctricos hacia vecinas del mismo color; explosión en cadena cada 10 de combo.
    if (how.tap) {
      let n = 0; for (const q of G.orbs) { if (q.dead || q === o || q.color !== o.color || q.type === 'bomb' || n >= 2) continue; const d = Math.hypot(q.x - o.x, q.y - o.y); if (d < 300 && judge(G, q) === 'ok') { ev(G, { t: 'arc', x1: o.x, y1: o.y, x2: q.x, y2: q.y, color: o.color }); addScore(G, 15); n++; } }
      if (G.combo % 10 === 0) G.chains.push({ x: o.x, y: o.y, t0: G.t, radius: Math.min(560, 340 + G.combo * 4), color: o.color });
    }
    // Secuencias
    const rule = G.rule;
    // rev 1: un orbe aceptado solo por la gracia de la regla anterior no avanza la secuencia.
    if (how.tap && (rule.kind === 'sequence' || rule.kind === 'memory') && (G.rev < 1 || colorOk(rule, o.color))) {
      rule.seqIdx++; ev(G, { t: 'seq', idx: rule.seqIdx });
      if (rule.seqIdx >= rule.seq.length) {
        addScore(G, 300 * rule.seq.length); ev(G, { t: 'seqDone', n: rule.seq.length });
        if (rule.kind === 'memory') G.memLen = Math.min(8, G.memLen + 1);
        newRule(G, false);
      }
    }
    if (how.tap) { comboEvents(G); evoFor(G).charge(G, perfect ? 9 : 6); }
    // Mejoras de Odyssey: solo tras un acierto directo; lo que revientan no vuelve a disparar mejoras.
    if (how.tap && G.cfg.perks) P.odyssey.onHit(G, o, perfect, perkApi);
    return pts;
  }

  const perkApi = { popAuto: (G, q) => popOrb(G, q, { tap: false }), judge: (G, q) => judge(G, q), ev: (G, e) => ev(G, e) };
  function power(G, o) {
    if (o.type === 'bolt') {
      ev(G, { t: 'bolt', x: o.x, y: o.y, color: o.color });
      for (const q of G.orbs) if (!q.dead && q !== o && q.color === o.color && !q.hybrid && !q.catalyst && q.type !== 'bomb' && q.type !== 'link' && q.type !== 'hold' && judge(G, q) === 'ok') { ev(G, { t: 'arc', x1: o.x, y1: o.y, x2: q.x, y2: q.y, color: o.color }); popOrb(G, q, { tap: false }); }
    } else if (o.type === 'clock') { G.slowT = Math.max(G.slowT, 5); /* renueva, no acumula */ if (G.cfg.dur) G.timeLeft += 4; ev(G, { t: 'clock', x: o.x, y: o.y }); }
    else if (o.type === 'rainbow') { G.combo += 4; G.maxCombo = Math.max(G.maxCombo, G.combo); updMult(G); ev(G, { t: 'rainbow', x: o.x, y: o.y }); }
    else if (o.type === 'shield') { G.shield = Math.min(2, G.shield + 1); ev(G, { t: 'shield', x: o.x, y: o.y, n: G.shield }); }
    else if (o.type === 'coin') { G.coins++; ev(G, { t: 'coin', x: o.x, y: o.y, n: G.coins }); }
  }
  function updateChains(G) {
    for (let i = G.chains.length - 1; i >= 0; i--) {
      const c = G.chains[i], front = (G.t - c.t0) * 1000;
      if (!c.first) { c.first = true; G.st.chains++; ev(G, { t: 'chain', x: c.x, y: c.y, radius: c.radius, color: c.color }); }
      for (const o of G.orbs) {
        if (o.dead || o.hybrid || o.catalyst || o.type === 'bomb' || o.type === 'link' || o.type === 'hold') continue;
        const d = Math.hypot(o.x - c.x, o.y - c.y);
        if (d <= front && d <= c.radius && judge(G, o) === 'ok') popOrb(G, o, { tap: false });
      }
      if (front > c.radius + 100) G.chains.splice(i, 1);
    }
  }

  const evoApi = {tap:handleInput,pop:popOrb,score:addScore,judge,end:endGame,spawn:mk};
  const bossApi = { mk, ev, score: addScore, end: endGame };
  // Reality Shift: aviso, entrada suave, 6 s y salida suave. G.shiftK (0..1) mezcla el efecto; nunca dos a la vez.
  function updateShift(G) {
    const L = P.SHIFT_LIMIT, c = G.cfg;
    if (!G.shift) {
      if (!G.shiftWarned && G.t >= G.shiftNext - L.warn) { G.shiftWarned = true; G.shiftPick = c.shifts[(G.shiftN + Math.floor(G.rng() * c.shifts.length)) % c.shifts.length]; ev(G, { t: 'shiftWarn', kind: G.shiftPick, name: P.SHIFTS[G.shiftPick].name }); }
      if (G.t >= G.shiftNext) { G.shift = { kind: G.shiftPick, end: G.t + L.dur }; G.shiftN++; ev(G, { t: 'shift', kind: G.shift.kind, name: P.SHIFTS[G.shift.kind].name, sub: P.SHIFTS[G.shift.kind].sub }); }
    } else if (G.t >= G.shift.end && G.shiftK <= 0) { ev(G, { t: 'shiftEnd', kind: G.shift.kind }); G.shift = null; G.shiftWarned = false; G.shiftNext = G.t + (c.shiftEvery || 14) * (0.85 + 0.3 * G.rng()); }
    const want = G.shift && G.t < G.shift.end ? 1 : 0; G.shiftK = clamp(G.shiftK + (want ? 1 : -1) * DT / L.ramp, 0, 1);
    const S = G.shift ? P.SHIFTS[G.shift.kind] : null, k = G.shiftK;
    G.shiftSpeed = S && S.speed ? lerp(1, S.speed, k) : 1; G.sizeK = S && S.size ? lerp(1, S.size, k) : 1; G.wind = S && S.wind ? S.wind * k : 0;
  }
  // ---------- Paso de simulación ----------
  P.step = function (G, inputs) {
    if (G.over) return;
    G.tick++; G.t = G.tick * DT;
    if (inputs) for (const input of inputs) {
      const i = P.normalizeInput(input);
      if (!i) continue;
      G.rec.push({ k: G.tick, t: i.k, x: i.x, y: i.y, id: i.id });
      if (G.evo) evoFor(G).input(G,i,evoApi); else handleInput(G, i);
      if (G.over && (G.evo || G.rev >= 1)) return;
    }
    if (G.evo) evoFor(G).update(G,evoApi);
    updateDifficulty(G);
    if (G.t >= G.rule.endsAt) newRule(G, false);
    if (G.cfg.shifts) updateShift(G);
    spawn(G);
    // Réplicas de Eco que tocan salir ahora (una generación: la réplica no vuelve).
    if (G.echoes.length) for (let i = G.echoes.length - 1; i >= 0; i--) { const e = G.echoes[i]; if (G.t < e.at) continue; G.echoes.splice(i, 1);
      mk(G, 'echo', { x: e.x, y: e.y, r: e.r, life: P.BEHAVIORS.echo.life, color: e.color, gen: 1, noPenalty: true }); ev(G, { t: 'echo', x: e.x, y: e.y, color: e.color, r: e.r }); }
    updateOrbs(G);
    if (G.boss) P.boss.update(G, bossApi);
    updateChains(G);
    if (G.goldT > 0) G.goldT -= DT;
    if (G.slowT > 0) G.slowT = Math.max(0, G.slowT - DT);
    // Cámara lenta progresiva: entra en 0,3 s, se mantiene a media velocidad y sale suave en los últimos 0,6 s.
    if (G.slowK != null) { const want = G.slowT > 0.6 ? 0.5 : G.slowT > 0 ? 0.5 + 0.5 * (1 - G.slowT / 0.6) : 1; G.slowK += clamp(want - G.slowK, -DT / 0.3 * 0.5, DT / 0.6 * 0.5); }
    if (G.cfg.dur) { G.timeLeft -= DT; if (G.timeLeft <= 0) { G.timeLeft = 0; endGame(G, 'time'); } }
    if (G.tick % 60 === 0) G.st.timeline.push(G.score);
    if (G.tick > 60 * 60 * 20) endGame(G, 'cap');
  };
  function updateOrbs(G) {
    const gravity = G.cfg.gravity, ph = 0.0;
    for (const o of G.orbs) {
      if (o.dead) continue;
      o.px = o.x; o.py = o.y; let localDT=G.ruleset===2?DT*E.fieldStep(G,o):DT; if (G.slowK < 1) localDT *= G.slowK; if (G.shiftSpeed && G.shiftSpeed !== 1 && o.type !== 'guard') localDT *= G.shiftSpeed; o.age += localDT;
      if (G.wind && o.type !== 'guard' && o.type !== 'link' && o.type !== 'hold') o.vx = clamp(o.vx + G.wind * DT, -P.SHIFT_LIMIT.maxWind, P.SHIFT_LIMIT.maxWind);
      if (o.shake) o.shake = Math.max(0, o.shake - DT);
      if (o.type !== 'link' && o.type !== 'hold') {
        if (gravity) { o.vy += 900 * DT; }
        if (G.ruleset===1 && G.evo.shift === 'lateral') o.vx = clamp(o.vx - 460 * DT,-330,330);
        o.x += o.vx * localDT; o.y += o.vy * localDT;
        const lo = o.r + 6, hi = W - o.r - 6, top = TOP + o.r - 40, bot = H - o.r - 6;
        if (o.x < lo) { o.x = lo; o.vx = Math.abs(o.vx); } else if (o.x > hi) { o.x = hi; o.vx = -Math.abs(o.vx); }
        if (o.y < top && !gravity) { o.y = top; o.vy = Math.abs(o.vy); }
        if (o.y > bot) { o.y = bot; o.vy = gravity ? -Math.abs(o.vy) * 0.8 : -Math.abs(o.vy); if (gravity) { o.vx *= 0.96; if (Math.abs(o.vy) < 40) o.vy = 0; } }
        if (!gravity) { const drag = o.type === 'fast' || o.type === 'diamond' ? 1 : 0.9985; o.vx *= drag; o.vy *= drag; }
        if (o.type === 'diamond' && G.tick % 40 === 0) { const a = Math.atan2(o.vy, o.vx) + (G.rng() - 0.5) * 1.6, s = 300; o.vx = Math.cos(a) * s; o.vy = Math.sin(a) * s; }
      }
      if (o.type === 'evasive') evade(G, o);
      if (o.type === 'ninja') ninja(G, o);
      if (G.evo) evoFor(G).avoidCore(G,o);
      if (o.type === 'ghost') o.vis = 0.5 + 0.5 * Math.sin(6.2832 * (o.age / 1.1 + o.phase));
      if (o.type === 'mutant' && o.color2 >= 0 && o.age >= o.mutAt) { o.color = o.color2; o.color2 = -1; o.colorT = G.t; ev(G, { t: 'mutate', x: o.x, y: o.y, color: o.color }); }
      if (o.type === 'prism') { const k = Math.floor((o.age + o.phase * 0.45) / 0.48); if (k !== o.pk) { o.pk = k; o.color = (o.color + 1) % G.nColors; o.colorT = G.t; } }
      if (o.type === 'hold' && o.holdPid !== null && o.holdT > 0) {
        o.holdT += DT;
        if (o.holdT >= 0.7) {
          delete G.holds[o.holdPid]; o.holdPid = null; o.dead = true; G.st.holdsDone++;
          G.combo++; G.maxCombo = Math.max(G.maxCombo, G.combo); updMult(G);
          const pts = Math.round(P.TYPES.hold.pts * G.mult * (G.goldT > 0 ? 2 : 1)); addScore(G, pts); G.st.hits++; G.st.byType.hold.hit++; G.st.byColor[o.color].hit++;
          ev(G, { t: 'pop', x: o.x, y: o.y, color: o.color, otype: 'hold', pts, combo: G.combo, perfect: false, vx: 0, vy: 0, r: o.r }); comboEvents(G);
        }
      }
      if (o.type !== 'bomb' && judge(G, o) === 'ok' && !(G.rev >= 1 && G.rule.kind === 'memory' && G.t < G.rule.showUntil)) o.validT += DT; else o.validT = 0;
      if (o.type === 'link' && o.tapped >= 0 && G.t - o.tapped > 0.45 + 0.08 * o.gn) o.tapped = -1;
      if (o.age >= o.life) expire(G, o);
    }
    for (const m of G.orbs) if (m.type === 'magnet' && !m.dead) magnetPull(G, m);
    for (const g of G.orbs) if (g.type === 'glutton' && !g.dead) glutton(G, g);
    // Colisiones suaves entre orbes (empuje elástico, determinista)
    for (let i = 0; i < G.orbs.length; i++) { const a = G.orbs[i]; if (a.dead || a.type === 'link' || a.type === 'hold') continue;
      for (let j = i + 1; j < G.orbs.length; j++) { const b = G.orbs[j]; if (b.dead || b.type === 'link' || b.type === 'hold') continue;
        const dx = b.x - a.x, dy = b.y - a.y, min = (a.r + b.r) * 0.9; const d2 = dx * dx + dy * dy;
        if (d2 < min * min && d2 > 0.01) { const d = Math.sqrt(d2), n = (min - d) * 0.25, nx = dx / d, ny = dy / d; a.x -= nx * n; a.y -= ny * n; b.x += nx * n; b.y += ny * n; if (gravity) { const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny; if (rv < 0) { const jx = rv * nx * 0.6, jy = rv * ny * 0.6; a.vx += jx; a.vy += jy; b.vx -= jx; b.vy -= jy; } } } } }
    // rev 2: los empujones podían dejar orbes fuera de la pantalla (hasta ~12 px); se vuelven a encajar.
    if (G.rev >= 2) for (const o of G.orbs) { if (o.dead || o.type === 'link' || o.type === 'hold') continue;
      o.x = clamp(o.x, o.r + 6, W - o.r - 6); o.y = Math.min(o.y, H - o.r - 6); if (!gravity) o.y = Math.max(o.y, TOP + o.r - 40); }
    let w = 0; for (let i = 0; i < G.orbs.length; i++) if (!G.orbs[i].dead) G.orbs[w++] = G.orbs[i]; G.orbs.length = w;
  }
  // Esquiva: avisa durante B.warn s (aro en materials.js), salta en una dirección y frena. Nunca huye sin parar.
  function evade(G, o) {
    const B = P.BEHAVIORS.evasive;
    if (o.dashEnd && o.age >= o.dashEnd) { o.vx *= 0.25; o.vy *= 0.25; o.dashEnd = 0; }
    if (o.age >= o.dashAt && o.life - o.age > 0.5) {
      const a = G.rng() * 6.2832; o.vx = Math.cos(a) * B.dash; o.vy = Math.sin(a) * B.dash; o.dashEnd = o.age + B.dashT;
      o.dashAt = o.age + B.every * (0.85 + 0.3 * G.rng()); ev(G, { t: 'dodge', x: o.x, y: o.y });
    }
  }
  // Ninja: el humo asoma B.warn s antes (materials.js), desaparece B.hide s y reaparece lejos. Nunca más de B.maxJumps veces
  // ni en su último segundo de vida, para que siempre haya una ventana para tocarla.
  function ninja(G, o) {
    const B = P.BEHAVIORS.ninja;
    if (o.hideT > 0) {
      o.hideT -= DT; if (o.hideT > 0) return;
      let best = null; for (let k = 0; k < 6; k++) { const p = place(G, o.r), d = Math.hypot(p[0] - o.x, p[1] - o.y); if (!best || d > best[2]) best = [p[0], p[1], d]; if (d >= B.minJump) break; }
      o.x = o.px = best[0]; o.y = o.py = best[1]; o.vx *= 0.5; o.vy *= 0.5; o.hideT = 0; o.jumps++;
      o.tpAt = o.age + B.every * (0.85 + 0.3 * G.rng()); ev(G, { t: 'ninjaIn', x: o.x, y: o.y, r: o.r }); return;
    }
    if (o.jumps < B.maxJumps && o.age >= o.tpAt && o.life - o.age > 1.0) { ev(G, { t: 'ninjaOut', x: o.x, y: o.y, r: o.r }); o.hideT = B.hide; }
  }
  // Tragona: se acerca despacio a la bolita pequeña más cercana y se la traga al rozarla. No castiga al jugador.
  function glutton(G, g) {
    const B = P.BEHAVIORS.glutton; let target = null, td = B.seek;
    for (const q of G.orbs) {
      if (q === g || q.dead || q.r >= g.r * 0.82 || !(q.type === 'normal' || q.type === 'mini' || q.type === 'fast')) continue;
      const d = Math.hypot(q.x - g.x, q.y - g.y);
      if (d < (g.r + q.r) * 0.78 && g.eaten.length < B.maxEat) { q.dead = true; g.eaten.push(q.color); g.r = Math.min(g.r0 * B.maxGrow, g.r * (1 + B.grow)); ev(G, { t: 'gulp', x: q.x, y: q.y, gx: g.x, gy: g.y, color: q.color, n: g.eaten.length }); continue; }
      if (d < td) { td = d; target = q; }
    }
    if (target && g.eaten.length < B.maxEat) { const dx = target.x - g.x, dy = target.y - g.y, d = Math.hypot(dx, dy) || 1; g.vx += dx / d * B.accel * DT; g.vy += dy / d * B.accel * DT; }
    const sp = Math.hypot(g.vx, g.vy); if (sp > B.maxSpeed) { g.vx *= B.maxSpeed / sp; g.vy *= B.maxSpeed / sp; }
  }
  // Imán: fuerza que baja con la distancia, sin actuar a menos de un roce (no hay singularidad) y con velocidad tope.
  function magnetPull(G, m) {
    const B = P.BEHAVIORS.magnet;
    for (const q of G.orbs) {
      if (q === m || q.dead || q.type === 'link' || q.type === 'hold') continue;
      const dx = m.x - q.x, dy = m.y - q.y, d = Math.hypot(dx, dy);
      if (d >= B.radius || d < (m.r + q.r) * 1.05) continue;
      const a = B.accel * (1 - d / B.radius) * m.pol * DT; q.vx += dx / d * a; q.vy += dy / d * a;
      const sp = Math.hypot(q.vx, q.vy); if (sp > B.maxSpeed) { q.vx *= B.maxSpeed / sp; q.vy *= B.maxSpeed / sp; }
    }
  }
  function expire(G, o) {
    o.dead = true;
    if (o.type === 'link') {
      // rev 1: un enlace cuyo color dejó de ser válido no castiga al caducar (antes castigaba tocarlo y no tocarlo).
      if (!o.gdone) { const pen = G.rev < 1 || judge(G, o) === 'ok'; for (const q of G.orbs) if (q.gid === o.gid) { q.gdone = true; q.dead = true; } if (pen) { G.st.misses++; G.st.byColor[o.color].miss++; G.st.byType.link.miss++; if (!G.cfg.zen) { G.combo = 0; G.perfectStreak = 0; } } ev(G, { t: 'miss', x: o.x, y: o.y, color: o.color, otype: 'link' }); }
      return;
    }
    if (o.type === 'hold' && o.holdPid !== null) delete G.holds[o.holdPid];
    ev(G, { t: 'expire', x: o.x, y: o.y, color: o.color, otype: o.type, r: o.r });
    if (o.type === 'bomb' || o.type === 'mini' || o.noPenalty || o.type === 'diamond' || o.type === 'golden' || P.TYPES[o.type].power) return;
    if (o.validT >= 0.5 && judge(G, o) === 'ok') {
      G.st.misses++; G.st.byColor[o.color].miss++; G.st.byType[o.type].miss++; G.st.heat.m[cell(o.x, o.y)]++;
      if (G.rule.kind === 'memory') G.rule.showUntil = G.t + 1.6;
      if (useShield(G, o.x, o.y)) return;
      if (!G.cfg.zen) { G.combo = 0; G.perfectStreak = 0; if (G.cfg.lives) { G.lives--; ev(G, { t: 'life', lives: G.lives }); if (G.lives <= 0) endGame(G, 'lives'); } }
      ev(G, { t: 'miss', x: o.x, y: o.y, color: o.color, otype: o.type });
    }
  }
  function endGame(G, why) { if (G.over) return; G.over = true; G.overWhy = why; G.st.timeline.push(G.score); ev(G, { t: 'over', why }); }
  P.endGame = endGame;

  // ---------- Resumen, rangos y validación ----------
  P.summary = function (G) {
    const s = G.st, rts = s.reactions, avg = rts.length ? rts.reduce((a, b) => a + b, 0) / rts.length : 0;
    const sorted = rts.slice().sort((a, b) => a - b), med = sorted.length ? sorted[sorted.length >> 1] : 0;
    const tapsOnOrb = s.hits + s.wrongs + (s.chains ? 0 : 0);
    const acc = s.taps ? (s.hits - 0) / s.taps : 0; // aciertos (directos y encadenados) sobre toques
    const direct = rts.length, gestureHits=G.evo?G.evo.fusions+G.evo.traces+(G.ruleset===2?G.evo.bossTapHits:G.evo.bossHits)+(G.evo.directReactions||0):0, accuracy = s.taps ? clamp((direct+gestureHits) / s.taps,0,1) : 0;
    const dur = G.t || 1;
    const speedScore = clamp((650 - avg) / 650, 0, 1);
    const g = G.ruleset===2?accuracy*65+(direct?speedScore:0)*20+(G.evo.traces?G.evo.precisionTotal/G.evo.traces:0)*15:accuracy*100*.55+speedScore*100*.45;
    const grade = (G.ruleset===2?!(direct+gestureHits):!direct) ? 'D' : g >= 85 ? 'S' : g >= 72 ? 'A' : g >= 58 ? 'B' : g >= 40 ? 'C' : 'D';
    return { evolution: G.evo ? {fusions:G.evo.fusions,traces:G.evo.traces,discoveries:G.evo.discoveries.slice(),titan:G.evo.boss.defeated,highlights:G.evo.perfectMoments.slice(),...(G.ruleset===2?{level2:G.evo.level2,circuits:{...G.evo.circuits},reactions:G.evo.reactions,synergies:G.evo.synergies,precision:G.evo.traces?G.evo.precisionTotal/G.evo.traces:0}:{} )} : null, score: G.score, mode: G.mode, seed: G.seed, dur, avgRt: Math.round(avg), medRt: Math.round(med), bestRt: sorted.length ? sorted[0] : 0, accuracy, tps: s.taps / dur, maxCombo: G.maxCombo, peakMult: s.peakMult, hits: s.hits, taps: s.taps, wrongs: s.wrongs, misses: s.misses, perfects: s.perfects, chains: s.chains, bombs: s.bombs, grade, xp: Math.round(G.score / 40 + accuracy * 60 + G.maxCombo * 2), why: G.overWhy };
  };
  P.runReplay = function (rep) {
    rep = P.normalizeReplay(rep);
    const G = P.createGame({ mode: rep.mode, seed: rep.seed, cfg: rep.cfg, ruleset:rep.ruleset, rev:rep.rev, events: false });
    const inp = rep.inputs; let idx = 0;
    while (!G.over && G.tick < rep.ticks) {
      const cur = []; while (idx < inp.length && inp[idx].k === G.tick + 1) { cur.push({ k: inp[idx].t, x: inp[idx].x, y: inp[idx].y, id: inp[idx].id }); idx++; }
      P.step(G, cur);
    }
    if (rep.why === 'quit' && !G.over && G.tick === rep.ticks) endGame(G, 'quit');
    return G;
  };
  // Bot de pruebas / modo atracción. Usa su propio RNG: no toca el de la partida.
  P.makeBot = function (skill, seed) {
    const r = P.mulberry32(seed || 7), delay = skill.delay || 0.35, err = skill.err || 0.2; let cd = 0;
    return function (G) {
      cd -= DT; if (cd > 0) return null;
      let best = null;
      for (const o of G.orbs) {
        if (o.dead || o.type === 'bomb' || o.type === 'link' || o.type === 'hold' || (o.type === 'ghost' && o.vis < 0.5) || o.hideT > 0) continue;
        if (judge(G, o) !== 'ok' || G.t - Math.max(o.spawnT, o.colorT) < delay * (0.7 + 0.6 * r())) continue;
        if (P.boss.outOfOrder(G, o)) continue;
        const urg = (q) => (q.type === 'guard' ? 1.2 : q.life - q.age), urgency = urg(o); if (!best || urgency < urg(best)) best = o;
      }
      const b = G.boss; if (b && !b.down && b.vulnT > delay * 0.6 && (!best || r() < 0.6)) { cd = skill.gap || 0.16; const a = r() * 6.28, d = r() * b.r * err; return [{ k: 'd', x: b.x + Math.cos(a) * d, y: b.y + Math.sin(a) * d, id: 1 }, { k: 'u', x: b.x, y: b.y, id: 1 }]; }
      if (!best) return null; cd = skill.gap || 0.16;
      const a = r() * 6.28, d = r() * best.r * err * 2;
      return [{ k: 'd', x: best.x + Math.cos(a) * d, y: best.y + Math.sin(a) * d, id: 1 }, { k: 'u', x: best.x, y: best.y, id: 1 }];
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
