/* POPLI retos: un código corto con modo, semilla, versión de reglas y puntuación a superar. Sin servidor y sin DOM.
   La comparación es local: el código no prueba que la puntuación sea real (para eso está la repetición). */
(function (root) {
  'use strict';
  const P = (root.P = root.P || {});
  const PREFIX = 'PPL1';
  // Modos que se pueden retar: Entrenamiento tiene configuración propia y Zen no termina.
  const allowed = (m) => Object.hasOwn(P.MODES, m) && !P.MODES[m].locked && m !== 'training' && m !== 'zen' && m !== 'story'; // la historia juega niveles con su configuración
  const rulesOf = (mode, rules) => (mode === 'evolution' ? [1, 2].includes(rules) : Number.isInteger(rules) && rules >= 0 && rules <= P.ARCADE_REV);
  const check = (body) => (P.hashStr(body) % 1679616).toString(36).toUpperCase().padStart(4, '0'); // 4 caracteres

  P.challenge = {
    canChallenge: allowed,
    // rules = ruleset en Evolution, rev en los modos arcade.
    encode({ mode, seed, rules, score }) {
      if (!allowed(mode)) throw new Error('Este modo no admite retos');
      if (!rulesOf(mode, rules)) throw new Error('Versión de reglas no válida');
      if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error('Semilla no válida');
      if (!Number.isSafeInteger(score) || score < 0) throw new Error('Puntuación no válida');
      const body = [PREFIX, P.MODE_ORDER.indexOf(mode).toString(36), seed.toString(36), rules.toString(36), score.toString(36)].join('-').toUpperCase();
      return body + '-' + check(body);
    },
    decode(code) {
      const bad = (m) => { throw new Error('Código de reto no válido: ' + m); };
      if (typeof code !== 'string') bad('vacío');
      const clean = code.trim().toUpperCase().replace(/\s+/g, '');
      if (clean.length > 64) bad('demasiado largo');
      const parts = clean.split('-');
      if (parts.length !== 6 || parts[0] !== PREFIX) bad('formato');
      if (!parts.slice(1).every((p) => /^[0-9A-Z]{1,13}$/.test(p))) bad('caracteres');
      if (check(parts.slice(0, 5).join('-')) !== parts[5]) bad('revisa que esté copiado entero');
      const mode = P.MODE_ORDER[parseInt(parts[1], 36)], seed = parseInt(parts[2], 36), rules = parseInt(parts[3], 36), score = parseInt(parts[4], 36);
      if (!mode || !allowed(mode)) bad('modo');
      if (!Number.isInteger(seed) || seed > 0xffffffff) bad('semilla');
      if (!rulesOf(mode, rules)) bad('reglas de una versión más nueva del juego');
      if (!Number.isSafeInteger(score)) bad('puntuación');
      return { mode, seed, rules, score };
    },
    // Opciones de createGame para jugar con exactamente las mismas reglas que el código.
    gameOpts(c) { return c.mode === 'evolution' ? { ruleset: c.rules } : { rev: c.rules }; },
    rulesOfGame(G) { return G.mode === 'evolution' ? G.ruleset : G.rev; },
  };
})(typeof window !== 'undefined' ? window : globalThis);
