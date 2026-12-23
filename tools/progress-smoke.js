// Smoke test del guardado: carga index.html real en jsdom (canvas sin dibujo) con guardados preparados y comprueba
// que el progreso no se corrompe ni se infla. Requiere jsdom (npm i --no-save jsdom@24).
const { JSDOM } = require(process.env.JSDOM_PATH || 'jsdom');
const fs = require('fs'), path = require('path');
const root = process.argv[2] || path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/<script src="([^"]+)"><\/script>/g, (m, f) => '<script>' + fs.readFileSync(path.join(root, f), 'utf8') + '</script>');
const noop = new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === 'measureText' ? () => ({ width: 10 }) : k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern' ? () => ({ addColorStop() {} }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : noop, set: () => true, apply: () => noop });
let failed = 0;
const ok = (c, m) => { if (!c) { failed++; console.error('FAIL', m); } else console.log('ok', m); };
function page(seed) {
  const errors = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://appassets.androidplatform.net/game/index.html',
    beforeParse(w) { for (const [k, v] of Object.entries(seed)) w.localStorage.setItem(k, v);
      w.HTMLCanvasElement.prototype.getContext = () => noop; w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
      w.AudioContext = undefined; w.webkitAudioContext = undefined; w.addEventListener('error', (e) => errors.push(e.message)); } });
  return { w: dom.window, P: dom.window.P, errors };
}
const play = (P, mode, opts = {}) => { const G = P.createGame({ mode, seed: 7, cfg: opts.cfg, events: false }); G.dayKey = opts.day; const bot = P.makeBot({ delay: .25, err: 0, gap: .1 }, 3);
  for (let i = 0; i < (opts.ticks || 1800) && !G.over; i++) P.step(G, bot(G)); if (!G.over) P.endGame(G, 'quit'); return P.UI.finishRun(G, P.summary(G)); };

// 1. Guardados dañados o con otra forma.
{ const { w, P, errors } = page({ 'popli.onboarded': 'true', 'popli.history': '{"roto":', 'popli.missions': '[]', 'popli.profile': '{"xp":"mucho","heat":5,"modes":[]}' });
  P.UI.show('profile');
  ok(!P.store.error, 'a corrupt saved value is not reported as storage failure');
  ok(w.document.querySelector('#pMis').children.length === 3, 'profile renders missions with a corrupt history');
  w.localStorage.setItem('popli.history', '{}'); play(P, 'classic', { ticks: 600 });
  ok(Array.isArray(P.store.get('history')) && P.store.get('history').length === 1, 'finishing a run repairs a history saved as an object');
  ok(Number.isFinite(P.UI.profile().xp), 'profile xp is a number after a bad save');
  ok(errors.length === 0, 'no page errors (' + errors.join(' | ') + ')'); w.close(); }

// 2. Entrenamiento y partidas vacías no inflan el progreso.
{ const { w, P } = page({ 'popli.onboarded': 'true' });
  const r = play(P, 'training', { cfg: { fixedD: 0, colors: 3, sizeMul: 1.6, speedMul: .5, spawnMul: 2, dur: 60, types: ['normal'] }, ticks: 3600 });
  const prof = P.UI.profile();
  ok(r.xp === 0 && prof.xp === 0, 'training gives no XP');
  ok(Object.keys(prof.records).length === 0 && !prof.modes.training, 'training sets no records or mode best');
  ok(!P.store.get('missions'), 'training does not advance missions');
  ok(prof.runs === 1 && P.store.arr('history').length === 1, 'training still counts as a run in history');
  for (const m of ['classic', 'rush', 'zen']) { const G = P.createGame({ mode: m, seed: 1, events: false }); P.step(G, []); P.endGame(G, 'quit'); P.UI.finishRun(G, P.summary(G)); }
  ok(P.UI.profile().runs === 1 && !P.store.get('top.zen') && !P.store.get('missions'), 'runs quit with no hits are not counted');
  w.close(); }

// 3. Récord diario: solo se conserva el del día, y Borrar elimina todo.
{ const { w, P } = page({ 'popli.onboarded': 'true', 'popli.best.daily.2025-1-1': '{"score":12345,"timeline":[]}', 'popli.best.daily.2025-1-2': '{"score":1,"timeline":[]}' });
  play(P, 'daily', { day: '2026-12-21', ticks: 900 });
  const daily = P.store.keys().filter((k) => k.startsWith('best.daily.'));
  ok(daily.length === 1 && daily[0] === 'best.daily.2026-12-21', 'only today\'s daily best is kept (' + daily.join(',') + ')');
  const btn = w.document.querySelector('#setReset'); btn.click(); btn.click();
  const left = Object.keys(w.localStorage).filter((k) => k.startsWith('popli.') && k !== 'popli.settings');
  ok(left.length === 0, 'reset removes every saved key (' + left.join(',') + ')');
  w.close(); }
process.exitCode = failed ? 1 : 0;
