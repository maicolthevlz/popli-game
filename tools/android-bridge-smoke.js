// Smoke test del puente Android: carga index.html real en jsdom con un canvas sin dibujo y recorre
// el botón Atrás, la pausa de onPause y la exportación de repeticiones. Requiere jsdom (npm i --no-save jsdom@24).
const { JSDOM } = require(process.env.JSDOM_PATH || 'jsdom');
const fs = require('fs'), path = require('path');
const root = process.argv[2] || path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/<script src="([^"]+)"><\/script>/g, (m, f) => '<script>' + fs.readFileSync(path.join(root, f), 'utf8') + '</script>');
const errors = [];
const noop = new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === 'measureText' ? () => ({ width: 10 }) : k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern' ? () => ({ addColorStop() {} }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : noop, set: () => true, apply: () => noop });
const saved = [];
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://appassets.androidplatform.net/game/index.html',
  beforeParse(w) {
    w.HTMLCanvasElement.prototype.getContext = () => noop;
    w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
    w.AudioContext = undefined; w.webkitAudioContext = undefined;
    w.PopliAndroid = { saveReplay: (n, j) => saved.push([n, j]) };
    w.addEventListener('error', (e) => errors.push(e.message));
  } });
const w = dom.window, P = w.P, $ = (s) => w.document.querySelector(s), scr = () => w.document.body.dataset.screen;
const ok = (c, m) => { if (!c) { console.error('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
setTimeout(() => {
  if ($('#onboard').classList.contains('on')) { ok(P.app.androidBack() === true && !$('#onboard').classList.contains('on'), 'back closes onboarding'); }
  ok(scr() === 'home' && P.app.androidBack() === false, 'back on home lets Android exit');
  P.UI.show('settings'); ok(P.app.androidBack() === true && scr() === 'home', 'back from settings returns home');
  P.UI.show('training'); P.app.androidBack(); ok(scr() === 'modes', 'back from training returns to modes');
  P.app.start('classic'); ok(scr() === 'game', 'classic run starts');
  ok(P.app.androidBack() === true && scr() === 'pause' && P.app.paused, 'back during a run pauses instead of closing');
  ok(P.app.androidBack() === true && scr() === 'game' && !P.app.paused, 'back on pause resumes');
  P.app.androidPause(); ok(scr() === 'pause', 'Android onPause hook pauses the run');
  P.app.androidBack(); P.app.countdown = 0; P.app.pending.push({ k: 'd', x: 800, y: 500, id: 1 }, { k: 'u', x: 800, y: 500, id: 1 });
  setTimeout(() => { P.app.androidPause(); $('#pFinish').click(); }, 400);
  // Espera a la pantalla de resultados (con tope) en vez de un tiempo fijo: con la máquina cargada la partida tarda más.
  const until = (cond, fn, left = 15000) => (cond() || left <= 0 ? fn() : setTimeout(() => until(cond, fn, left - 100), 100));
  setTimeout(() => until(() => scr() === 'results', () => {
    ok(scr() === "results", "finishing shows results");
    $("#rExport").click();
    ok(!$('#rExport').disabled, 'export enabled after a run with input');
    ok(saved.length === 1 && /^popli-classic-\d+\.json$/.test(saved[0][0]), 'export goes through the Android bridge with a safe name');
    const rep = saved.length ? JSON.parse(saved[0][1]) : {}; ok(saved.length > 0 && P.normalizeReplay(rep).mode === 'classic', 'exported JSON is a valid replay');
    P.app.replaySaved(true); ok(/guardada/.test($('#toast').textContent), 'save confirmation toast');
    ok(P.app.androidBack() === true && scr() === 'home', 'back from results returns home');
    ok(errors.length === 0, 'no page errors (' + errors.join(' | ') + ')');
    w.close();
  }), 600);
}, 300);
