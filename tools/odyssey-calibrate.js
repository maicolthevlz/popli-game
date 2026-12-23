// Calibra las metas de Odyssey jugando expediciones completas con los mismos bots "humanos" que la historia
// (tools/story-calibrate.js): reaccionan con retraso, fallan la puntería y a veces tocan un color equivocado.
// Objetivo de diseño: un principiante supera 1-2 rondas, un casual unas 3-4, un intermedio llega cerca del jefe,
// y un avanzado o experto lo vence a menudo pero no siempre.
// Esto NO sustituye a jugadores reales: ver docs/VALIDACION_HUMANA.md.
// Uso: node tools/odyssey-calibrate.js          (tabla por perfil)
//      node tools/odyssey-calibrate.js --rounds (puntuación media por ronda y perfil, para fijar TARGET)
require('../js/core.js'); require('../js/sim.js'); const P = globalThis.P;
function human(skill, seed) {
  const r = P.mulberry32(seed), base = P.makeBot(skill, seed); let cd = 0;
  return (G) => {
    cd -= P.DT; if (cd <= 0 && r() < skill.wrong * P.DT * 3) {
      const bad = G.orbs.filter((o) => !o.dead && o.type !== 'link' && o.type !== 'hold' && o.type !== 'guard' && P.judge(G, o) !== 'ok');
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
const SEEDS = [11, 23, 37, 41, 59, 67, 71, 83, 97, 101];
function playRound(run, bot, salt) {
  const G = P.createGame({ mode: 'odyssey', seed: (run.seed + run.round * 7919) >>> 0, cfg: P.odyssey.userCfg(run), events: false }), b = human(bot, run.seed + run.round + salt);
  while (!G.over) P.step(G, b(G)); return G;
}
function expedition(seed, bot, perRound) {
  const run = P.odyssey.newRun(seed);
  for (;;) {
    const G = playRound(run, bot, 3); if (perRound) (perRound[run.round] = perRound[run.round] || []).push(G.score);
    const st = P.odyssey.record(run, G);
    if (st === 'pick') P.odyssey.pick(run, run.offer[0]);
    if (st === 'won' || st === 'lost') return run;
  }
}
if (require.main === module) {
  const rows = [], per = {};
  for (const [name, bot] of Object.entries(BOTS)) {
    const cleared = [], wins = [], coins = []; per[name] = {};
    for (const s of SEEDS) { const run = expedition(s, bot, per[name]); cleared.push(P.odyssey.cleared(run)); wins.push(run.won ? 1 : 0); coins.push(P.odyssey.coins(run)); }
    const avg = (a) => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
    rows.push({ perfil: name, rondas: avg(cleared), 'min-max': Math.min(...cleared) + '-' + Math.max(...cleared), jefe: wins.reduce((a, b) => a + b, 0) + '/' + SEEDS.length, monedas: avg(coins) });
  }
  console.table(rows);
  if (process.argv.includes('--rounds')) {
    const t = {}; for (const [name, rs] of Object.entries(per)) t[name] = Object.fromEntries(Object.entries(rs).map(([r, v]) => ['r' + (+r + 1), Math.round(v.reduce((a, b) => a + b, 0) / v.length) + ' (' + v.length + ')']));
    console.table(t); console.log('TARGET actual:', P.odyssey.TARGET.join(', '));
  }
}
module.exports = { expedition, BOTS, SEEDS };
