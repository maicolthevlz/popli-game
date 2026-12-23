/* POPLI duelo local: dos personas, un mismo dispositivo, por turnos. Sin DOM, sin servidor.
   - Las dos juegan el mismo modo con la misma semilla y las mismas reglas: la partida empieza igual para ambas
     (después cambia según lo que cada una toque, porque el azar del motor también depende de los aciertos).
   - Gana la puntuación más alta; en empate, la mejor precisión; si también empatan, es empate.
   - Un turno empezado y no terminado cuenta con 0 puntos: así nadie repite su turno tras ver cómo sale.
   - No da monedas ni toca récords ni perfil: es un juego entre dos personas. */
(function (root) {
  'use strict';
  const P = (root.P = root.P || {});
  const MODES = ['rush', 'classic', 'chaos'];
  const cleanName = (s, i) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16) || 'Jugador ' + (i + 1);

  const D = (P.duel = { MODES });
  D.create = function (mode, names, seed, first) {
    if (!MODES.includes(mode)) throw new Error('Modo no disponible para el duelo');
    const n = [cleanName(names && names[0], 0), cleanName(names && names[1], 1)];
    return { mode, rev: P.ARCADE_REV, seed: (seed >>> 0), names: n, order: first === 1 ? [1, 0] : [0, 1], turn: 0, results: [null, null], playing: false, round: 1, wins: [0, 0] };
  };
  D.current = (d) => (d.turn < 2 ? d.order[d.turn] : -1);
  D.done = (d) => d.turn >= 2;
  D.begin = function (d) { if (D.done(d)) return false; d.playing = true; return true; };
  // Apunta el turno en curso a partir de la partida terminada (o de un abandono, con G = null).
  D.record = function (d, G) {
    if (D.done(d)) return d;
    const who = D.current(d);
    d.results[who] = G ? { score: G.score, acc: G.st.hits + G.st.wrongs ? G.st.hits / (G.st.hits + G.st.wrongs) : 0, combo: G.maxCombo, hits: G.st.hits } : { score: 0, acc: 0, combo: 0, hits: 0, abandoned: true };
    d.turn++; d.playing = false;
    if (D.done(d)) { const w = D.winner(d); if (w >= 0) d.wins[w]++; }
    return d;
  };
  D.winner = function (d) {
    if (!D.done(d)) return -2;
    const [a, b] = d.results;
    if (a.score !== b.score) return a.score > b.score ? 0 : 1;
    if (Math.abs(a.acc - b.acc) > 1e-9) return a.acc > b.acc ? 0 : 1;
    return -1; // empate
  };
  // Revancha: semilla nueva y empieza quien jugó segundo. El marcador de la serie se conserva.
  D.rematch = function (d, seed) {
    return { ...d, seed: seed >>> 0, order: [d.order[1], d.order[0]], turn: 0, results: [null, null], playing: false, round: d.round + 1, wins: d.wins.slice() };
  };
})(typeof window !== 'undefined' ? window : globalThis);
