// Pruebas funcionales de la simulación. Ejecutar: node tests/sim.test.js
require('../js/core.js'); require('../js/sim.js');
const P = globalThis.P;
let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };

function play(mode, seed, skill, cfg, maxTicks) {
  const G = P.createGame({ mode, seed, cfg, events: false }); const bot = P.makeBot(skill, seed + 1);
  while (!G.over && G.tick < (maxTicks || 60 * 200)) P.step(G, bot(G));
  return G;
}
const GOOD = { delay: 0.3, err: 0.25, gap: 0.14 }, MID = { delay: 0.55, err: 0.5, gap: 0.22 }, SLOW = { delay: 1.1, err: 0.8, gap: 0.5 };

// 1. Determinismo: dos corridas idénticas dan el mismo resultado.
const a = play('classic', 1234, GOOD), b = play('classic', 1234, GOOD);
ok(a.score === b.score && a.tick === b.tick && a.maxCombo === b.maxCombo, `determinismo classic: ${a.score} == ${b.score}`);
const c = play('classic', 999, GOOD);
ok(c.score !== a.score, 'semillas distintas dan partidas distintas');

// 2. Repetición verificable: re-simular desde las entradas grabadas reproduce la puntuación.
for (const m of ['classic', 'rush', 'survival', 'chaos', 'confusion', 'gravity', 'rhythm', 'multitouch', 'memory', 'zen']) {
  const g = play(m, 4242, MID, null, 60 * 120), r = P.runReplay({ mode: m, seed: 4242, rev: g.rev, cfg: null, ticks: g.tick, inputs: g.rec });
  ok(r.score === g.score && r.combo === g.combo, `replay ${m}: ${g.score} == ${r.score}`);
}

// 3. Balance: mejor jugador > medio > lento, y nadie rompe con NaN.
for (const m of ['classic', 'rush', 'survival']) {
  const s = [GOOD, MID, SLOW].map((k) => play(m, 77, k, null, 60 * 150));
  ok(s[0].score > s[1].score && s[1].score > s[2].score, `${m}: skill ordena ${s.map((x) => x.score).join(' > ')}`);
  ok(s.every((x) => Number.isFinite(x.score) && x.orbs.every((o) => Number.isFinite(o.x) && Number.isFinite(o.y))), `${m}: sin NaN`);
}
const sv = [GOOD, MID, SLOW].map((k) => play('survival', 5, k, null, 60 * 400));
ok(sv[2].tick < sv[1].tick && sv[1].tick <= sv[0].tick && sv[1].over, `survival acaba siendo letal incluso para un jugador medio (${sv.map((x) => (x.t).toFixed(0) + 's').join(', ')})`);
ok(sv[0].tick > 60 * 40, 'survival: un buen jugador sobrevive más de 40 s');

// 4. Cobertura: en 150 s de supervivencia aparecen todos los tipos base y todas las reglas.
const g = play('chaos', 31, GOOD, { dur: 0, ramp: 40 }, 60 * 150), sp = g.st.spawned;
for (const t of ['normal', 'fast', 'ghost', 'mutant', 'golden', 'splitter', 'bomb', 'prism', 'frozen', 'diamond']) ok((sp[t] || 0) > 0, `aparece tipo ${t} (${sp[t] || 0})`);
const mt = play('multitouch', 8, GOOD); ok((mt.st.spawned.link || 0) > 0 && (mt.st.spawned.hold || 0) > 0, 'multitouch genera enlaces y anclas');
const kinds = new Set(); { const G = P.createGame({ mode: 'chaos', seed: 5, events: true, cfg: { dur: 0, ramp: 30 } }); const bot = P.makeBot(GOOD, 3); for (let i = 0; i < 60 * 150 && !G.over; i++) { P.step(G, bot(G)); for (const e of G.events) if (e.t === 'rule') kinds.add(e.rule.kind); G.events.length = 0; } }
ok(['single', 'double', 'forbidden', 'sequence', 'word'].every((k) => kinds.has(k)), 'chaos usa todas las reglas: ' + [...kinds].join(','));

