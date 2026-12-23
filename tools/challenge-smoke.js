// Smoke test de retos y repeticiones importadas sobre index.html real en jsdom. Requiere jsdom (npm i --no-save jsdom@24).
const { JSDOM } = require(process.env.JSDOM_PATH || 'jsdom');
const fs = require('fs'), path = require('path');
const root = process.argv[2] || path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/<script src="([^"]+)"><\/script>/g, (m, f) => '<script>' + fs.readFileSync(path.join(root, f), 'utf8') + '</script>');
const noop = new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === 'measureText' ? () => ({ width: 10 }) : k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern' ? () => ({ addColorStop() {} }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : noop, set: () => true, apply: () => noop });
let failed = 0; const ok = (c, m) => { if (!c) { failed++; console.error('FAIL', m); } else console.log('ok', m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const errors = [], shared = [];
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://appassets.androidplatform.net/game/index.html',
  beforeParse(w) { w.localStorage.setItem('popli.onboarded', 'true'); w.HTMLCanvasElement.prototype.getContext = () => noop; w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
    w.AudioContext = undefined; w.webkitAudioContext = undefined; w.PopliAndroid = { shareText: (t) => shared.push(t), saveReplay() {} }; w.addEventListener('error', (e) => errors.push(e.message)); } });
const w = dom.window, P = w.P, $ = (s) => w.document.querySelector(s), scr = () => w.document.body.dataset.screen;
async function playOut(ms) { const bot = P.makeBot({ delay: .2, err: .2, gap: .1 }, 7); P.app.countdown = 0; const end = Date.now() + ms;
  while (Date.now() < end) { const G = P.app.G; if (G && !G.over) { const r = bot(G); if (r) P.app.pending.push(...r); } await sleep(16); }
  $('#btnPause').click(); await sleep(10); $('#pFinish').click(); await sleep(1500); }
(async () => {
  await sleep(300);
  P.app.start('classic'); await playOut(1500); const G1 = { seed: P.app.run.seed, score: P.app.run.claimedScore };
  ok(scr() === 'results' && !$('#rChallenge').disabled, 'results offer to challenge someone');
  $('#rChallenge').click(); await sleep(20); const code = $('#chMineCode').value;
  ok(scr() === 'challenge' && /^PPL1-/.test(code), 'the challenge screen shows a code (' + code + ')');
  $('#chShare').click(); ok(shared.length === 1 && shared[0].includes(code), 'Android share gets the code');
  const best = JSON.stringify(P.store.get('best.classic'));
  $('#chCode').value = code.toLowerCase(); $('#chCode').dispatchEvent(new w.Event('input')); await sleep(10);
  ok(!$('#chPlay').disabled && /supera/.test($('#chInfo').textContent), 'a pasted code is understood');
  $('#chPlay').click(); await sleep(20);
  ok(P.app.G.seed === G1.seed && P.app.G.rev === P.ARCADE_REV && P.app.G.challenge, 'accepting plays the same seed with the same rules');
  await playOut(800);
  ok(/Reto/.test($('#rChips').textContent), 'results say how the challenge went');
  ok(JSON.stringify(P.store.get('best.classic')) === best, 'a challenge run does not touch the record');
  $('#rAgain').click(); await sleep(20); ok(P.app.G.seed === G1.seed && P.app.G.challenge, '"Jugar otra vez" repeats the same challenge');
  P.app.countdown = 0; $('#btnPause').click(); $('#pQuit').click(); await sleep(10);
  const old = P.challenge.encode({ mode: 'classic', seed: 5, rules: 0, score: 10 }); P.UI.show('challenge'); $('#chCode').value = old; $('#chCode').dispatchEvent(new w.Event('input'));
  ok(/reglas anteriores/.test($('#chInfo').textContent), 'a code from older rules is flagged'); $('#chPlay').click(); await sleep(20);
  ok(P.app.G.rev === 0, 'and plays with those older rules'); $('#btnPause').click(); $('#pQuit').click();
  $('#chCode').value = 'PPL1-1-ZZ-1-10-XXXX'; $('#chCode').dispatchEvent(new w.Event('input'));
  ok($('#chPlay').disabled && /no válido/.test($('#chInfo').textContent), 'a mistyped code is refused');
  const G = P.createGame({ mode: 'rush', seed: 11, events: false }); const bot = P.makeBot({ delay: .3 }, 2); for (let i = 0; i < 1500 && !G.over; i++) P.step(G, bot(G)); P.endGame(G, 'quit');
  const rep = P.makeReplay(G);
  ok(P.app.openReplayText(JSON.stringify(rep)) && scr() === 'replay' && /comprobada/.test($('#toast').textContent), 'an exported replay opens and is verified');
  $('#btnReplayExit').click(); await sleep(10); ok(scr() === 'challenge', 'leaving it goes back to Retos');
  P.app.openReplayText(JSON.stringify({ ...rep, claimedScore: rep.claimedScore + 5000 }));
  ok(/no coincide|pero reproducida/.test($('#toast').textContent), 'a tampered score is reported'); $('#btnReplayExit').click();
  ok(!P.app.openReplayText('{"hola":1}') && !P.app.openReplayText('x'.repeat(3 * 1024 * 1024)) && !P.app.openReplayText('no es json'), 'invalid, oversized and non-JSON files are refused');
  ok(errors.length === 0, 'no page errors (' + errors.join(' | ') + ')');
  w.close(); process.exit(failed ? 1 : 0);
})();
