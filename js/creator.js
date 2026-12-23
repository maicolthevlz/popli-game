/* POPLI taller: retos personalizados sobre el modo Entrenamiento. Sin DOM.
   - Una configuración se valida contra límites fijos y contra combinaciones injustas antes de jugarse o guardarse.
   - Se comparte con un código corto (modo, semilla, versión de reglas y opciones). El código no lleva texto libre
     ni nada ejecutable: solo números con rango comprobado y una suma de control.
   - Entrenamiento no da monedas ni entra en récords, así que un reto personalizado no sirve para farmear. */
(function (root) {
  'use strict';
  const P = (root.P = root.P || {});
  const PREFIX = 'PPLC1';
  const TYPES = ['normal', 'fast', 'ghost', 'mutant', 'golden', 'splitter', 'bomb', 'prism', 'frozen', 'diamond'];
  const POWERS = ['bolt', 'clock', 'rainbow', 'shield', 'coin'];
  const BEHAV = ['evasive', 'magnet', 'pulse', 'ninja', 'echo', 'glutton'];
  // Límites (los mismos que acepta una repetición de Entrenamiento en core.js).
  const BOUNDS = { fixedD: [0, 1, 0.05], colors: [3, 6, 1], sizeMul: [0.6, 1.6, 0.1], speedMul: [0.5, 2, 0.1], spawnMul: [0.5, 2, 0.1], dur: [30, 300, 30], lives: [0, 5, 1] };
  const MAX_BEHAV = 3, MAX_SAVED = 30;
  const DEFAULT = { fixedD: 0.35, colors: 5, sizeMul: 1, speedMul: 1, spawnMul: 1, dur: 60, lives: 0, types: TYPES.slice(), powers: [], behaviors: [], gravity: false };

  const snap = (v, [lo, hi, st]) => Math.round(Math.min(hi, Math.max(lo, v)) / st) * st;
  const round = (v) => Math.round(v * 100) / 100;
  const subset = (v, all) => Array.isArray(v) && v.every((t) => all.includes(t));
  const mask = (list, all) => all.reduce((m, t, i) => (list.includes(t) ? m | (1 << i) : m), 0);
  const unmask = (m, all) => all.filter((_, i) => m & (1 << i));
  const check = (body) => (P.hashStr(body) % 1679616).toString(36).toUpperCase().padStart(4, '0');

  const C = (P.creator = { TYPES, POWERS, BEHAV, BOUNDS, MAX_BEHAV, MAX_SAVED, DEFAULT: () => JSON.parse(JSON.stringify(DEFAULT)) });

  // Errores (impiden jugar) y avisos (se puede jugar, pero conviene saberlo).
  C.validate = function (c) {
    const errors = [], warnings = [];
    if (!c || typeof c !== 'object' || Array.isArray(c)) return { ok: false, errors: ['Configuración vacía'], warnings };
    for (const [k, b] of Object.entries(BOUNDS)) if (c[k] != null && (!Number.isFinite(c[k]) || c[k] < b[0] - 1e-9 || c[k] > b[1] + 1e-9)) errors.push('Valor fuera de rango: ' + k);
    if (!subset(c.types, TYPES) || !c.types.length) errors.push('Elige al menos un tipo de bolita');
    if (c.powers != null && !subset(c.powers, POWERS)) errors.push('Poder desconocido');
    if (c.behaviors != null && (!subset(c.behaviors, BEHAV) || c.behaviors.length > MAX_BEHAV)) errors.push('Como mucho ' + MAX_BEHAV + ' bolitas desafiantes a la vez');
    if (c.gravity != null && typeof c.gravity !== 'boolean') errors.push('Gravedad no válida');
    const b = c.behaviors || [];
    // Bolitas casi imposibles de alcanzar: pequeñas, muy rápidas y que además saltan o se esconden.
    if (c.sizeMul <= 0.7 && c.speedMul >= 1.7 && (b.includes('ninja') || b.includes('evasive'))) errors.push('Bolitas diminutas, muy rápidas y que saltan: sería casi imposible acertar. Sube el tamaño o baja la velocidad.');
    if (c.types && c.types.length === 1 && c.types[0] === 'bomb') errors.push('Solo bombas: no habría nada que reventar');
    if (c.types && c.types.every((t) => t === 'bomb' || t === 'ghost') && c.types.includes('ghost') && c.fixedD >= 0.9) warnings.push('Muchas fantasmas con dificultad alta: será muy difícil verlas');
    if (c.gravity && b.includes('magnet')) warnings.push('Gravedad e imán juntos amontonan las bolitas abajo');
    if (c.lives && c.dur >= 180) warnings.push('Con vidas y una partida larga, terminará antes por vidas que por tiempo');
    return { ok: !errors.length, errors, warnings };
  };
  // Forma canónica: valores ajustados a sus pasos, listas sin repetidos y en orden fijo.
  C.normalize = function (c) {
    const o = {};
    for (const [k, b] of Object.entries(BOUNDS)) o[k] = round(snap(c[k] != null ? c[k] : DEFAULT[k], b));
    o.types = TYPES.filter((t) => (c.types || []).includes(t)); if (!o.types.length) o.types = ['normal'];
    o.powers = POWERS.filter((t) => (c.powers || []).includes(t));
    o.behaviors = BEHAV.filter((t) => (c.behaviors || []).includes(t)).slice(0, MAX_BEHAV);
    o.gravity = !!c.gravity;
    return o;
  };
  // Lo que recibe createGame (y guarda la repetición): solo las claves con efecto.
  C.gameCfg = function (c) {
    const n = C.normalize(c), g = { fixedD: n.fixedD, colors: n.colors, sizeMul: n.sizeMul, speedMul: n.speedMul, spawnMul: n.spawnMul, dur: n.dur, types: n.types };
    if (n.powers.length) g.powers = n.powers;
    if (n.behaviors.length) g.behaviors = n.behaviors;
    if (n.gravity) g.gravity = true;
    if (n.lives) g.lives = n.lives;
    return g;
  };
  C.fromGameCfg = (g) => C.normalize({ ...DEFAULT, ...g, gravity: !!(g && g.gravity), lives: (g && g.lives) || 0 });

  // ---------- Códigos ----------
  C.encode = function (c, seed) {
    const v = C.validate(c); if (!v.ok) throw new Error(v.errors[0]);
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error('Semilla no válida');
    const n = C.normalize(c), step = (k) => Math.round((n[k] - BOUNDS[k][0]) / BOUNDS[k][2]);
    const fields = [P.ARCADE_REV, seed, step('fixedD'), step('colors'), step('sizeMul'), step('speedMul'), step('spawnMul'), step('dur'), step('lives'), mask(n.types, TYPES), mask(n.powers, POWERS), mask(n.behaviors, BEHAV), n.gravity ? 1 : 0];
    const body = [PREFIX].concat(fields.map((x) => x.toString(36))).join('-').toUpperCase();
    return body + '-' + check(body);
  };
  C.decode = function (code) {
    const bad = (m) => { throw new Error('Código de reto no válido: ' + m); };
    if (typeof code !== 'string') bad('vacío');
    const clean = code.trim().toUpperCase().replace(/\s+/g, '');
    if (clean.length > 96) bad('demasiado largo');
    const parts = clean.split('-');
    if (parts[0] !== PREFIX) bad('no es un reto del taller');
    if (parts.length !== 15) bad('formato');
    if (!parts.slice(1).every((p) => /^[0-9A-Z]{1,8}$/.test(p))) bad('caracteres');
    if (check(parts.slice(0, 14).join('-')) !== parts[14]) bad('revisa que esté copiado entero');
    const f = parts.slice(1, 14).map((p) => parseInt(p, 36));
    const [rev, seed] = f;
    if (!Number.isInteger(rev) || rev < 0 || rev > P.ARCADE_REV) bad('es de una versión más nueva del juego');
    if (!Number.isInteger(seed) || seed > 0xffffffff) bad('semilla');
    const keys = ['fixedD', 'colors', 'sizeMul', 'speedMul', 'spawnMul', 'dur', 'lives'], c = {};
    keys.forEach((k, i) => { const b = BOUNDS[k], s = f[2 + i], max = Math.round((b[1] - b[0]) / b[2]); if (!Number.isInteger(s) || s < 0 || s > max) bad(k); c[k] = round(b[0] + s * b[2]); });
    const [tm, pm, bm, gr] = f.slice(9);
    if (tm >= 1 << TYPES.length || pm >= 1 << POWERS.length || bm >= 1 << BEHAV.length || (gr !== 0 && gr !== 1)) bad('opciones');
    c.types = unmask(tm, TYPES); c.powers = unmask(pm, POWERS); c.behaviors = unmask(bm, BEHAV); c.gravity = gr === 1;
    const v = C.validate(c); if (!v.ok) bad(v.errors[0]);
    return { cfg: C.normalize(c), seed, rev };
  };

  // ---------- Lista guardada (sobre un almacén con get/set) ----------
  C.list = (store) => { const a = store.get('creations', []); return Array.isArray(a) ? a.filter((x) => x && typeof x.id === 'string' && typeof x.name === 'string' && x.cfg && typeof x.cfg === 'object' && C.validate({ ...DEFAULT, ...x.cfg }).ok && Number.isInteger(x.seed)) : []; };
  const cleanName = (s) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 32) || 'Mi reto';
  C.save = function (store, item) {
    const v = C.validate(item.cfg); if (!v.ok) throw new Error(v.errors[0]);
    const list = C.list(store), id = item.id || 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
    const entry = { id, name: cleanName(item.name), cfg: C.normalize(item.cfg), seed: Number.isInteger(item.seed) ? item.seed >>> 0 : (Math.random() * 4294967296) >>> 0, t: Date.now() };
    const i = list.findIndex((x) => x.id === id);
    if (i >= 0) list[i] = entry; else { if (list.length >= MAX_SAVED) throw new Error('Tienes ' + MAX_SAVED + ' retos guardados: borra alguno'); list.unshift(entry); }
    store.set('creations', list); return entry;
  };
  C.duplicate = function (store, id) { const src = C.list(store).find((x) => x.id === id); if (!src) return null; return C.save(store, { name: (src.name + ' (copia)').slice(0, 32), cfg: src.cfg, seed: src.seed }); };
  C.remove = function (store, id) { const list = C.list(store), n = list.filter((x) => x.id !== id); store.set('creations', n); return n.length < list.length; };
  C.summary = function (c) {
    const n = C.normalize(c), parts = [n.dur + ' s', n.colors + ' colores', 'dificultad ' + Math.round(n.fixedD * 100) + ' %'];
    if (n.lives) parts.push(n.lives + (n.lives === 1 ? ' vida' : ' vidas'));
    if (n.gravity) parts.push('gravedad');
    if (n.behaviors.length) parts.push(n.behaviors.map((t) => (P.TYPES[t] ? P.TYPES[t].name : t)).join(', '));
    if (n.powers.length) parts.push(n.powers.length + (n.powers.length === 1 ? ' poder' : ' poderes'));
    return parts.join(' · ');
  };
})(typeof window !== 'undefined' ? window : globalThis);
