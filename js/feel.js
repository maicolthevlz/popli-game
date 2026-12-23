/* POPLI feel: configuración central de las sensaciones (variantes especiales al reventar y vibración).
   Todo es cosmético: usa su propio azar (Math.random o el que se le pase), nunca el de la partida, así que
   no cambia puntos, reglas ni repeticiones. Sin DOM: se prueba en node. */
(function (root) {
  'use strict';
  const P = (root.P = root.P || {});

  // Variantes especiales. Cada una retoca el estallido habitual del material (fx.burst) sin sustituirlo:
  // n, sp, life y sz multiplican; el resto añade un detalle. hap multiplica la vibración, snd añade una capa
  // de sonido muy suave encima de la variación normal del material.
  const MODS = {
    ripple:   { name: 'Onda',       ring: 2, life: 1.1, hap: 1, snd: 'air' },              // ondas concéntricas extra
    spiral:   { name: 'Remolino',   swirl: 1, n: 1.25, life: 1.25, hap: 1, snd: 'shimmer' }, // los fragmentos giran al salir
    fountain: { name: 'Fuente',     up: 1, n: 1.2, sp: 1.1, hap: 1, snd: 'air' },             // salen hacia arriba y caen
    spray:    { name: 'Rociado',    dir: 1, n: 1.3, sp: 1.25, hap: 1.2, snd: 'air' },         // salen en la dirección del movimiento
    fracture: { name: 'Fractura',   crack: 1, n: 1.35, sz: 0.8, hap: 1.3, snd: 'shimmer' },   // grietas radiales y más esquirlas pequeñas
    chime:    { name: 'Carillón',   twinkle: 1, life: 1.2, hap: 0.8, snd: 'chime' },          // destellos y una nota que se queda
    wobble:   { name: 'Temblor',    shell: 1.8, bounce: 1, n: 0.9, hap: 1.4, snd: 'sub' },    // la piel tiembla más tiempo antes de soltarse
    squish:   { name: 'Aplastada',  shell: 1.5, sz: 1.25, n: 0.8, sp: 0.85, hap: 1.5, snd: 'sub' },
    float:    { name: 'Flotante',   slow: 1, life: 1.5, sp: 0.7, hap: 0.7, snd: 'air' },      // fragmentos que se quedan flotando
    cluster:  { name: 'Racimo',     n: 1.7, sz: 0.65, hap: 1, snd: 'shimmer' },
    flicker:  { name: 'Parpadeo',   sparks: 6, ring: 1, hap: 1.2, snd: 'shimmer' },
    burst:    { name: 'Estallido',  ring: 1, sp: 1.3, life: 0.9, hap: 1.4, snd: 'sub' },
    heavy:    { name: 'Pesada',     n: 0.75, sz: 1.35, sp: 0.85, shake: 2.2, hap: 1.6, snd: 'sub' },
    ember:    { name: 'Brasas',     n: 1.3, life: 1.3, up: 1, hap: 1, snd: 'air' },
    dust:     { name: 'Polvo',      dust: 10, n: 0.9, hap: 1, snd: 'air' },
    twinkle:  { name: 'Destello',   twinkle: 1, n: 1.15, hap: 0.8, snd: 'chime' },
    splash:   { name: 'Salpicón',   stain: 1.35, n: 1.3, sp: 1.1, hap: 1.2, snd: 'sub' },
    bounce:   { name: 'Rebote',     bounce: 1, n: 1.1, sp: 1.15, hap: 1.3, snd: 'sub' },
  };
  // Qué variantes especiales tiene cada material: elegidas para que se lea como el mismo material, solo que distinto.
  const BY_MAT = {
    tinta: ['splash', 'spiral', 'ripple'], glass: ['fracture', 'chime', 'spray'], jelly: ['wobble', 'squish', 'ripple'],
    bubble: ['float', 'cluster', 'ripple'], neon: ['flicker', 'spiral', 'burst'], rubber: ['bounce', 'squish', 'spray'],
    water: ['ripple', 'fountain', 'spray'], ceramic: ['fracture', 'dust', 'spray'], magma: ['ember', 'ripple', 'fountain'],
    metal: ['heavy', 'ripple', 'spray'], galaxy: ['spiral', 'twinkle', 'float'], energy: ['burst', 'flicker', 'spiral'],
    diamond: ['twinkle', 'fracture', 'chime'],
  };

  // Vibración: patrones cortos en ms (vibrar, pausa, vibrar...). La web solo controla duración, no fuerza:
  // la "intensidad" de Ajustes alarga o acorta los pulsos, no promete más potencia que la del motor.
  const HAPTIC = {
    soft: [8], glass: [6], hard: [12], metal: [18], heavy: [22], pop: [10],
    special: [8, 28, 6], chain: [5], wrong: [24], bomb: [40, 30, 40], miss: [6],
    power: [10, 40, 14], shield: [14, 30, 14], shieldUse: [26], coin: [6, 30, 6], crack: [14],
    combo: [8, 40, 8, 40, 12], overdrive: [12, 30, 12, 30, 20], victory: [20, 60, 20, 60, 40], record: [30, 50, 30, 50, 60],
    fuse: [10, 24, 10], knock: [5], crush: [6, 20, 16],
  };
  // Familia háptica de cada material: blando, vidrio, duro, metal o pesado.
  const MAT_HAPTIC = { tinta: 'pop', glass: 'glass', diamond: 'glass', jelly: 'soft', bubble: 'soft', water: 'soft', rubber: 'soft',
    neon: 'pop', energy: 'pop', galaxy: 'soft', ceramic: 'hard', metal: 'metal', magma: 'heavy' };

  P.FEEL = {
    specialChance: 0.3,   // valor inicial de diseño: ~30 % de los pops normales con variante especial
    maxSpecialStreak: 2,  // nunca más de 2 especiales seguidas: la sorpresa no se vuelve ruido
    hapticGapMs: 45,      // separación mínima entre vibraciones (las cadenas largas no zumban sin parar)
    chainHapticGapMs: 110,
    mods: MODS, byMat: BY_MAT, haptic: HAPTIC, matHaptic: MAT_HAPTIC,
  };

  // Selector con memoria: evita rachas de especiales y repetir la misma variante especial de un material.
  P.makeFeelPicker = function (rnd) {
    rnd = rnd || Math.random; let streak = 0; const last = {};
    return function (mat, opts) {
      opts = opts || {};
      // Las cadenas automáticas y los fondos de menú no llevan variante: se quedan en el comportamiento habitual.
      if (opts.chain || opts.small || (P.settings && P.settings.specialPops === 0)) return null;
      const list = BY_MAT[mat] || BY_MAT.tinta;
      if (streak >= P.FEEL.maxSpecialStreak || rnd() >= P.FEEL.specialChance) { streak = 0; return null; }
      let k = Math.floor(rnd() * list.length); if (list.length > 1 && list[k] === last[mat]) k = (k + 1) % list.length;
      streak++; last[mat] = list[k]; return list[k];
    };
  };
  const pick = P.makeFeelPicker();

  let lastHap = 0;
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  // Escala un patrón según la intensidad elegida (0 = suave, 1 = normal, 2 = fuerte) y lo recorta a algo breve.
  P.scaleHaptic = function (pattern, level, mul) {
    const k = [0.6, 1, 1.45][level == null ? 1 : level] * (mul || 1);
    return pattern.map((ms, i) => (i % 2 ? ms : Math.max(3, Math.min(90, Math.round(ms * k)))));
  };
  P.feel = {
    pick,
    // kind: una clave de HAPTIC o 'pop' con opts.mat. Devuelve el patrón enviado (o null si no vibró), útil en pruebas.
    haptic(kind, opts) {
      opts = opts || {}; const s = P.settings || {};
      if (!s.haptic) return null;
      const key = kind === 'pop' ? (opts.chain ? 'chain' : opts.variant ? 'special' : MAT_HAPTIC[opts.mat] || 'pop') : kind;
      const base = HAPTIC[key]; if (!base) return null;
      const t = now(), gap = opts.chain ? P.FEEL.chainHapticGapMs : P.FEEL.hapticGapMs;
      if (t - lastHap < gap && !opts.force) return null; lastHap = t;
      const mod = opts.variant && MODS[opts.variant], pattern = P.scaleHaptic(base, s.hapticLevel, mod ? mod.hap : 1);
      if (typeof navigator !== 'undefined' && navigator.vibrate && !(typeof document !== 'undefined' && document.hidden)) try { navigator.vibrate(pattern.length === 1 ? pattern[0] : pattern); } catch (e) { /* sin motor de vibración */ }
      return pattern;
    },
    _resetHaptic() { lastHap = 0; },
  };
})(typeof window !== 'undefined' ? window : globalThis);
