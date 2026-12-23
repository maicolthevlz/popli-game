// Calibra las estrellas de la historia jugando cada nivel con bots "humanos": reaccionan con retraso, fallan
// la puntería y a veces tocan un color equivocado (lo que rompe el combo, como le pasa a una persona).
// Cinco perfiles: principiante, casual, intermedio, avanzado y experto.
// Metas: 1★ ≈ casual, 2★ ≈ intermedio, 3★ ≈ avanzado. Principiante y experto solo se informan, para ver si
// la primera estrella es accesible y si la tercera no es trivial para alguien muy bueno.
// Esto NO sustituye a jugadores reales: ver docs/VALIDACION_HUMANA.md.
// Uso: node tools/story-calibrate.js            (tabla + STARS nuevas)
//      node tools/story-calibrate.js --check    (compara con las STARS actuales del juego)
require('../js/core.js'); require('../js/sim.js'); const P = globalThis.P;
function human(skill, seed) {
  const r = P.mulberry32(seed), base = P.makeBot(skill, seed); let cd = 0;
  return (G) => {
    cd -= P.DT; if (cd <= 0 && r() < skill.wrong * P.DT * 3) { // de vez en cuando, un toque a una bolita equivocada
      const bad = G.orbs.filter((o) => !o.dead && o.type !== 'link' && o.type !== 'hold' && P.judge(G, o) !== 'ok');
      if (bad.length) { const o = bad[Math.floor(r() * bad.length)]; cd = skill.gap; return [{ k: 'd', x: o.x, y: o.y, id: 1 }, { k: 'u', x: o.x, y: o.y, id: 1 }]; }
    }
    return base(G);
  };
}
const BOTS = {
  principiante: { delay: 1.15, err: 0.7, gap: 0.6, wrong: 0.28 },
  casual: { delay: 0.9, err: 0.6, gap: 0.45, wrong: 0.2 },
  intermedio: { delay: 0.65, err: 0.5, gap: 0.3, wrong: 0.12 },
  avanzado: { delay: 0.45, err: 0.35, gap: 0.2, wrong: 0.07 },
  experto: { delay: 0.32, err: 0.25, gap: 0.14, wrong: 0.03 },
};
const SEEDS = [11, 23, 37, 41, 59, 67, 71, 83], round = (v) => Math.max(100, Math.round(v / 100) * 100);
// Con vidas, cada error cuesta una: una persona juega con más cuidado, así que el bot se equivoca 4 veces menos.
function play(lv, bot) {
  const scores = [], lost = [];
  if (P.STORY.levels[lv - 1].cfg.lives) bot = { ...bot, wrong: bot.wrong / 4 };
  for (const seed of SEEDS) {
    const G = P.createGame({ mode: 'story', seed, cfg: { level: lv }, events: false }), b = human(bot, seed + 1);
    while (!G.over && G.tick < 60 * 200) P.step(G, b(G));
    scores.push(G.overWhy === 'lives' ? 0 : G.score); lost.push(G.overWhy === 'lives');
  }
  const mean = scores.reduce((a, b) => a + b, 0) / scores.length, sd = Math.sqrt(scores.reduce((a, b) => a + (b - mean) ** 2, 0) / scores.length);
  return { mean, cv: mean ? sd / mean : 0, scores, lost: lost.filter(Boolean).length };
}
const check = process.argv.includes('--check'), out = [], rows = [];
for (const L of P.STORY.levels) {
  const R = {}; for (const k in BOTS) R[k] = play(L.n, BOTS[k]);
  // 1★ tiene que ser alcanzable para un principiante en buena parte de las partidas: se toma lo menor entre
  // el 80 % del casual y lo que hace el principiante de media (pero no menos del 40 % del casual: en los niveles
  // con vidas el principiante suele quedarse sin ellas y su media no sirve de meta).
  const s1 = round(Math.min(R.casual.mean * 0.8, Math.max(R.principiante.mean, R.casual.mean * 0.4))), s2 = Math.max(s1 + 500, round(R.intermedio.mean * 0.9)), s3 = Math.max(s2 + 800, round(R.avanzado.mean * 0.95));
  const stars = check ? L.stars : [s1, s2, s3];
  out.push([s1, s2, s3]);
  // Partidas (de 8 semillas) que llegan a cada estrella, por perfil. Quedarse sin vidas cuenta como 0.
  const rate = (k, i) => R[k].scores.filter((v) => v >= stars[i]).length + '/' + SEEDS.length;
  rows.push({ n: L.n, nivel: L.name, metas: stars.join('/'), 'princ 1★': rate('principiante', 0), 'casual 1★': rate('casual', 0), 'inter 2★': rate('intermedio', 1), 'avanz 3★': rate('avanzado', 2), 'exp 3★': rate('experto', 2), 'suerte cv': R.intermedio.cv.toFixed(2), 'cas sin vidas': R.casual.lost });
}
console.table(rows);
if (!check) console.log('const STARS = ' + JSON.stringify(out) + ';');
