// Simula la economía con las reglas reales del juego (P.story.finish, P.story.arcadeCoins, catálogo y precios).
// Cada perfil juega la campaña en orden con bots "humanos" (los de tools/story-calibrate.js), reintenta un nivel
// hasta 3 veces si no lo supera y luego repite niveles o juega arcade para ganar monedas.
// Estos números son de bots: dan órdenes de magnitud, no sustituyen a jugadores reales (docs/VALIDACION_HUMANA.md).
// Uso: node tools/economy-sim.js
const map = new Map();
global.localStorage = { get length() { return map.size; }, key: (i) => [...map.keys()][i], getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k), clear: () => map.clear() };
require('../js/core.js'); require('../js/evolution-legacy.js'); require('../js/evolution.js'); require('../js/sim.js'); require('../js/materials.js');
const P = globalThis.P;
// En Node no hay Web Audio: solo se necesitan los cinco ambientes para que el catálogo liste la música con sus precios.
if (!P.audio) P.audio = { MOODS: ['Papel', 'Lluvia', 'Jardín', 'Noche', 'Marea'].map((name, i) => ({ i, name })) };
const BOTS = {
  casual: { delay: 0.9, err: 0.6, gap: 0.45, wrong: 0.2 },
  intermedio: { delay: 0.65, err: 0.5, gap: 0.3, wrong: 0.12 },
  avanzado: { delay: 0.45, err: 0.35, gap: 0.2, wrong: 0.07 },
};
function human(skill, seed) {
  const r = P.mulberry32(seed), base = P.makeBot(skill, seed); let cd = 0;
  return (G) => {
    cd -= P.DT; if (cd <= 0 && r() < skill.wrong * P.DT * 3) {
      const bad = G.orbs.filter((o) => !o.dead && o.type !== 'link' && o.type !== 'hold' && P.judge(G, o) !== 'ok');
      if (bad.length) { const o = bad[Math.floor(r() * bad.length)]; cd = skill.gap; return [{ k: 'd', x: o.x, y: o.y, id: 1 }, { k: 'u', x: o.x, y: o.y, id: 1 }]; }
    }
    return base(G);
  };
}
function run(mode, cfg, bot, seed) {
  if (cfg.level && P.STORY.levels[cfg.level - 1].cfg.lives) bot = { ...bot, wrong: bot.wrong / 4 };
  const G = P.createGame({ mode, seed, cfg, events: false }), b = human(bot, seed + 1);
  while (!G.over && G.tick < 60 * 200) P.step(G, b(G));
  return { G, s: P.summary(G), secs: G.tick / 60 };
}
const catalog = P.story.catalog(), sum = (g) => catalog.filter((x) => x.group === g).reduce((a, x) => a + x.price, 0);
const permanent = sum('mood') + sum('mat');
console.log('Catálogo: música ' + sum('mood') + ' · materiales ' + sum('mat') + ' (todo lo permanente: ' + permanent + ') · potenciadores ' + catalog.filter((x) => x.group === 'boost').map((x) => x.id + ' ' + x.price).join(', '));
const rows = [];
for (const [name, bot] of Object.entries(BOTS)) {
  P.store.set('bank', {});
  let seed = 1000, plays = 0, secs = 0, stuck = null, powerCoins = 0;
  for (const L of P.STORY.levels) {
    let passed = false;
    for (let t = 0; t < 3 && !passed; t++) { const r = run('story', { level: L.n }, bot, seed++); plays++; secs += r.secs; powerCoins += r.G.coins || 0; passed = P.story.finish(r.G, r.s).passed; }
    if (!passed) { stuck = L.n; break; }
  }
  const b = P.bank.load(), stars = Object.values(b.levels).reduce((a, l) => a + (l.stars || 0), 0);
  // Ingreso al repetir: una partida de Clásico con el mismo bot (lo que da arcade por minuto).
  const arc = [0, 1, 2].map((i) => { const r = run('classic', {}, bot, 9000 + i); return { coins: Math.min(20, Math.floor(r.s.score / 2500)), secs: r.secs }; });
  const arcPerMin = arc.reduce((a, x) => a + x.coins, 0) / (arc.reduce((a, x) => a + x.secs, 0) / 60);
  const left = Math.max(0, permanent - b.earned);
  rows.push({ perfil: name, 'llega a': stuck ? 'se atasca en ' + stuck : 'termina', partidas: plays, minutos: Math.round(secs / 60), estrellas: stars + '/90', 'monedas historia': b.earned, 'de poderes': powerCoins, 'arcade/min': +arcPerMin.toFixed(1), 'falta p/ todo': left, 'min arcade extra': left ? Math.round(left / arcPerMin) : 0 });
}
console.table(rows);
