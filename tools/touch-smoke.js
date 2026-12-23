// Smoke test táctil: carga index.html real en jsdom (canvas sin dibujo), envía eventos de puntero y comprueba
// la cuenta atrás, la pausa/continuación, el botón derecho y el teléfono en vertical. Requiere jsdom (npm i --no-save jsdom@24).
const { JSDOM } = require(process.env.JSDOM_PATH || 'jsdom');
const fs = require('fs'), path = require('path');
const root = process.argv[2] || path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/<script src="([^"]+)"><\/script>/g, (m, f) => '<script>' + fs.readFileSync(path.join(root, f), 'utf8') + '</script>');
const noop = new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === 'measureText' ? () => ({ width: 10 }) : k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern' ? () => ({ addColorStop() {} }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : noop, set: () => true, apply: () => noop });
let vw = 844, vh = 390, failed = 0; const errors = [];
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://appassets.androidplatform.net/game/index.html',
  beforeParse(w) { w.localStorage.setItem('popli.onboarded', 'true'); w.HTMLCanvasElement.prototype.getContext = () => noop; w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
    w.AudioContext = undefined; w.webkitAudioContext = undefined; w.HTMLElement.prototype.setPointerCapture = function () {};
    Object.defineProperty(w, 'innerWidth', { get: () => vw, configurable: true }); Object.defineProperty(w, 'innerHeight', { get: () => vh, configurable: true });
    w.addEventListener('error', (e) => errors.push(e.message)); } });
const w = dom.window, P = w.P, $ = (s) => w.document.querySelector(s), cv = $('#cv'), scr = () => w.document.body.dataset.screen;
const ok = (c, m) => { if (!c) { failed++; console.error('FAIL', m); } else console.log('ok', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function pe(type, id, vx, vy, o = {}) { const s = P.app.toScreen(vx, vy), e = new w.MouseEvent(type, { bubbles: true, cancelable: true, clientX: s.x, clientY: s.y, button: o.button || 0 });
  Object.defineProperty(e, 'pointerId', { value: id }); Object.defineProperty(e, 'pointerType', { value: o.type || 'touch' }); cv.dispatchEvent(e); }
(async () => {
  await sleep(300);
  P.app.start('classic'); let G = P.app.G; P.app.countdown = 0.1; pe('pointerdown', 5, 800, 450);
  await sleep(400); pe('pointerup', 5, 800, 450); await sleep(80);
  ok(G.rec.filter((r) => r.id === 5).map((r) => r.t).join('') === 'du', 'a finger that lands during the countdown counts once it ends');
  P.app.start('evolution'); G = P.app.G; P.app.countdown = 0.02; pe('pointerdown', 7, 700, 450); await sleep(150);
  for (let i = 1; i <= 6; i++) { pe('pointermove', 7, 700 + i * 40, 450); await sleep(20); } pe('pointerup', 7, 940, 450); await sleep(80);
  ok(G.rec.filter((r) => r.id === 7).length >= 3, 'an Evolution drag started just before ¡YA! is recorded');
  P.app.countdown = 0; $('#btnPause').click(); $('#pResume').focus(); $('#pResume').click(); await sleep(30);
  ok(scr() === 'game' && w.document.activeElement === cv, 'resume gives keyboard focus back to the arena');
  const n = G.rec.length; pe('pointerdown', 1, 800, 450, { type: 'mouse', button: 2 }); pe('pointerup', 1, 800, 450, { type: 'mouse', button: 2 }); await sleep(60);
  ok(G.rec.length === n, 'a right click does not pop orbs');
  vw = 390; vh = 844; w.dispatchEvent(new w.Event('resize')); await sleep(30);
  ok(scr() === 'pause', 'turning the phone to portrait pauses the run');
  P.app.start('classic'); await sleep(30);
  ok(scr() === 'pause', 'starting a run in portrait waits on the pause screen');
  vw = 844; vh = 390; w.dispatchEvent(new w.Event('resize')); $('#pResume').click(); await sleep(30);
  ok(scr() === 'game', 'back in landscape the run continues');
  ok(errors.length === 0, 'no page errors (' + errors.join(' | ') + ')');
  w.close(); process.exit(failed ? 1 : 0);
})();
