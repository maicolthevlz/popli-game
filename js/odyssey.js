/* POPLI Odyssey: una expedición roguelite de 6 rondas cortas y un jefe final. Sin DOM y determinista.
   - Cada ronda sale de (semilla de la expedición, número de ronda, mejoras elegidas): la misma entrada da la misma ronda,
     así que cada ronda se puede repetir exactamente. No hay motor nuevo: las rondas son configuraciones del motor normal
     (tipos, bolitas desafiantes, poderes, alteraciones y jefes de la historia).
   - Tras superar una ronda se elige 1 de 3 mejoras. Cada mejora tiene nivel máximo y límites, y las reventadas automáticas
     de las mejoras nunca disparan otras mejoras: no hay cadenas infinitas ni partidas que se juegan solas.
   - Las monedas se pagan una sola vez, al terminar la expedición, con un tope por expedición. */
(function (root) {
  'use strict';
  const P = (root.P = root.P || {});

  const REV = 1;            // versión de las reglas de Odyssey: va en la configuración de cada ronda y en sus repeticiones
  const ROUNDS = 7;         // 6 rondas + jefe
  const COIN_CAP = 30;
  const PERKS = {
    storm: { name: 'Tormenta', max: 2, desc: (l) => 'Cada ' + (l > 1 ? 4 : 5) + '.º acierto directo lanza un rayo a la bolita válida más cercana.' },
    cryo:  { name: 'Criogenia', max: 2, desc: (l) => 'Al llegar a 10, 20, 30… de combo todo va lento ' + (2 + l) + ' s.' },
    burst: { name: 'Combustión', max: 2, desc: (l) => 'Cada toque perfecto revienta ' + (l > 1 ? '2 bolitas válidas' : '1 bolita válida') + ' a menos de 220 px.' },
    aegis: { name: 'Égida', max: 2, desc: (l) => 'Empiezas cada ronda con ' + (l > 1 ? '2 escudos' : '1 escudo') + '.' },
    sand:  { name: 'Arena extra', max: 2, desc: (l) => '+' + 5 * l + ' s en cada ronda.' },
    gild:  { name: 'Tinta dorada', max: 2, desc: (l) => '+' + 10 * l + ' % de puntos.' },
    luck:  { name: 'Buena estrella', max: 2, desc: (l) => 'Los poderes salen ' + (l > 1 ? 'mucho ' : '') + 'más a menudo.' },
  };
  const LIMIT = { stormR: 520, burstR: 220, autoPerHit: 2 };
  // Metas por ronda (calibradas con tools/odyssey-calibrate.js). La 7.ª es el jefe: se supera venciéndolo.
  const TARGET = [4800, 7000, 11000, 15000, 26000, 36000];
  const EXTRA = ['bomb', 'splitter', 'ghost', 'frozen', 'mutant', 'prism', 'diamond', 'golden'];
  const BEHAV = ['evasive', 'magnet', 'pulse', 'ninja', 'echo', 'glutton'];
  const BOSSES = ['solaris', 'prisma', 'void', 'leviathan'];
  const SHIFTS = ['slow', 'fast', 'wind', 'big', 'small'];

  const rngFor = (seed, round, salt) => P.mulberry32((P.hashStr('odyssey-' + REV + '-' + seed + '-' + round + '-' + salt) >>> 0));
  const pickN = (rng, list, n) => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a.slice(0, n); };

  const O = (P.odyssey = { REV, ROUNDS, PERKS, LIMIT, TARGET, COIN_CAP });

  // Configuración que guarda una partida (y su repetición): {v, seed, round, perks}.
  O.validUser = function (u) {
    if (!u || typeof u !== 'object' || Array.isArray(u)) return false;
    if (u.v !== REV || !Number.isInteger(u.seed) || u.seed < 0 || u.seed > 0xffffffff || !Number.isInteger(u.round) || u.round < 0 || u.round >= ROUNDS) return false;
    if (!u.perks || typeof u.perks !== 'object' || Array.isArray(u.perks)) return false;
    let total = 0;
    for (const [k, l] of Object.entries(u.perks)) { if (!Object.hasOwn(PERKS, k) || !Number.isInteger(l) || l < 1 || l > PERKS[k].max) return false; total += l; }
    if (total > u.round) return false; // una mejora por ronda superada, como mucho
    return Object.keys(u).every((k) => ['v', 'seed', 'round', 'perks'].includes(k));
  };
  O.isBoss = (round) => round === ROUNDS - 1;
  O.DEFAULT = () => ({ v: REV, seed: 1, round: 0, perks: {} }); // una partida sin configuración juega la primera ronda

  // Configuración del motor para una ronda. Las rondas crecen poco a poco: más tipos, más bolitas desafiantes, alteraciones.
  O.cfg = function (u) {
    if (!O.validUser(u)) u = O.DEFAULT();
    const r = u.round, K = u.perks, rng = rngFor(u.seed, r, 'round');
    const c = { odyssey: true, perks: { ...K }, powers: pickN(rng, ['coin', 'shield', 'bolt', 'clock', 'rainbow'], 3), powerFirst: 4, powerEvery: 8 * Math.pow(0.72, K.luck || 0) };
    if (K.aegis) c.shield = K.aegis;
    if (O.isBoss(r)) {
      Object.assign(c, { boss: BOSSES[Math.floor(rng() * BOSSES.length)], dur: 75 + 5 * (K.sand || 0), dMax: 0.6, spawnMul: 0.8, types: ['normal', 'fast', 'bomb'], rules: ['single', 'double'] });
      return c;
    }
    c.types = ['normal', 'fast'].concat(pickN(rng, EXTRA, 1 + Math.floor(r / 2)));
    if (r >= 1) c.behaviors = pickN(rng, BEHAV, r >= 4 ? 2 : 1);
    if (r >= 3 && rng() < 0.6) { c.shifts = pickN(rng, SHIFTS, 2); c.shiftFirst = 10; c.shiftEvery = 14; }
    c.dur = 35 + 5 * (K.sand || 0); c.dMax = Math.min(0.75, 0.42 + r * 0.06); c.rules = r < 2 ? ['single'] : ['single', 'double'];
    c.target = TARGET[r];
    return c;
  };
  O.passed = (G) => (G.cfg.boss ? G.overWhy === 'victory' : G.overWhy !== 'quit' && G.score >= G.cfg.target);

  // Ganchos de las mejoras, llamados por el motor tras un acierto DIRECTO (nunca por una reventada automática).
  // api = { popAuto, judge, ev }. Devuelve cuántas reventó.
  O.onHit = function (G, o, perfect, api) {
    const K = G.cfg.perks; if (!K) return 0;
    let auto = 0;
    const nearest = (x, y, R, skip) => {
      let best = null, bd = R;
      for (const q of G.orbs) {
        if (q.dead || q === o || skip.has(q) || q.type === 'bomb' || q.type === 'guard' || q.type === 'link' || q.type === 'hold' || q.hideT > 0 || q.hybrid || q.catalyst) continue;
        const d = Math.hypot(q.x - x, q.y - y); if (d < bd && api.judge(G, q) === 'ok') { bd = d; best = q; }
      }
      return best;
    };
    const used = new Set();
    if (K.storm) {
      G.stormN = (G.stormN || 0) + 1;
      if (G.stormN >= (K.storm > 1 ? 4 : 5)) {
        G.stormN = 0; const q = nearest(o.x, o.y, LIMIT.stormR, used);
        if (q) { used.add(q); api.ev(G, { t: 'perkStorm', x1: o.x, y1: o.y, x2: q.x, y2: q.y, color: q.color }); api.popAuto(G, q); auto++; }
      }
    }
    if (K.burst && perfect && auto < LIMIT.autoPerHit) {
      let n = 0;
      for (let i = 0; i < K.burst && auto < LIMIT.autoPerHit; i++) { const q = nearest(o.x, o.y, LIMIT.burstR, used); if (!q) break; used.add(q); api.popAuto(G, q); auto++; n++; }
      if (n) api.ev(G, { t: 'perkBurst', x: o.x, y: o.y, r: LIMIT.burstR, n });
    }
    if (K.cryo && G.combo > 0 && G.combo % 10 === 0 && G.slowK != null) { G.slowT = Math.max(G.slowT, 2 + K.cryo); api.ev(G, { t: 'perkCryo', x: o.x, y: o.y }); }
    return auto;
  };
  O.gild = (G) => (G.cfg.perks && G.cfg.perks.gild ? 1 + 0.1 * G.cfg.perks.gild : 1);

  // ---------- La expedición (fuera del motor) ----------
  O.newRun = (seed) => ({ v: REV, seed: seed >>> 0, round: 0, perks: {}, total: 0, log: [], over: false, won: false, offer: null, paid: false });
  O.userCfg = (run) => ({ v: REV, seed: run.seed, round: run.round, perks: { ...run.perks } });
  // Tres mejoras distintas que aún no están al máximo. Deterministas por (semilla, ronda).
  O.offer = function (run) {
    const open = Object.keys(PERKS).filter((k) => (run.perks[k] || 0) < PERKS[k].max);
    return pickN(rngFor(run.seed, run.round, 'perk'), open, Math.min(3, open.length));
  };
  // Apunta el resultado de la ronda jugada. Devuelve el estado: 'pick' (elegir mejora), 'won' o 'lost'.
  O.record = function (run, G) {
    if (run.over) return run.won ? 'won' : 'lost';
    const ok = O.passed(G);
    run.log.push({ round: run.round, score: G.score, target: G.cfg.target || 0, passed: ok, boss: G.cfg.boss || null });
    run.total += G.score;
    if (!ok) { run.over = true; return 'lost'; }
    if (O.isBoss(run.round)) { run.over = true; run.won = true; return 'won'; }
    run.round++; run.offer = O.offer(run);
    return run.offer.length ? 'pick' : 'next';
  };
  O.pick = function (run, id) {
    if (run.over || !run.offer || !run.offer.includes(id)) return false;
    run.perks[id] = (run.perks[id] || 0) + 1; run.offer = null; return true;
  };
  O.cleared = (run) => run.log.filter((l) => l.passed).length;
  O.coins = (run) => Math.min(COIN_CAP, O.cleared(run) * 3 + (run.won ? 12 : 0));
  // Paga una sola vez, al terminar.
  O.payout = function (run) {
    if (!run.over || run.paid) return 0;
    run.paid = true; const n = O.coins(run); if (n && P.bank) P.bank.add(n); return n;
  };
})(typeof window !== 'undefined' ? window : globalThis);