// 5. Reglas: el color objetivo cambia sin vaciar ni reiniciar el escenario.
{ const G = P.createGame({ mode: 'classic', seed: 3, events: false }); const bot = P.makeBot(GOOD, 3); let changes = 0, id = G.rule.id;
  for (let i = 0; i < 60 * 60; i++) { P.step(G, bot(G)); if (G.rule.id !== id) { changes++; id = G.rule.id; } }
  ok(changes >= 3, `color shift: ${changes} cambios en 60 s`); }
{ const G = P.createGame({ mode: 'classic', seed: 3, events: false }); let id = G.rule.id, checked = 0, lost = 0;
  for (let i = 0; i < 60 * 40; i++) { const before = G.orbs.filter((o) => o.age < o.life - 0.05).map((o) => o.id); P.step(G, null);
    if (G.rule.id !== id) { id = G.rule.id; checked++; const alive = new Set(G.orbs.map((o) => o.id)); lost += before.filter((b) => !alive.has(b)).length; } }
  ok(checked >= 2 && lost === 0, `el cambio de regla conserva el escenario (${checked} cambios, ${lost} orbes perdidos)`); }

// 6. ZEN no penaliza; las bombas penalizan fuera de ZEN.
{ const G = P.createGame({ mode: 'zen', seed: 1, events: false }); for (let i = 0; i < 60 * 30; i++) { P.step(G, i % 20 === 0 ? [{ k: 'd', x: 100 + (i * 7) % 1400, y: 300 + (i * 13) % 500, id: 1 }, { k: 'u', x: 0, y: 0, id: 1 }] : null); }
  ok(G.score >= 0 && G.lives === 0 && !G.over, 'zen: tocar al azar no termina ni penaliza'); }
{ const G = P.createGame({ mode: 'classic', seed: 1, events: false }); G.score = 1000; G.combo = 9; G.orbs.push({ id: 999, type: 'bomb', x: 500, y: 500, px: 500, py: 500, vx: 0, vy: 0, r: 50, age: 0, life: 5, color: 0, hp: 1, vis: 1, phase: 0, colorT: 0, spawnT: 0, validT: 0, dead: false, color2: -1, mutAt: 0 });
  P.step(G, [{ k: 'd', x: 500, y: 500, id: 1 }]); ok(G.score === 700 && G.combo === 0, `bomba: -300 y rompe combo (score ${G.score})`); }

// 7. Tipos: la congelada necesita 3 toques; la divisible suelta 3 minis; la dorada activa x2.
{ const G = P.createGame({ mode: 'classic', seed: 9, events: false }); const col = P.validColors(G.rule)[0];
  const base = { vx: 0, vy: 0, r: 60, age: 0, life: 9, color: col, vis: 1, phase: 0, colorT: 0, spawnT: 0, validT: 0, dead: false, color2: -1, mutAt: 0, px: 800, py: 450, x: 800, y: 450 };
  G.orbs.push(Object.assign({ id: 901, type: 'frozen', hp: 3 }, base)); const tap = () => P.step(G, [{ k: 'd', x: 800, y: 450, id: 1 }, { k: 'u', x: 800, y: 450, id: 1 }]);
  tap(); tap(); ok(G.orbs.some((o) => o.id === 901), 'congelada sobrevive 2 toques'); tap(); ok(!G.orbs.some((o) => o.id === 901), 'congelada se rompe al 3.er toque');
  G.orbs.push(Object.assign({ id: 902, type: 'splitter', hp: 1 }, base)); tap(); ok(G.orbs.filter((o) => o.type === 'mini').length === 3, 'divisible suelta 3 mini-bolitas');
  G.orbs.push(Object.assign({ id: 903, type: 'golden', hp: 1 }, base)); tap(); ok(G.goldT > 5, 'dorada activa multiplicador x2'); }

// 8. Entrenamiento configurable y diario reproducible.
{ const t = play('training', 1, GOOD, { fixedD: 0.2, colors: 3, dur: 20, types: ['normal'] }); const only = Object.keys(t.st.spawned).filter((k) => t.st.spawned[k] > 0);
  ok(only.length === 1 && only[0] === 'normal' && t.nColors === 3, 'training respeta tipos y colores configurados'); }
{ const d1 = P.todaySeed(new Date(2026, 10, 28)), d2 = P.todaySeed(new Date(2026, 10, 28)), d3 = P.todaySeed(new Date(2026, 10, 29));
  ok(d1 === d2 && d1 !== d3, 'semilla diaria estable dentro del día y distinta al siguiente'); }

// 9. Rendimiento de la simulación: 60 s de juego deben costar muy poco CPU.
{ const t0 = process.hrtime.bigint(); play('survival', 2, GOOD, null, 60 * 60); const ms = Number(process.hrtime.bigint() - t0) / 1e6; ok(ms < 400, `sim 60 s en ${ms.toFixed(0)} ms (presupuesto 400 ms)`); }

console.log(fails ? `\n${fails} FALLOS` : '\nTODO OK'); process.exit(fails ? 1 : 0);
