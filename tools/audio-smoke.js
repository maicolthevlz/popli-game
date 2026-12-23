// Smoke test de audio y vibración sobre index.html real en jsdom con un Web Audio falso (tools/audio-fake.js).
// Requiere jsdom (npm i --no-save jsdom@24).
const { JSDOM } = require(process.env.JSDOM_PATH || 'jsdom');
const fs = require('fs'), path = require('path'), installAudio = require('./audio-fake');
const root = process.argv[2] || path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/<script src="([^"]+)"><\/script>/g, (m, f) => '<script>' + fs.readFileSync(path.join(root, f), 'utf8') + '</script>');
const noop = new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === 'measureText' ? () => ({ width: 10 }) : k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern' ? () => ({ addColorStop() {} }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : noop, set: () => true, apply: () => noop });
let failed = 0; const ok = (c, m) => { if (!c) { failed++; console.error('FAIL', m); } else console.log('ok', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function page(settings) {
  const stats = { created: {}, liveNodes: 0, connections: 0, disconnected: 0, started: 0, maxPlaying: 0, maxPending: 0, ctxCreated: 0, suspends: 0, resumes: 0, resumeCalls: 0, resumeStack: [], directSets: [], autoEvents: 0, targetCalls: {}, vib: [] }, errors = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://appassets.androidplatform.net/game/index.html',
    beforeParse(w) { w.localStorage.setItem('popli.onboarded', 'true'); if (settings) w.localStorage.setItem('popli.settings', JSON.stringify(settings));
      w.HTMLCanvasElement.prototype.getContext = () => noop; w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
      installAudio(w, stats); w.HTMLElement.prototype.setPointerCapture = function () {};
      Object.defineProperty(w, 'innerWidth', { get: () => 844, configurable: true }); Object.defineProperty(w, 'innerHeight', { get: () => 390, configurable: true });
      w.addEventListener('error', (e) => errors.push(e.message)); } });
  const w = dom.window, $ = (s) => w.document.querySelector(s);
  const tap = (id) => { for (const t of ['pointerdown', 'pointerup']) { const s = w.P.app.toScreen(800, 450), e = new w.MouseEvent(t, { bubbles: true, clientX: s.x, clientY: s.y }); Object.defineProperty(e, 'pointerId', { value: id }); Object.defineProperty(e, 'pointerType', { value: 'touch' }); $('#cv').dispatchEvent(e); } };
  return { w, P: w.P, $, stats, errors, tap };
}
(async () => {
  { const { w, P, $, stats, errors, tap } = page(); await sleep(300); tap(9);
    P.app.start('classic'); P.app.countdown = 0.01; const bot = P.makeBot({ delay: 0.1, err: 0.2, gap: 0.08 }, 3);
    const iv = setInterval(() => { const G = P.app.G; if (G && !G.over) { const r = bot(G); if (r) P.app.pending.push(...r); } }, 16);
    await sleep(2500); $('#btnPause').click(); await sleep(30);
    const started = stats.started; P.audio.pop('glass', 3, 800); P.audio.chain(800); await sleep(20);
    ok(stats.started === started, 'nothing is scheduled while the audio is suspended (paused)');
    $('#pFinish').click(); await sleep(1500); clearInterval(iv);
    ok(w.document.body.dataset.screen === 'results' && stats.ctx.state === 'running', '"Terminar" from pause brings the sound back for the results');
    P.app.androidPause(); await sleep(20); const vib = stats.vib.length;
    $('#rReplay').click(); await sleep(3000);
    ok(stats.ctx.state === 'running', 'watching a replay resumes the sound');
    ok(stats.vib.length === vib, 'a replay does not vibrate the phone');
    ok(errors.length === 0, 'no page errors (' + errors.join(' | ') + ')'); w.close(); }
  { const { w, P, $, stats, tap } = page({ music: 0, sound: 0 }); await sleep(300); tap(1);
    for (let i = 0; i < 4; i++) { P.app.start('classic'); await sleep(40); $('#btnPause').click(); $('#pQuit').click(); await sleep(20); }
    ok(!stats.created.osc, 'with music (and effects) off no music oscillators run (' + (stats.created.osc || 0) + ')'); w.close(); }
  { const { w, P, $, stats, tap } = page(); await sleep(300); tap(1);
    for (let i = 0; i < 3; i++) { P.app.start('classic'); await sleep(40); $('#btnPause').click(); $('#pQuit').click(); await sleep(1400); }
    ok(stats.connections - stats.disconnected <= 4, 'music nodes are disconnected after quitting (' + (stats.connections - stats.disconnected) + ' left)'); w.close(); }
  process.exit(failed ? 1 : 0);
})();
