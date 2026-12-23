/* POPLI core: RNG determinista, utilidades, colores, persistencia, ajustes. Sin DOM. */
(function (root) {
  'use strict';
  const P = (root.P = root.P || {});
  P.W = 1600; P.H = 900; P.DT = 1 / 60;

  P.mulberry32 = function (seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  P.hashStr = function (s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  P.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  P.lerp = (a, b, t) => a + (b - a) * t;
  P.hex2rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  P.rgba = (rgb, a) => 'rgba(' + (rgb[0] | 0) + ',' + (rgb[1] | 0) + ',' + (rgb[2] | 0) + ',' + a + ')';
  P.mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  // Popli se imprime: papel crema y tintas planas de risografía. PAPER y INK son el soporte y la tinta de contorno.
  P.PAPER = '#f3ead6'; P.PAPER_RGB = [243, 234, 214]; P.INK = '#221d33'; P.INK_RGB = [34, 29, 51];
  // Letra de cartel: condensada y pesada, de las que ya trae el sistema (Android, Windows, macOS).
  P.DISPLAY_FONT = '"Popli Display", "Bahnschrift Condensed", "Roboto Condensed", "sans-serif-condensed", "Arial Narrow", "Helvetica Neue", sans-serif';
  // 6 colores. El modo daltónico usa la paleta Okabe-Ito y dibuja un glifo distinto por color.
  P.COLORS = [
    { id: 'red', name: 'ROJO', hex: '#f0414f', cb: '#d55e00', glyph: 'tri' },
    { id: 'blue', name: 'AZUL', hex: '#1f6fd1', cb: '#0072b2', glyph: 'sq' },
    { id: 'green', name: 'VERDE', hex: '#12a66b', cb: '#009e73', glyph: 'dia' },
    { id: 'yellow', name: 'AMARILLO', hex: '#ffd21a', cb: '#f0e442', glyph: 'star' },
    { id: 'violet', name: 'VIOLETA', hex: '#8a5cc8', cb: '#cc79a7', glyph: 'hex' },
    { id: 'orange', name: 'NARANJA', hex: '#ff7a2e', cb: '#e69f00', glyph: 'cross' },
  ];

  // Memory is authoritative after a failed storage write, including tombstones.
  const mem = new Map(), removed = new Set(), listeners = new Set();
  let storageError = null;
  function degraded(reason) {
    storageError = String(reason && reason.message || reason || 'Almacenamiento no disponible');
    for (const fn of listeners) fn(storageError);
  }
  P.store = {
    get(k, d) {
      if (removed.has(k)) return d;
      if (mem.has(k)) return JSON.parse(mem.get(k));
      let raw = null;
      try {
        if (!root.localStorage) throw new Error('Almacenamiento no disponible');
        raw = root.localStorage.getItem('popli.' + k);
      } catch (e) { degraded(e); return d; }
      if (raw == null) return d;
      // Un valor dañado no significa que el almacenamiento falle: se usa el valor por defecto.
      try { return JSON.parse(raw); } catch (e) { return d; }
    },
    // Lecturas con forma garantizada: una lista o un objeto guardados con otra forma no rompen pantallas.
    arr(k) { const v = this.get(k, null); return Array.isArray(v) ? v : []; },
    obj(k) { const v = this.get(k, null); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; },
    // Claves propias guardadas (sin el prefijo popli.), en disco y en memoria.
    keys() {
      const out = new Set();
      for (const k of mem.keys()) out.add(k);
      try { const ls = root.localStorage; if (ls) for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k && k.startsWith('popli.')) out.add(k.slice(6)); } } catch (e) { /* sin acceso: solo memoria */ }
      for (const k of removed) out.delete(k);
      return [...out];
    },
    set(k, v) {
      const raw = JSON.stringify(v);
      if (raw === undefined) throw new TypeError('Valor no serializable');
      mem.set(k, raw); removed.delete(k);
      try {
        if (!root.localStorage) throw new Error('Almacenamiento no disponible');
        root.localStorage.setItem('popli.' + k, raw); return true;
      } catch (e) { degraded(e); return false; }
    },
    del(k) {
      mem.delete(k); removed.add(k);
      try {
        if (!root.localStorage) throw new Error('Almacenamiento no disponible');
        root.localStorage.removeItem('popli.' + k); return true;
      } catch (e) { degraded(e); return false; }
    },
    get error() { return storageError; },
    subscribe(fn) { listeners.add(fn); if (storageError) fn(storageError); return () => listeners.delete(fn); }
  };

  const DEFAULTS = { sound: 1, music: 1, volume: 0.8, musicVolume:0.65, musicMood: -1, haptic: 1, hapticLevel: 1, specialPops: 1, particles: 2, motion: 1, flashes: 1, colorblind: 0, material: 'tinta', fps: 0, unlockAll: 0, name: 'JUGADOR' };
  const saved=P.store.get('settings',{})||{};
  P.settings={...DEFAULTS};
  for(const k of ['sound','music','haptic','motion','flashes','colorblind','fps','unlockAll','specialPops'])if([0,1,true,false].includes(saved[k]))P.settings[k]=+saved[k];
  for(const k of ['volume','musicVolume'])if(Number.isFinite(saved[k]))P.settings[k]=P.clamp(saved[k],0,1);
  if([0,1,2].includes(saved.particles))P.settings.particles=saved.particles;
  if([0,1,2].includes(saved.hapticLevel))P.settings.hapticLevel=saved.hapticLevel;
  if([-1,0,1,2,3,4].includes(saved.musicMood))P.settings.musicMood=saved.musicMood;
  if(['tinta','glass','jelly','bubble','neon','rubber','water','ceramic','magma','metal','galaxy','energy','diamond'].includes(saved.material))P.settings.material=saved.material;
  if(typeof saved.name==='string')P.settings.name=saved.name.slice(0,14)||DEFAULTS.name;
  P.saveSettings = () => P.store.set('settings', P.settings);
  P.resetSettings = () => { Object.assign(P.settings, DEFAULTS); P.saveSettings(); };

  P.colorHex = (ci) => (P.settings.colorblind ? P.COLORS[ci].cb : P.COLORS[ci].hex);

  // Replay v2 uses explicit tick/action fields; v1 (objects or tuples) remains readable.
  P.REPLAY_VERSION = 3;
  // Revisión de reglas de los modos arcade (todo salvo Evolution). 0 = reglas originales, que siguen
  // reproduciendo exactamente las grabaciones antiguas (sin campo rev); 1 = correcciones de diciembre de 2026;
  // 2 = bono de racha perfecta con tope y orbes siempre dentro de la arena tras los empujones.
  P.ARCADE_REV = 2;
  P.MAX_TICKS = 72001;
  P.MAX_INPUTS = 60000;
  P.normalizeInput = function (i) {
    if (!i || !['d', 'u', 'm', 'c'].includes(i.k) || !Number.isFinite(i.x) || !Number.isFinite(i.y) ||
        !Number.isSafeInteger(i.id) || i.id < 0 || i.id > 2147483647) return null;
    // Outside DOWN cannot score; release/cancel is always retained.
    if (i.k === 'd' && (i.x < 0 || i.x > P.W || i.y < 0 || i.y > P.H)) return null;
    return { k: i.k, x: P.clamp(Math.round(i.x), 0, P.W), y: P.clamp(Math.round(i.y), 0, P.H), id: i.id };
  };
  P.makeReplay = G => ({ version: P.REPLAY_VERSION, ruleset:G.ruleset||0, rev:G.rev||0, mode: G.mode, seed: G.seed,
    cfg: G.cfgUser || null, srev: G.mode === 'story' ? P.STORY_REV : undefined, ticks: G.tick, inputs: G.rec.map(i => ({...i})), why: G.overWhy || null, claimedScore: G.score });
  P.normalizeReplay = function (rep, options = {}) {
    const bad = msg => { throw new Error('Replay inválido: ' + msg); };
    if (!rep || ![undefined, 1, 2, 3].includes(rep.version) || !Object.hasOwn(P.MODES, rep.mode) || P.MODES[rep.mode].locked) bad('versión o modo');
    const ruleset=rep.mode==='evolution'?(rep.version===3?rep.ruleset:1):0;
    if(rep.mode==='evolution'&&![1,2].includes(ruleset)||rep.mode!=='evolution'&&rep.ruleset!=null&&rep.ruleset!==0)bad('reglas');
    const rev=rep.mode==='evolution'||rep.rev==null?0:rep.rev;
    if(!Number.isInteger(rev)||rev<0||rev>P.ARCADE_REV||(rep.mode==='evolution'&&rep.rev!=null&&rep.rev!==0))bad('reglas');
    if (!Number.isInteger(rep.seed) || rep.seed < 0 || rep.seed > 0xffffffff) bad('semilla');
    if (!Number.isInteger(rep.ticks) || rep.ticks < 0 || rep.ticks > P.MAX_TICKS) bad('duración');
    if (!Array.isArray(rep.inputs) || rep.inputs.length > (rep.version===3?P.MAX_INPUTS:20000)) bad('cantidad de entradas');
    if (rep.claimedScore != null && (!Number.isSafeInteger(rep.claimedScore) || rep.claimedScore < 0)) bad('puntuación');
    if (rep.why != null && !['quit','time','lives','cap','victory'].includes(rep.why)) bad('motivo');
    if (options.ranked && (rep.cfg != null || rep.mode === 'story' || rep.mode === 'odyssey' || rep.mode === 'training' || rep.mode === 'zen' || rep.mode === 'evolution' || rep.why === 'quit')) bad('modo/configuración no clasificable');
    let cfg = null;
    if (rep.mode === 'story') { if (rep.cfg == null) rep = { ...rep, cfg: { level: 1 } }; if (!P.validStoryUser(rep.cfg)) bad('nivel de historia');
      if ((rep.srev || 1) !== (P.STORY_REV || 1)) bad('versión de las láminas: es de una versión anterior y daría otro resultado'); cfg = { level: rep.cfg.level, boosts: (rep.cfg.boosts || []).slice(), ...(rep.cfg.assist === true ? { assist: true } : {}) }; }
    else if (rep.mode === 'odyssey') { if (rep.cfg == null) rep = { ...rep, cfg: P.odyssey.DEFAULT() }; if (!P.odyssey || !P.odyssey.validUser(rep.cfg)) bad('ronda de Odyssey (o de una versión anterior de sus reglas)'); cfg = { v: rep.cfg.v, seed: rep.cfg.seed, round: rep.cfg.round, perks: { ...rep.cfg.perks } }; }
    else if (rep.cfg != null) {
      if (rep.mode !== 'training' || typeof rep.cfg !== 'object' || Array.isArray(rep.cfg)) bad('configuración no permitida');
      const bounds = { fixedD:[0,1], colors:[3,6], sizeMul:[.6,1.6], speedMul:[.5,2], spawnMul:[.5,2], dur:[30,300] };
      cfg = {};
      for (const [key,value] of Object.entries(rep.cfg)) {
        if (key === 'types') {
          if (!Array.isArray(value) || !value.length || value.length > 10 || value.some(t => !['normal','fast','ghost','mutant','golden','splitter','bomb','prism','frozen','diamond'].includes(t))) bad('tipos');
          cfg.types = [...new Set(value)]; continue;
        }
        // Opciones del taller (creator.js): poderes, bolitas desafiantes (3 como mucho), gravedad y vidas.
        if (key === 'powers' || key === 'behaviors') {
          const all = key === 'powers' ? ['bolt','clock','rainbow','shield','coin'] : ['evasive','magnet','pulse','ninja','echo','glutton'];
          if (!Array.isArray(value) || !value.length || value.length > (key === 'powers' ? 5 : 3) || value.some(t => !all.includes(t))) bad(key);
          cfg[key] = [...new Set(value)]; continue;
        }
        if (key === 'gravity') { if (value !== true) bad('gravedad'); cfg.gravity = true; continue; }
        if (key === 'lives') { if (!Number.isInteger(value) || value < 1 || value > 5) bad('vidas'); cfg.lives = value; continue; }
        if (!Object.hasOwn(bounds,key) || !Number.isFinite(value) || value < bounds[key][0] || value > bounds[key][1] || (['colors','dur'].includes(key) && !Number.isInteger(value))) bad('configuración ' + key);
        cfg[key] = value;
      }
    }
    let last = 0, count = 0;
    const inputs = rep.inputs.map(row => {
      const i = Array.isArray(row) && row.length === 5 ? { k:row[0], t:row[1], x:row[2], y:row[3], id:row[4] } : row;
      if (!i || !Number.isInteger(i.k) || i.k < 1 || i.k > rep.ticks || i.k < last) bad('orden de ticks');
      count = i.k === last ? count + 1 : 1; last = i.k;
      if (count > 64) bad('entradas por tick');
      // Move and cancel only exist in Evolution. Older captures may release beyond the arena.
      if (!['d','u'].includes(i.t) && rep.mode !== 'evolution') bad('acción');
      const n = P.normalizeInput({k:i.t,x:i.x,y:i.y,id:i.id});
      if (!n) bad('coordenadas o acción');
      return { k:i.k,t:n.k,x:n.x,y:n.y,id:n.id };
    });
    return {version:3,ruleset,rev,mode:rep.mode,seed:rep.seed,cfg,srev:rep.mode==='story'?(rep.srev||1):undefined,ticks:rep.ticks,inputs,why:rep.why || null,claimedScore:rep.claimedScore};
  };

  // Perfil: XP, nivel, logros, historial.
  P.xpNeed = (lvl) => 300 + lvl * 150;
  P.levelFromXp = function (xp) { let l = 1, r = xp; while (r >= P.xpNeed(l)) { r -= P.xpNeed(l); l++; } return { level: l, into: r, need: P.xpNeed(l) }; };
})(typeof window !== 'undefined' ? window : globalThis);
