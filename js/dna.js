/* POPLI ADN de juego: estilo y tendencias calculados solo con el historial guardado en el teléfono (sin DOM, sin red).
   Mide cómo juegas dentro de POPLI. No es una medida de inteligencia ni de ninguna capacidad clínica.
   Cada dato lleva su muestra; si no hay partidas suficientes, se dice en vez de inventar un valor. */
(function (root) {
  'use strict';
  const P = (root.P = root.P || {});
  // Reacción sin un instante de aparición claro: Memoria (se repite una secuencia), Ritmo (se espera al aro), Zen y Entrenamiento (sin reglas estándar).
  const NO_RT = new Set(['memory', 'rhythm', 'zen', 'training']);
  const NO_STATS = new Set(['training']);
  // Referencias de diseño (no normas de población): qué consideramos rápido, preciso o encadenado en POPLI.
  const REF = { rtFast: 430, rtSlow: 750, accHigh: 0.9, accLow: 0.65, comboHigh: 25, comboLow: 6, minGames: 8, minModeGames: 3 };
  const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const clamp01 = (v) => Math.max(0, Math.min(1, v));

  P.SKILL_REF = REF;
  P.skillProfile = function (history) {
    const games = (Array.isArray(history) ? history : []).filter((g) => g && typeof g.score === 'number' && !NO_STATS.has(g.mode));
    const out = { games: games.length, enough: games.length >= REF.minGames, need: Math.max(0, REF.minGames - games.length), metrics: {}, strengths: [], improve: [], style: null, trend: null };
    // Velocidad: mediana de la reacción media de cada partida (solo modos con aparición clara).
    const rts = games.filter((g) => !NO_RT.has(g.mode) && g.rt > 0 && g.rt < 5000).map((g) => g.rt);
    // Precisión: partidas con al menos 20 toques (aciertos + errores) para que un mal comienzo no lo decida todo.
    const accs = games.filter((g) => (g.hits || 0) + (g.wr || 0) >= 20 && g.acc >= 0 && g.acc <= 1).map((g) => g.acc);
    const combos = games.filter((g) => (g.hits || 0) >= 10 && g.combo >= 0).map((g) => g.combo);
    // Constancia: cuánto varía tu puntuación dentro de un mismo modo (1 = siempre igual). Solo modos con 3 partidas o más.
    const byMode = {}; for (const g of games) (byMode[g.mode] = byMode[g.mode] || []).push(g.score);
    const cvs = Object.values(byMode).filter((a) => a.length >= REF.minModeGames).map((a) => { const m = a.reduce((x, y) => x + y, 0) / a.length; if (m <= 0) return null; const sd = Math.sqrt(a.reduce((x, y) => x + (y - m) * (y - m), 0) / a.length); return sd / m; }).filter((v) => v != null);
    const m = out.metrics;
    m.speed = rts.length ? { value: Math.round(median(rts)), n: rts.length, unit: 'ms', score: clamp01((REF.rtSlow - median(rts)) / (REF.rtSlow - REF.rtFast)) } : { value: null, n: 0 };
    m.precision = accs.length ? { value: +median(accs).toFixed(3), n: accs.length, unit: '%', score: clamp01((median(accs) - REF.accLow) / (REF.accHigh - REF.accLow)) } : { value: null, n: 0 };
    m.combo = combos.length ? { value: Math.round(median(combos)), n: combos.length, unit: '', score: clamp01((median(combos) - REF.comboLow) / (REF.comboHigh - REF.comboLow)) } : { value: null, n: 0 };
    m.consistency = cvs.length ? { value: +clamp01(1 - median(cvs)).toFixed(2), n: cvs.length, unit: '', score: clamp01(1 - median(cvs) / 0.6) } : { value: null, n: 0 };
    // Tendencia: últimas 5 contra las 5 anteriores del modo que más juegas (sin mezclar modos de puntuaciones distintas).
    const top = Object.entries(byMode).sort((a, b) => b[1].length - a[1].length)[0];
    if (top && top[1].length >= 10) { const a = top[1].slice(-10, -5), b = top[1].slice(-5), ma = a.reduce((x, y) => x + y, 0) / 5, mb = b.reduce((x, y) => x + y, 0) / 5; out.trend = { mode: top[0], change: ma > 0 ? +((mb - ma) / ma).toFixed(3) : null, n: 10 }; }
    if (!out.enough) return out;
    const NAMES = { speed: 'Velocidad de reacción', precision: 'Precisión', combo: 'Rachas', consistency: 'Constancia' };
    const scored = Object.entries(m).filter(([, v]) => v.value != null && v.n >= 3).map(([k, v]) => ({ k, name: NAMES[k], score: v.score }));
    if (scored.length < 2) { out.enough = false; return out; }
    scored.sort((a, b) => b.score - a.score);
    out.strengths = scored.filter((x) => x.score >= 0.6).slice(0, 2).map((x) => x.name);
    out.improve = scored.filter((x) => x.score < 0.45).slice(-2).reverse().map((x) => x.name);
    // Estilo: el rasgo que destaca claramente sobre los demás; si ninguno destaca, jugador equilibrado.
    const STYLE = { speed: 'Velocista', precision: 'Especialista en precisión', combo: 'Especialista en combos', consistency: 'Jugador constante' };
    out.style = scored[0].score >= 0.6 && scored[0].score - (scored[1] ? scored[1].score : 0) >= 0.15 ? STYLE[scored[0].k] : 'Jugador equilibrado';
    return out;
  };
})(typeof window !== 'undefined' ? window : globalThis);
