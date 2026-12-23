// Smoke test de accesibilidad sobre index.html real en jsdom: foco al cambiar de pantalla, daltonismo,
// movimiento reducido y textos de resultados. Requiere jsdom (npm i --no-save jsdom@24).
const { JSDOM } = require(process.env.JSDOM_PATH || 'jsdom');
const fs = require('fs'), path = require('path');
const root = process.argv[2] || path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const html = read('index.html').replace(/<script src="([^"]+)"><\/script>/g, (m, f) => '<script>' + read(f) + '</script>');
const noop = new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === 'measureText' ? () => ({ width: 10 }) : k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern' ? () => ({ addColorStop() {} }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : noop, set: () => true, apply: () => noop });
let failed = 0; const ok = (c, m) => { if (!c) { failed++; console.error('FAIL', m); } else console.log('ok', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://appassets.androidplatform.net/game/index.html',
  beforeParse(w) { w.localStorage.setItem('popli.onboarded', 'true'); w.localStorage.setItem('popli.settings', JSON.stringify({ colorblind: 1, motion: 0 }));
    w.HTMLCanvasElement.prototype.getContext = () => noop; w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
    w.AudioContext = undefined; w.webkitAudioContext = undefined; w.addEventListener('error', (e) => errors.push(e.message)); } });
const w = dom.window, P = w.P, $ = (s) => w.document.querySelector(s), visible = (el) => !!el.closest('.screen.active');
(async () => {
  await sleep(300);
  $('[data-go="modes"]').click(); await sleep(20);
  ok(visible(w.document.activeElement) && w.document.activeElement.tagName === 'H2', 'opening Modes moves focus to its visible heading');
  $('#modes [data-go="home"]').click(); await sleep(20);
  ok(visible(w.document.activeElement), 'going back to Home keeps focus on a visible element');
  ok(P.COLORS[5].cb === '#e69f00', 'colorblind NARANJA is orange, not sky blue');
  const css = read('style.css');
  ok(/body\.reduce #banner\.on, body\.reduce #countdown\.on \{ animation: none !important; opacity: 1; \}/.test(css), 'reduced motion keeps banners and countdown visible');
  ok(/\.grid2[^}]*minmax\(min\(300px, 100%\)/.test(css), 'result cards fit narrow phones');
  let G; for (let seed = 1; seed < 400 && !G; seed++) { const g = P.createGame({ mode: 'confusion', seed, events: false }); for (let i = 0; i < 3600 && g.rule.kind !== 'word'; i++) P.step(g, []); if (g.rule.kind === 'word') G = g; }
  P.app.start('confusion'); P.app.G.rule = G.rule; P.app.G.events.push({ t: 'rule', rule: G.rule, first: true }); await sleep(60);
  ok(/class="pip/.test($('#hTarget').innerHTML), 'colorblind word rule shows the ink colour symbol');
  $('#btnPause').click(); await sleep(10); $('#pFinish').click(); await sleep(1600);
  ok(w.document.body.dataset.screen === "results" && /Resultado: .* puntos, nota/.test($('#rScore').getAttribute('aria-label') || ''), 'results heading has a readable summary');
  ok(w.document.activeElement === $('#rScore'), 'results move focus to the score summary');
  ok($('#obBody').getAttribute('aria-live') === 'polite', 'tutorial steps are announced');
  ok(errors.length === 0, 'no page errors (' + errors.join(' | ') + ')');
  w.close(); process.exit(failed ? 1 : 0);
})();
