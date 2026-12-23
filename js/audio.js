/* POPLI audio: síntesis ASMR con Web Audio. Un recetario por material, afinado por combo, paneo espacial por posición.
   Todo se genera en código (osciladores, ruido filtrado y una sala de reverberación hecha con ruido): no hay
   grabaciones de terceros, así que no hay licencias que respetar ni archivos que descargar. */
(function (root) {
  'use strict';
  const P = (root.P = root.P || {});
  let voices=0;const VOICE_CAP=96;
  let ctx = null, master = null, musicBus = null, noiseBuf = null, pad = null, volMul = 1, roomIn = null, wetNow = 0;
  const SCALE = [0, 2, 4, 7, 9];
  const A = (P.audio = {});

  function init() {
    if (ctx || typeof window === 'undefined') return;
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    master = ctx.createGain(); const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6; master.connect(comp); musicBus=ctx.createGain();musicBus.connect(comp); comp.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Sala pequeña y cercana, como un micrófono ASMR: respuesta de ruido que se apaga en 1,2 s, distinta en cada oído.
    try {
      const len = Math.round(ctx.sampleRate * 1.2), ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const b = ir.getChannelData(ch); for (let i = 0; i < len; i++) b[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3) * (i < 90 ? i / 90 : 1); }
      const conv = ctx.createConvolver(), damp = ctx.createBiquadFilter(), back = ctx.createGain(); conv.buffer = ir; damp.type = 'lowpass'; damp.frequency.value = 5200; back.gain.value = 0.42;
      roomIn = ctx.createGain(); roomIn.connect(conv); conv.connect(damp); damp.connect(back); back.connect(master);
    } catch (e) { roomIn = null; }
    A.applyVolume();
  }
  A.resume = function () { init(); if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); };
  // Rampa corta en vez de salto: cambiar el volumen con sonidos sonando no produce chasquidos.
  A.applyVolume = function () {
    if (master) master.gain.setTargetAtTime(P.settings.sound ? P.settings.volume : 0, ctx.currentTime, 0.02);
    if (musicBus) musicBus.gain.setTargetAtTime(P.settings.music ? P.settings.musicVolume : 0, ctx.currentTime, 0.02);
    if (!P.settings.music && pad) A.musicStop();
  };
  function out(pan, v) {
    const g = ctx.createGain(); g.gain.value = v;
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan || 0)) * 0.85; g.connect(p); p.connect(master);g._popliPan=p; } else g.connect(master);
    if (roomIn && wetNow > 0) { const w = ctx.createGain(); w.gain.value = wetNow; g.connect(w); w.connect(roomIn); g._popliSend = w; }
    return g;
  }
  // Con el contexto suspendido (pausa, segundo plano) no se programa nada: si no, todo sonaba de golpe al reanudar.
  const live = () => ctx && ctx.state === 'running';
  function tone(type, f0, f1, dur, v, pan, at, att) {
    if(voices>=VOICE_CAP||!live())return;voices++;
    const t0 = ctx.currentTime + (at || 0), o = ctx.createOscillator(), e = out(pan, 0.0001); o.type = type; o.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    e.gain.setValueAtTime(0.0001, t0); e.gain.linearRampToValueAtTime(v, t0 + (att || 0.004)); e.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(e);o.onended=()=>{o.disconnect();e.disconnect();e._popliPan?.disconnect();e._popliSend?.disconnect();voices=Math.max(0,voices-1);}; o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function noise(dur, ftype, f0, f1, q, v, pan, at, att) {
    if(voices>=VOICE_CAP||!live())return;voices++;
    const t0 = ctx.currentTime + (at || 0), s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), e = out(pan, 0.0001);
    s.buffer = noiseBuf; s.loop = true; f.type = ftype; f.Q.value = q; f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur);
    e.gain.setValueAtTime(0.0001, t0); e.gain.linearRampToValueAtTime(v, t0 + (att || 0.004)); e.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(e);s.onended=()=>{s.disconnect();f.disconnect();e.disconnect();e._popliPan?.disconnect();e._popliSend?.disconnect();voices=Math.max(0,voices-1);}; s.start(t0, Math.random()); s.stop(t0 + dur + 0.05);
  }
  const noteF = (combo, base) => base * Math.pow(2, (SCALE[combo % 5] + 12 * Math.floor(Math.min(combo, 24) / 5)) / 12);

  // Voz con curva de tono (puntos [segundo, Hz]), vibrato opcional, filtro opcional y cortes de volumen (parpadeo).
  function voice(o) {
    if (voices >= VOICE_CAP || !live()) return; voices++;
    const t0 = ctx.currentTime + (o.at || 0), osc = ctx.createOscillator(), e = out(o.pan, 0.0001), nodes = [osc, e]; osc.type = o.type || 'sine';
    o.f.forEach(([t, f], i) => i ? osc.frequency.linearRampToValueAtTime(f, t0 + t) : osc.frequency.setValueAtTime(f, t0 + t));
    let last = osc;
    if (o.filt) { const fl = ctx.createBiquadFilter(); fl.type = o.filt[0]; fl.frequency.value = o.filt[1]; fl.Q.value = o.filt[2] || 0.8; last.connect(fl); last = fl; nodes.push(fl); }
    if (o.vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = o.vib[0]; lg.gain.setValueAtTime(o.vib[1], t0); lg.gain.exponentialRampToValueAtTime(1, t0 + o.dur); l.connect(lg); lg.connect(osc.frequency); l.start(t0); l.stop(t0 + o.dur + 0.05); nodes.push(l, lg); }
    e.gain.setValueAtTime(0.0001, t0); e.gain.linearRampToValueAtTime(o.v, t0 + (o.att || 0.003));
    if (o.cut) o.cut.forEach(([t, k]) => e.gain.setValueAtTime(Math.max(0.0001, o.v * k), t0 + t));
    e.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    last.connect(e); osc.onended = () => { nodes.forEach((n) => n.disconnect()); e._popliPan?.disconnect(); e._popliSend?.disconnect(); voices = Math.max(0, voices - 1); };
    osc.start(t0); osc.stop(t0 + o.dur + 0.05);
  }
  // Cuerpo que resuena: parciales puros con su propia caída (vidrio, loza, metal, gema).
  function modal(base, ratios, durs, vols, pan, at) { ratios.forEach((k, i) => tone('sine', base * k, base * k, durs[i], vols[i], pan, at, 0.0015)); }
  // Burbuja real: el tono sube muy rápido al cerrarse (resonancia de Minnaert).
  function bub(f, v, pan, at, d) { tone('sine', f, f * 2.6, d || 0.055, v, pan, at, 0.002); }
  const rr = (a, b) => a + Math.random() * (b - a);

  // Piezas pequeñas con las que se arman las variaciones.
  const click = (v, p, at, f, q, d) => noise(d || 0.01, 'bandpass', f || 3200, (f || 3200) * 0.85, q || 1.2, v, p, at);
  const thud = (f, v, p, at, d) => tone('sine', f, f * 0.45, d || 0.14, v, p, at, 0.002);
  const tinkle = (n, f, lo, hi, v, p, t0, t1) => { for (let i = 0; i < n; i++) { const k = rr(lo, hi); tone('sine', f * k, f * k, rr(0.05, 0.14), rr(0.5, 1) * v, p + rr(-0.35, 0.35), rr(t0, t1), 0.001); } };
  const crackle = (n, v, p, t0, t1, lo, hi) => { for (let i = 0; i < n; i++) noise(rr(0.004, 0.012), 'bandpass', rr(lo || 1400, hi || 5200), 1200, 2, rr(0.45, 1) * v, p + rr(-0.3, 0.3), rr(t0, t1)); };
  const drops = (n, f, lo, hi, v, p, t0, t1) => { for (let i = 0; i < n; i++) bub(f * rr(lo, hi), rr(0.5, 1) * v, p + rr(-0.3, 0.3), rr(t0, t1), rr(0.03, 0.06)); };
  const wobble = (f, pts, d, v, p, at, type) => voice({ type: type || 'sine', f: pts.map(([t, k]) => [t, f * k]), dur: d, v, pan: p, at, att: 0.006 });

  // Cinco variaciones por material: suenan a lo mismo, pero no a la misma grabación.
  const RECIPES = {
    // Tinta: gota que revienta, gota espesa, sello que golpea el papel, tubo de tinta que se aprieta, lluvia de gotitas.
    tinta: [
      (f, p, v) => { tone('sine', f * 1.15, f * 0.42, 0.11, 0.38 * v, p, 0, 0.002); noise(0.17, 'lowpass', 2800, 260, 1.6, 0.36 * v, p); click(0.22 * v, p, 0, 1500, 2.2, 0.03); for (let i = 0; i < 4; i++) click(rr(0.05, 0.1) * v, p + rr(-0.2, 0.2), rr(0.06, 0.3), rr(1800, 3200), 3, 0.02); bub(f * rr(2.6, 3.4), 0.05 * v, p, rr(0.1, 0.2)); },
      (f, p, v) => { tone('sine', f * 0.85, f * 0.32, 0.15, 0.4 * v, p, 0, 0.003); noise(0.24, 'lowpass', 2000, 180, 2, 0.32 * v, p); bub(f * 2.2, 0.06 * v, p, 0.18); },
      (f, p, v) => { click(0.3 * v, p, 0, 900, 1, 0.04); thud(f * 0.6, 0.3 * v, p, 0, 0.08); noise(0.06, 'highpass', 4000, 6000, 0.8, 0.06 * v, p, 0.03); },
      (f, p, v) => { wobble(f, [[0, 0.9], [0.06, 1.2], [0.14, 0.7], [0.22, 0.5]], 0.24, 0.26 * v, p); noise(0.2, 'lowpass', 1500, 200, 5, 0.2 * v, p); },
      (f, p, v) => { tone('sine', f * 1.05, f * 0.45, 0.08, 0.26 * v, p, 0, 0.002); for (let i = 0; i < 7; i++) click(rr(0.06, 0.13) * v, p + rr(-0.4, 0.4), rr(0.03, 0.38), rr(1600, 3600), 3, 0.015); },
    ],
    // Cristal: canica, copa que canta, hielo que choca, cristal fino que se astilla, carillón.
    glass: [
      (f, p, v) => { noise(0.012, 'highpass', 6500, 9000, 0.8, 0.32 * v, p); modal(f * 2.2, [1, 2.76, 5.4, 8.93], [0.9, 0.55, 0.32, 0.18], [0.13 * v, 0.08 * v, 0.045 * v, 0.03 * v], p); tinkle(6, f, 6, 11, 0.045 * v, p, 0.04, 0.38); },
      (f, p, v) => { click(0.18 * v, p, 0, 7000, 1); modal(f * 3, [1, 2.32, 4.25], [1.4, 0.8, 0.4], [0.12 * v, 0.05 * v, 0.025 * v], p); },
      (f, p, v) => { click(0.26 * v, p, 0, 5200, 1.5); click(0.16 * v, p, 0.055, 5600, 1.5); modal(f * 4, [1, 2.76], [0.25, 0.15], [0.09 * v, 0.04 * v], p); modal(f * 4.3, [1, 2.76], [0.2, 0.12], [0.06 * v, 0.03 * v], p, 0.055); },
      (f, p, v) => { noise(0.25, 'highpass', 3500, 6000, 0.7, 0.12 * v, p); tinkle(10, f, 6, 13, 0.05 * v, p, 0, 0.42); },
      (f, p, v) => { [1, 1.25, 1.5].forEach((k, i) => modal(f * 4 * k, [1, 2.76], [0.6, 0.25], [0.07 * v, 0.02 * v], p + (i - 1) * 0.2, i * 0.07)); click(0.1 * v, p, 0, 7000, 1); },
    ],
    // Gelatina: tiembla, sorbo, doble temblor, cae en un cuenco, se aplasta.
    jelly: [
      (f, p, v) => { wobble(f, [[0, 0.9], [0.05, 1.3], [0.11, 0.62], [0.17, 0.86], [0.3, 0.42]], 0.32, 0.32 * v, p); noise(0.2, 'lowpass', 1300, 170, 7, 0.16 * v, p); noise(0.08, 'bandpass', 600, 1400, 4, 0.08 * v, p, 0.06); },
      (f, p, v) => { noise(0.2, 'bandpass', 300, 1500, 6, 0.18 * v, p); tone('sine', f * 0.7, f * 0.5, 0.18, 0.22 * v, p, 0.02, 0.01); },
      (f, p, v) => { wobble(f, [[0, 1], [0.04, 1.25], [0.09, 0.8], [0.14, 1]], 0.16, 0.24 * v, p); wobble(f * 0.85, [[0, 1], [0.04, 1.2], [0.1, 0.7]], 0.14, 0.18 * v, p, 0.16); noise(0.12, 'lowpass', 1100, 200, 6, 0.1 * v, p); },
      (f, p, v) => { thud(f * 0.8, 0.3 * v, p, 0, 0.16); noise(0.1, 'lowpass', 900, 200, 3, 0.14 * v, p); bub(f * 1.6, 0.06 * v, p, 0.1); },
      (f, p, v) => { voice({ type: 'sine', f: [[0, f * 0.75], [0.25, f * 0.55]], vib: [14, f * 0.1], dur: 0.26, v: 0.26 * v, pan: p, att: 0.008 }); noise(0.18, 'lowpass', 1200, 160, 9, 0.14 * v, p); },
    ],
    // Burbuja: estalla y suelta perlas, una grande, plástico de burbujas, efervescencia, dos burbujas sopladas.
    bubble: [
      (f, p, v) => { bub(f * 1.25, 0.28 * v, p, 0, 0.06); noise(0.018, 'highpass', 7000, 9500, 0.8, 0.2 * v, p); drops(3, f, 2.5, 4.2, 0.09 * v, p, 0.04, 0.16); },
      (f, p, v) => { bub(f * 0.8, 0.32 * v, p, 0, 0.085); noise(0.02, 'highpass', 6000, 9000, 0.8, 0.18 * v, p); },
      (f, p, v) => { for (let i = 0; i < 3; i++) { click(0.24 * v, p + rr(-0.15, 0.15), i * 0.045 + rr(0, 0.01), 2200, 2, 0.008); thud(f * 0.9, 0.08 * v, p, i * 0.045, 0.04); } },
      (f, p, v) => { bub(f * 1.4, 0.16 * v, p, 0, 0.05); drops(8, f, 3, 6, 0.06 * v, p, 0.02, 0.32); noise(0.3, 'highpass', 6000, 8000, 0.7, 0.03 * v, p, 0, 0.03); },
      (f, p, v) => { bub(f * 1.4, 0.24 * v, p, 0, 0.05); bub(f * 2, 0.18 * v, p, 0.09, 0.045); },
    ],
    // Neón: zumba y parpadea, tic con zumbido, chisporroteo, interruptor que enciende, se apaga.
    neon: [
      (f, p, v) => { voice({ type: 'sawtooth', f: [[0, f * 0.5], [0.24, f * 0.5]], filt: ['bandpass', f * 3, 2.5], dur: 0.26, v: 0.22 * v, pan: p, cut: [[0.04, 0.1], [0.06, 1], [0.11, 0.15], [0.13, 0.9], [0.17, 0.05], [0.18, 0.7]] }); tone('sine', f * 4, f * 4, 0.16, 0.15 * v, p, 0.005, 0.001); noise(0.02, 'highpass', 5000, 8000, 1, 0.12 * v, p); },
      (f, p, v) => { tone('sine', f * 4, f * 4, 0.3, 0.14 * v, p, 0, 0.001); voice({ type: 'sawtooth', f: [[0, f * 0.25], [0.3, f * 0.25]], filt: ['lowpass', f * 1.5, 1], dur: 0.32, v: 0.12 * v, pan: p, att: 0.02 }); },
      (f, p, v) => { for (let i = 0; i < 5; i++) noise(0.02, 'bandpass', 5000, 4000, 4, rr(0.08, 0.15) * v, p, i * 0.035 + rr(0, 0.01)); tone('sine', f * 2, f * 2, 0.2, 0.1 * v, p, 0, 0.01); },
      (f, p, v) => { click(0.22 * v, p, 0, 2500, 2, 0.008); tone('sine', f * 2, f * 2, 0.35, 0.16 * v, p, 0.01, 0.06); tone('sine', f * 4, f * 4, 0.3, 0.05 * v, p, 0.01, 0.06); },
      (f, p, v) => { voice({ type: 'sawtooth', f: [[0, f * 2], [0.3, f * 0.5]], filt: ['lowpass', f * 3, 3], dur: 0.32, v: 0.16 * v, pan: p, cut: [[0.1, 0.3], [0.12, 1], [0.2, 0.2], [0.22, 0.7]] }); },
    ],
    // Goma: chirría y rebota, juguete que pita, pelota que bota, goma elástica, globo.
    rubber: [
      (f, p, v) => { wobble(f, [[0, 3], [0.04, 4.3], [0.09, 3.4]], 0.1, 0.1 * v, p); thud(f * 0.75, 0.36 * v, p, 0.02, 0.2); voice({ type: 'sine', f: [[0, f * 0.55], [0.3, f * 0.5]], vib: [17, f * 0.12], dur: 0.3, v: 0.13 * v, pan: p, at: 0.05 }); },
      (f, p, v) => { voice({ type: 'sawtooth', f: [[0, f * 4], [0.05, f * 5.5], [0.12, f * 4.4]], filt: ['bandpass', f * 5, 5], dur: 0.14, v: 0.16 * v, pan: p, att: 0.01 }); thud(f * 0.7, 0.18 * v, p, 0, 0.1); },
      (f, p, v) => { [0, 0.16, 0.27, 0.34].forEach((t, i) => thud(f * (0.7 + i * 0.05), (0.34 - i * 0.08) * v, p, t, 0.1)); },
      (f, p, v) => { voice({ type: 'triangle', f: [[0, f * 1.5], [0.3, f * 1.45]], vib: [22, f * 0.2], dur: 0.32, v: 0.18 * v, pan: p }); click(0.12 * v, p, 0, 1200, 1, 0.02); },
      (f, p, v) => { wobble(f, [[0, 3.2], [0.08, 3.8]], 0.08, 0.08 * v, p); noise(0.08, 'lowpass', 2400, 400, 1, 0.3 * v, p, 0.08); thud(f * 0.6, 0.2 * v, p, 0.08, 0.12); },
    ],
    // Agua: gota y burbujas, gota en un estanque, salpicadura, glup, goteo de cueva.
    water: [
      (f, p, v) => { bub(f * 1.5, 0.26 * v, p, 0, 0.05); noise(0.22, 'bandpass', 2600, 850, 1.3, 0.14 * v, p, 0.01); tone('sine', f * 0.6, f * 0.95, 0.1, 0.1 * v, p, 0.06); drops(4, f, 1.8, 3.6, 0.1 * v, p, 0.05, 0.28); },
      (f, p, v) => { bub(f * 2, 0.28 * v, p, 0, 0.04); bub(f * 2.6, 0.1 * v, p, 0.12, 0.035); },
      (f, p, v) => { noise(0.3, 'bandpass', 3000, 800, 1.2, 0.18 * v, p); drops(5, f, 1.5, 3, 0.09 * v, p, 0.03, 0.3); },
      (f, p, v) => { [0.7, 0.6, 0.5].forEach((k, i) => tone('sine', f * k, f * k * 1.3, 0.08, 0.2 * v, p, i * 0.075, 0.004)); noise(0.2, 'lowpass', 800, 200, 3, 0.08 * v, p); },
      (f, p, v) => { bub(f * 1.8, 0.3 * v, p, 0, 0.05); bub(f * 1.8, 0.08 * v, p + 0.2, 0.26, 0.05); },
    ],
    // Cerámica: loza que se parte, taza que tintinea, azulejo que cruje, plato que se apoya, porcelana que canta.
    ceramic: [
      (f, p, v) => { click(0.38 * v, p, 0, 3600, 1); modal(f * 1.8, [1, 1.62, 2.41, 3.2], [0.18, 0.12, 0.08, 0.05], [0.2 * v, 0.11 * v, 0.07 * v, 0.04 * v], p); for (let i = 0; i < 5; i++) { const at = rr(0.05, 0.32); click(rr(0.06, 0.13) * v, p + rr(-0.35, 0.35), at, rr(2800, 6000), 5, 0.012); tone('sine', f * rr(3.5, 6), f * 4, 0.05, 0.035 * v, p, at, 0.001); } },
      (f, p, v) => { click(0.2 * v, p, 0, 4500, 1.5); modal(f * 2.4, [1, 2.1, 3.4], [0.35, 0.2, 0.1], [0.14 * v, 0.06 * v, 0.03 * v], p); },
      (f, p, v) => { click(0.3 * v, p, 0, 3000, 1); noise(0.08, 'highpass', 2500, 4000, 1, 0.12 * v, p, 0.01); crackle(4, 0.1 * v, p, 0.03, 0.2, 2500, 6000); },
      (f, p, v) => { thud(f * 0.6, 0.26 * v, p, 0, 0.1); modal(f * 1.4, [1, 1.62], [0.14, 0.08], [0.12 * v, 0.05 * v], p, 0.005); },
      (f, p, v) => { click(0.14 * v, p, 0, 5000, 1); modal(f * 3, [1, 2.4], [0.5, 0.25], [0.11 * v, 0.04 * v], p); },
    ],
    // Magma: bocanada y crepitar, siseo de vapor, roca que cruje, burbuja de lava, brasas de chimenea.
    magma: [
      (f, p, v) => { noise(0.32, 'lowpass', 900, 90, 1, 0.32 * v, p); tone('sine', f * 0.32, f * 0.18, 0.45, 0.24 * v, p, 0, 0.01); noise(0.5, 'highpass', 5200, 3000, 0.7, 0.06 * v, p, 0, 0.08); crackle(11, 0.26 * v, p, 0, 0.48); },
      (f, p, v) => { noise(0.6, 'highpass', 4500, 2500, 0.6, 0.09 * v, p, 0, 0.05); crackle(4, 0.18 * v, p, 0.05, 0.5); thud(f * 0.35, 0.16 * v, p, 0, 0.2); },
      (f, p, v) => { thud(f * 0.4, 0.34 * v, p, 0, 0.18); noise(0.12, 'lowpass', 1500, 300, 1, 0.2 * v, p); crackle(9, 0.22 * v, p, 0, 0.15, 1200, 4000); },
      (f, p, v) => { tone('sine', f * 0.4, f * 0.9, 0.15, 0.3 * v, p, 0, 0.01); noise(0.2, 'lowpass', 700, 120, 4, 0.18 * v, p); crackle(3, 0.16 * v, p, 0.1, 0.35); },
      (f, p, v) => { crackle(14, 0.18 * v, p, 0, 0.6, 1000, 4500); noise(0.6, 'lowpass', 300, 80, 1, 0.12 * v, p, 0, 0.05); },
    ],
    // Metal: cromo y mercurio, campanita, moneda que gira, gota de mercurio, diapasón.
    metal: [
      (f, p, v) => { noise(0.01, 'highpass', 4000, 7000, 1, 0.2 * v, p); modal(f * 1.5, [1, 1.006, 2, 2.76, 3.9, 5.4], [1.1, 1.0, 0.8, 0.6, 0.4, 0.25], [0.09 * v, 0.07 * v, 0.07 * v, 0.05 * v, 0.03 * v, 0.02 * v], p); voice({ type: 'sine', f: [[0, f * 1.25], [0.16, f * 0.75]], vib: [11, f * 0.08], dur: 0.18, v: 0.13 * v, pan: p, at: 0.01 }); },
      (f, p, v) => { click(0.12 * v, p, 0, 6000, 1); modal(f * 2.5, [1, 2.0, 3.0, 4.2], [1.4, 0.9, 0.5, 0.3], [0.11 * v, 0.05 * v, 0.03 * v, 0.02 * v], p); },
      (f, p, v) => { [0, 0.09, 0.16, 0.21, 0.245, 0.27].forEach((t, i) => { click((0.16 - i * 0.02) * v, p, t, 6500, 2, 0.006); modal(f * 4, [1, 2.76], [0.12, 0.06], [(0.06 - i * 0.008) * v, 0.02 * v], p, t); }); },
      (f, p, v) => { voice({ type: 'sine', f: [[0, f * 1.1], [0.22, f * 0.7]], vib: [9, f * 0.1], dur: 0.24, v: 0.2 * v, pan: p, filt: ['lowpass', f * 3, 2] }); modal(f * 1.5, [1, 2.76], [0.5, 0.3], [0.04 * v, 0.02 * v], p); },
      (f, p, v) => { click(0.1 * v, p, 0, 3000, 1); tone('sine', f * 2, f * 2, 1.6, 0.13 * v, p, 0, 0.002); tone('sine', f * 4, f * 4, 0.25, 0.04 * v, p, 0, 0.002); },
    ],
    // Galaxia: aire y campanillas, barrido brillante, pulso lejano, polvo de estrellas, acorde cósmico.
    galaxy: [
      (f, p, v) => { noise(0.7, 'bandpass', 500, 4200, 0.7, 0.07 * v, p, 0, 0.12); for (let i = 0; i < 5; i++) { const k = 4 * Math.pow(2, SCALE[(i * 2) % 5] / 12 + (i > 2 ? 1 : 0)); tone('sine', f * k, f * k, 0.9, 0.04 * v, p + (i - 2) * 0.15, 0.03 + i * 0.07, 0.01); } tone('sine', f * 0.5, f * 0.35, 0.55, 0.12 * v, p, 0, 0.04); },
      (f, p, v) => { noise(0.8, 'bandpass', 2000, 8000, 1, 0.06 * v, p, 0, 0.2); tone('sine', f * 4, f * 4, 0.8, 0.05 * v, p, 0.1, 0.02); tone('sine', f * 6, f * 6, 0.6, 0.03 * v, p, 0.25, 0.02); },
      (f, p, v) => { tone('sine', f * 0.4, f * 0.38, 0.8, 0.18 * v, p, 0, 0.1); tone('sine', f * 5, f * 5, 0.7, 0.03 * v, p, 0.15, 0.03); },
      (f, p, v) => { tinkle(7, f, 6, 12, 0.035 * v, p, 0, 0.6); noise(0.5, 'highpass', 6000, 9000, 0.7, 0.03 * v, p, 0, 0.1); },
      (f, p, v) => { [1, 1.26, 1.5, 2].forEach((k, i) => tone('triangle', f * 2 * k, f * 2 * k, 0.9, 0.045 * v, p + (i - 1.5) * 0.15, i * 0.03, 0.05)); },
    ],
    // Energía: chispazo, láser, estática, carga, chasquido.
    energy: [
      (f, p, v) => { voice({ type: 'square', f: [[0, f], [0.1, f * 8]], filt: ['lowpass', 4200, 1], dur: 0.11, v: 0.06 * v, pan: p }); for (let i = 0; i < 6; i++) noise(0.02, 'bandpass', rr(2500, 5500), 1500, 3, rr(0.08, 0.15) * v, p, i * 0.028 + rr(0, 0.01)); thud(f * 0.6, 0.25 * v, p, 0.02, 0.22); },
      (f, p, v) => { voice({ type: 'square', f: [[0, f * 6], [0.12, f]], filt: ['lowpass', 3500, 2], dur: 0.13, v: 0.07 * v, pan: p }); thud(f * 0.5, 0.14 * v, p, 0.08, 0.12); },
      (f, p, v) => { crackle(12, 0.16 * v, p, 0, 0.22, 2500, 7000); thud(f * 0.55, 0.2 * v, p, 0, 0.16); },
      (f, p, v) => { voice({ type: 'sine', f: [[0, f], [0.22, f * 4]], dur: 0.24, v: 0.12 * v, pan: p, att: 0.05 }); click(0.2 * v, p, 0.22, 4000, 1.5); },
      (f, p, v) => { click(0.3 * v, p, 0, 3500, 1.2, 0.006); noise(0.05, 'highpass', 5000, 8000, 1, 0.14 * v, p); tone('sine', f * 2, f * 0.6, 0.1, 0.14 * v, p, 0, 0.002); },
    ],
    // Diamante: tic y brillo, cristal que suena largo, cascada de purpurina, dos gemas que chocan, arpa.
    diamond: [
      (f, p, v) => { noise(0.008, 'highpass', 8000, 10000, 0.8, 0.24 * v, p); modal(f * 6, [1, 2.0, 3.01, 4.2], [0.9, 0.7, 0.5, 0.35], [0.1 * v, 0.06 * v, 0.04 * v, 0.025 * v], p); tinkle(6, f, 14, 22, 0.03 * v, p, 0.03, 0.45); },
      (f, p, v) => { click(0.2 * v, p, 0, 8000, 1); modal(f * 7, [1, 2.0], [1.3, 0.6], [0.1 * v, 0.03 * v], p); },
      (f, p, v) => { for (let i = 0; i < 10; i++) { const k = 20 - i * 1.1; tone('sine', f * k, f * k, 0.09, 0.03 * v, p + rr(-0.4, 0.4), i * 0.045, 0.001); } },
      (f, p, v) => { click(0.22 * v, p, 0, 7500, 2); click(0.16 * v, p, 0.07, 8000, 2); modal(f * 6.5, [1, 2.0], [0.35, 0.2], [0.07 * v, 0.03 * v], p); },
      (f, p, v) => { [1, 1.125, 1.25, 1.5, 2].forEach((k, i) => tone('sine', f * 4 * k, f * 4 * k, 0.6, 0.05 * v, p + (i - 2) * 0.12, i * 0.05, 0.003)); },
    ],
  };
  // Nivel de cada variación, medido renderizando cada una: así ninguna salta por encima de las demás.
  const LEVEL = { tinta: [0.83, 0.92, 1.21, 1.26, 1.43], glass: [0.93, 1.15, 1.03, 1.2, 1.0], jelly: [0.94, 1.07, 0.66, 1.18, 1.25], bubble: [1.06, 0.8, 1.41, 1.48, 0.78], neon: [1.01, 1.32, 2.2, 0.74, 0.6], rubber: [0.79, 1.88, 0.55, 1.84, 0.55], water: [0.83, 1.14, 1.25, 0.67, 1.28], ceramic: [0.92, 1.3, 1.72, 1.16, 1.88], magma: [0.82, 1.06, 0.98, 1.07, 1.59], metal: [0.86, 1.25, 1.07, 1.48, 1.28], galaxy: [0.99, 1.34, 0.74, 1.72, 0.99], energy: [1.01, 1.03, 1.69, 0.98, 1.26], diamond: [1.12, 1.48, 2.2, 1.69, 1.09] };
  const lastVar = {};
  // Elige otra variación distinta de la anterior de ese material.
  function variant(id) { const n = RECIPES[id].length, k = ((lastVar[id] ?? -1) + 1 + Math.floor(Math.random() * (n - 1))) % n; lastVar[id] = k; return k; }
  A.variants = (id) => (RECIPES[id] || []).length;
  // Cuánta sala lleva cada material: el vidrio y las gemas suenan en el aire, la goma y la tinta quedan secas y cerca.
  const WET = { tinta: 0.12, glass: 0.35, jelly: 0.12, bubble: 0.25, neon: 0.2, rubber: 0.08, water: 0.3, ceramic: 0.2, magma: 0.18, metal: 0.4, galaxy: 0.6, energy: 0.22, diamond: 0.45 };

  A.pop = function (mat, combo, x, type, chain, opts) {
    if (!ctx || !P.settings.sound) return; const pan = (x / P.W) * 2 - 1;
    // Afinado por combo y con ±4 % de azar, para que cien pops seguidos no suenen a la misma grabación.
    // Tamaño: una bolita grande suena un poco más grave y más llena; una pequeña, más aguda y fina (acotado a ±12 %).
    const size = opts && opts.r ? Math.max(0.88, Math.min(1.12, Math.pow(50 / opts.r, 0.25))) : 1;
    const f = noteF(combo || 0, 300) * rr(0.96, 1.04) * size, v = (chain ? 0.45 : 1) * (opts && opts.r ? Math.max(0.85, Math.min(1.1, opts.r / 50)) : 1) * (opts && opts.gain || 1), id = type === 'diamond' ? 'diamond' : RECIPES[mat] ? mat : 'tinta';
    wetNow = WET[id] || 0; try { const k = opts && Number.isInteger(opts.variant) ? opts.variant % RECIPES[id].length : variant(id); RECIPES[id][k](f, pan, v * ((LEVEL[id] || [])[k] || 1)); if (opts && opts.special) accent(opts.special, f, pan, v); } finally { wetNow = 0; }
    if (!chain) duckMusic();
    if (type === 'golden') { tone('sine', 1318, 1318, 0.5, 0.12, pan); tone('sine', 1760, 1760, 0.5, 0.1, pan, 0.07); }
    if (type === 'splitter') { for (let i = 0; i < 3; i++) tone('sine', f * 3, f * 4, 0.06, 0.07, pan, i * 0.04); }
  };
  // Capa de las variantes especiales (feel.js): muy por debajo del sonido del material, solo le da un matiz.
  function accent(kind, f, p, v) {
    if (kind === 'air') noise(0.32, 'bandpass', 900, 2600, 0.7, 0.05 * v, p, 0.02, 0.04);
    else if (kind === 'shimmer') tinkle(3, f * 3, 0.95, 1.6, 0.035 * v, p, 0.03, 0.16);
    else if (kind === 'chime') { const n = f * 2; tone('sine', n, n, 0.7, 0.04 * v, p, 0.05, 0.004); tone('sine', n * 1.5, n * 1.5, 0.55, 0.025 * v, p, 0.11, 0.004); }
    else if (kind === 'sub') tone('sine', Math.max(70, f * 0.35), Math.max(45, f * 0.2), 0.2, 0.09 * v, p, 0, 0.004);
  }
  // Golpe entre bolitas o contra el borde en el modo libre: un toque corto con el timbre del material, más fuerte cuanto más rápido.
  let knockN = 0, knockT = 0;
  A.knock = function (mat, x, k) {
    if (!ctx || !P.settings.sound || !live()) return; const t = ctx.currentTime; if (t - knockT > 0.1) { knockT = t; knockN = 0; } if (++knockN > 2) return; // como mucho 2 golpes cada 100 ms
    const p = (x / P.W) * 2 - 1, v = Math.min(1, k) * 0.12; wetNow = (WET[mat] || 0.1) * 0.6;
    try {
      if (mat === 'glass' || mat === 'diamond') tone('sine', rr(1900, 2600), rr(1900, 2600), 0.09, v * 0.5, p, 0, 0.001);
      else if (mat === 'metal') modal(rr(520, 700), [1, 2.76, 5.4], [0.25, 0.14, 0.07], [v * 0.4, v * 0.15, v * 0.06], p);
      else if (mat === 'ceramic') click(v * 0.9, p, 0, 2400, 3, 0.02);
      else if (mat === 'jelly' || mat === 'bubble' || mat === 'water') bub(rr(260, 420), v * 0.5, p, 0, 0.06);
      else if (mat === 'rubber') thud(rr(150, 190), v * 0.8, p, 0, 0.08);
      else click(v * 0.7, p, 0, 1400, 1.6, 0.018);
    } finally { wetNow = 0; }
  };
  A.fuse = function (x, big) { if (!ctx || !P.settings.sound) return; const p = (x / P.W) * 2 - 1; wetNow = 0.25; try { wobble(big ? 180 : 240, [[0, 1], [0.12, 1.35], [0.3, 0.9]], 0.36, 0.1, p); bub(big ? 300 : 380, 0.06, p, 0.05, 0.08); } finally { wetNow = 0; } };
  // Ninja: "fssh" de humo al irse y un toque seco de madera al aparecer. Eco: la misma nota, más lejos. Tragona: un "glup" corto.
  A.puff = function (x, arrive) { if (!ctx || !P.settings.sound) return; const p = (x / P.W) * 2 - 1; wetNow = 0.3; try { if (arrive) { tone('triangle', 820, 620, 0.05, 0.08, p, 0, 0.002); noise(0.12, 'bandpass', 1800, 900, 1.2, 0.05, p); } else { noise(0.32, 'bandpass', 2400, 600, 0.9, 0.11, p, 0, 0.01); tone('sine', 300, 140, 0.18, 0.04, p); } } finally { wetNow = 0; } };
  A.echo = function (x) { if (!ctx || !P.settings.sound) return; const p = (x / P.W) * 2 - 1; wetNow = 0.6; try { modal(784, [1, 2.01], [0.5, 0.25], [0.035, 0.012], p); } finally { wetNow = 0; } };
  A.gulp = function (x, n) { if (!ctx || !P.settings.sound) return; tone('sine', 260 - n * 20, 120 - n * 10, 0.12, 0.09, (x / P.W) * 2 - 1, 0, 0.004); };
  A.squeeze = function (x, k) { if (!ctx || !P.settings.sound) return; tone('sine', 160 + k * 220, 170 + k * 240, 0.06, 0.035, (x / P.W) * 2 - 1, 0, 0.01); };
  // Interfaz: pocos sonidos y suaves. Solo en acciones con significado (comprar, desbloquear, estrellas, récord).
  A.ui = function (kind, step) {
    if (!ctx || !P.settings.sound) return; wetNow = 0.2;
    try {
      if (kind === 'buy') { tone('sine', 987.77, 987.77, 0.08, 0.06, 0, 0, 0.003); tone('sine', 1479.98, 1479.98, 0.3, 0.06, 0, 0.06, 0.003); }
      else if (kind === 'deny') { tone('triangle', 320, 260, 0.12, 0.05, 0); }
      else if (kind === 'unlock') [0, 4, 7, 12].forEach((n, i) => tone('sine', 659.25 * Math.pow(2, n / 12), 659.25 * Math.pow(2, n / 12), 0.5, 0.05, 0, i * 0.07, 0.004));
      else if (kind === 'star') { modal(1046.5 * Math.pow(2, [0, 4, 7][Math.min(2, step | 0)] / 12), [1, 2.01], [0.5, 0.3], [0.06, 0.02], 0); } // do, mi, sol: la tercera estrella resuelve
      else if (kind === 'record') [0, 4, 7, 12, 16].forEach((n, i) => tone('triangle', 523.25 * Math.pow(2, n / 12), 523.25 * Math.pow(2, n / 12), 0.6, 0.05, 0, i * 0.08, 0.004));
    } finally { wetNow = 0; }
  };
  // Sonidos de los poderes: suaves y reconocibles, con algo de sala.
  A.power = function (kind, x) {
    if (!ctx || !P.settings.sound) return; const p = (x / P.W) * 2 - 1; wetNow = 0.3;
    try {
      if (kind === 'bolt') { crackle(8, 0.16, p, 0, 0.18, 2500, 6500); [1, 1.25, 1.5, 2].forEach((k, i) => tone('sine', 660 * k, 660 * k, 0.5, 0.06, p, 0.04 + i * 0.05, 0.003)); thud(140, 0.22, p, 0, 0.2); }
      else if (kind === 'clock') { [0, 0.24, 0.48].forEach((t, i) => click(0.16, p, t, i % 2 ? 2400 : 3000, 4, 0.008)); voice({ type: 'sine', f: [[0, 520], [0.7, 260]], dur: 0.75, v: 0.08, pan: p, att: 0.05 }); }
      else if (kind === 'rainbow') { [0, 2, 4, 7, 9, 12].forEach((n, i) => tone('sine', 523.25 * Math.pow(2, n / 12), 523.25 * Math.pow(2, n / 12), 0.55, 0.05, p + (i - 2.5) * 0.12, i * 0.045, 0.004)); }
      else if (kind === 'shield') { modal(330, [1, 2, 3.01], [0.9, 0.5, 0.3], [0.1, 0.04, 0.02], p); tone('sine', 165, 165, 0.6, 0.08, p, 0, 0.05); }
      else if (kind === 'shieldUse') { thud(220, 0.2, p, 0, 0.12); modal(440, [1, 2.76], [0.35, 0.2], [0.06, 0.02], p, 0.02); }
      else if (kind === 'coin') { tone('sine', 987.77, 987.77, 0.09, 0.07, p, 0, 0.003); tone('sine', 1318.5, 1318.5, 0.35, 0.07, p, 0.07, 0.003); click(0.06, p, 0, 6000, 2, 0.006); }
    } finally { wetNow = 0; }
  };
  A.fusion=function(kind,level,x){if(!ctx||!P.settings.sound)return;const p=x/P.W*2-1,f=kind==='singularity'||kind==='vortex'?175:kind==='steam'||kind==='nova'?300:435;const chord=level===2?[0,4,7,12]:[0,7,12];chord.forEach((n,i)=>tone(kind==='unstable'?'sawtooth':'triangle',f*2**(n/12),f*2**((n+2)/12),.24+i*.04,.085,p,i*.048,.018));noise(.16,'bandpass',kind==='steam'?700:2800,900,1.5,.08,p);};
  A.reaction=function(kind,n,x){if(!ctx||!P.settings.sound)return;const p=x/P.W*2-1; tone('sine',kind==='vortex'?95:140,35,.38,.22,p);for(let i=0;i<Math.min(6,2+n);i++)tone('sine',noteF(i*2,380),noteF(i*2,520),.18,.08,p,i*.035);noise(.24,'bandpass',1200,350,1.4,.12,p);};
  A.crack = function (x, hp) { if (!ctx || !P.settings.sound) return; const p = (x / P.W) * 2 - 1; noise(0.07, 'highpass', 2000 + hp * 700, 5000, 1.4, 0.3, p); tone('sine', 900 + hp * 300, 500, 0.08, 0.12, p); };
  A.wrong = function (x) { if (!ctx || !P.settings.sound) return; const p = (x / P.W) * 2 - 1; tone('sawtooth', 180, 95, 0.16, 0.14, p); tone('sine', 120, 70, 0.2, 0.18, p); };
  A.bomb = function (x) { if (!ctx || !P.settings.sound) return; const p = (x / P.W) * 2 - 1; tone('sine', 110, 28, 0.55, 0.55, p); noise(0.5, 'lowpass', 1800, 80, 1, 0.5, p); tone('sawtooth', 70, 35, 0.4, 0.12, p); };
  A.miss = function () { if (!ctx || !P.settings.sound) return; tone('sine', 260, 140, 0.18, 0.1, 0); };
  A.whiff = function (x) { if (!ctx || !P.settings.sound) return; noise(0.04, 'bandpass', 900, 500, 1, 0.04, (x / P.W) * 2 - 1); };
  A.mutate = function (x) { if (!ctx || !P.settings.sound) return; const p = (x / P.W) * 2 - 1; tone('triangle', 500, 900, 0.1, 0.08, p); };
  A.arc = function (x) { if (!ctx || !P.settings.sound) return; const p = (x / P.W) * 2 - 1; noise(0.09, 'bandpass', 5000, 2500, 3, 0.1, p); tone('sawtooth', 1400, 500, 0.07, 0.05, p); };
  A.chain = function (x, combo) { if (!ctx || !P.settings.sound) return; const p = (x / P.W) * 2 - 1; tone('sine', 90, 40, 0.5, 0.4, p); noise(0.4, 'bandpass', 600, 5000, 0.8, 0.22, p); for (let i = 0; i < 5; i++) tone('sine', noteF(i * 2, 520), noteF(i * 2, 520), 0.25, 0.08, p, 0.05 + i * 0.05); };
  A.combo = function (combo) { if (!ctx || !P.settings.sound) return; const n = Math.min(4, combo / 10); for (let i = 0; i < 3 + n; i++) tone('triangle', noteF(i * 2, 440), noteF(i * 2, 440), 0.3, 0.09, 0, i * 0.055); };
  A.rule = function () { if (!ctx || !P.settings.sound) return; tone('sine', 520, 520, 0.12, 0.1, 0); tone('sine', 780, 780, 0.2, 0.1, 0, 0.1); };
  A.tick = function (urgent) { if (!ctx || !P.settings.sound) return; tone('sine', urgent ? 1200 : 800, urgent ? 1200 : 800, 0.05, 0.07, 0); };
  A.life = function (gain) { if (!ctx || !P.settings.sound) return; if (gain) { tone('sine', 660, 990, 0.25, 0.14, 0); } else { tone('sawtooth', 220, 60, 0.4, 0.18, 0); } };
  A.click = function () { if (!ctx || !P.settings.sound) return; tone('sine', 700, 500, 0.05, 0.07, 0); };
  A.hover = function () { if (!ctx || !P.settings.sound) return; tone('sine', 1100, 1100, 0.025, 0.025, 0); };
  A.linkTap = function (x, col) { if (!ctx || !P.settings.sound) return; tone('triangle', 700 + col * 90, 700 + col * 90, 0.12, 0.1, (x / P.W) * 2 - 1); };
  A.hold = function (x) { if (!ctx || !P.settings.sound) return; tone('sine', 300, 600, 0.25, 0.08, (x / P.W) * 2 - 1); };
  A.over = function () { if (!ctx || !P.settings.sound) return; for (let i = 0; i < 4; i++) tone('triangle', 520 * Math.pow(2, [0, 4, 7, 12][i] / 12), 520 * Math.pow(2, [0, 4, 7, 12][i] / 12), 0.8, 0.1, 0, i * 0.11); };
  A.beat = function (n) {
    if (!ctx || !P.settings.sound) return; if (n % 2 === 1) { tone('sine', 130, 42, 0.2, 0.28, 0); } noise(0.04, 'highpass', 7000, 9000, 1, n % 2 === 0 ? 0.1 : 0.05, 0);
  };
  A.golden = function () { if (!ctx || !P.settings.sound) return; for (let i = 0; i < 4; i++) tone('sine', 880 * Math.pow(2, [0, 4, 7, 12][i] / 12), 880 * Math.pow(2, [0, 4, 7, 12][i] / 12), 0.45, 0.07, 0, i * 0.06); };

  // Música ambiente ASMR: un colchón cálido que cambia de acorde muy despacio y notas sueltas de caja de música,
  // con eco. Va filtrada por debajo de ~1 kHz y se agacha un instante en cada pop, para no tapar los sonidos.
  // Cinco ambientes. Cada uno tiene su progresión (graves del colchón), su escala para las notas sueltas,
  // su instrumento y su calma (segundos entre notas).
  const MOODS = [
    { id: 'papel', name: 'Papel', timbre: 'box', gap: [1.6, 4.2], every: 16, scale: [220, 277.18, 329.63, 369.99, 440, 554.37, 659.26],
      chords: [[110, 164.81, 220, 277.18], [92.5, 138.59, 185, 220], [73.42, 146.83, 185, 220], [82.41, 123.47, 164.81, 246.94]] },
    { id: 'lluvia', name: 'Lluvia', timbre: 'piano', gap: [2.2, 4.6], every: 18, scale: [293.66, 349.23, 392, 440, 523.25, 587.33],
      chords: [[73.42, 146.83, 174.61, 220], [58.27, 116.54, 146.83, 220], [87.31, 130.81, 174.61, 220], [65.41, 130.81, 164.81, 196]] },
    { id: 'jardin', name: 'Jardín', timbre: 'kalimba', gap: [0.9, 2.3], every: 12, scale: [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33],
      chords: [[65.41, 130.81, 196, 261.63], [98, 146.83, 196, 246.94], [110, 164.81, 220, 261.63], [87.31, 130.81, 174.61, 220]] },
    { id: 'noche', name: 'Noche', timbre: 'harp', gap: [2.8, 5.6], every: 20, scale: [329.63, 369.99, 415.3, 493.88, 554.37, 659.26],
      chords: [[82.41, 123.47, 155.56, 207.65], [69.3, 138.59, 164.81, 207.65], [110, 138.59, 164.81, 207.65], [61.74, 123.47, 185, 246.94]] },
    { id: 'marea', name: 'Marea', timbre: 'box', gap: [2.4, 5], every: 24, scale: [349.23, 392, 440, 523.25, 587.33],
      chords: [[87.31, 130.81, 174.61, 220], [73.42, 146.83, 174.61, 220], [58.27, 116.54, 174.61, 233.08], [65.41, 130.81, 164.81, 196]] },
  ];
  A.MOODS = MOODS.map((m, i) => ({ i, id: m.id, name: m.name }));
  A.moodAllowed = () => true; // la tienda decide qué ambientes están comprados
  function pickMood(want) {
    if (Number.isInteger(want) && MOODS[want]) return want;
    const fixed = P.settings.musicMood; if (Number.isInteger(fixed) && fixed >= 0 && MOODS[fixed] && A.moodAllowed(fixed)) return fixed;
    const ok = MOODS.map((_, i) => i).filter((i) => A.moodAllowed(i)); return ok.length ? ok[Math.floor(Math.random() * ok.length)] : 0;
  }
  // Instrumentos: caja de música, piano de fieltro, kalimba y arpa de copas (entra despacio).
  function pluck(m, f, v, at) {
    if (!live()) return; const t0 = ctx.currentTime + at, g = ctx.createGain(), a = ctx.createOscillator(), b = ctx.createOscillator(), gb = ctx.createGain(), tb = m.mood.timbre;
    a.type = tb === 'piano' ? 'triangle' : 'sine'; b.type = 'sine'; a.frequency.value = f;
    b.frequency.value = tb === 'kalimba' ? f * 5.4 : f * 2.005; gb.gain.value = tb === 'kalimba' ? 0.14 : tb === 'piano' ? 0.08 : tb === 'harp' ? 0.05 : 0.18;
    const att = tb === 'harp' ? 0.32 : tb === 'kalimba' ? 0.004 : tb === 'piano' ? 0.012 : 0.025, dec = tb === 'kalimba' ? 1.8 : tb === 'harp' ? 2.6 : tb === 'piano' ? 2.3 : 2.8;
    if (tb === 'kalimba') { gb.gain.setValueAtTime(0.14, t0); gb.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.25); }
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(v, t0 + att); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dec);
    a.connect(g); b.connect(gb); gb.connect(g); g.connect(m.bells); m.live.add(a);
    a.onended = () => { a.disconnect(); b.disconnect(); gb.disconnect(); g.disconnect(); m.live.delete(a); };
    a.start(t0); b.start(t0); a.stop(t0 + dec + 0.1); b.stop(t0 + dec + 0.1);
  }
  function bellNotes(m) { const ch = m.mood.chords[m.chord], up = ch.map((f) => f * 2).concat(ch.map((f) => f * 4)).filter((f) => f >= 200 && f <= 700); return m.mood.scale.concat(up); }
  function musicStep() {
    const m = pad; if (!m) return;
    if (live()) {
      const now = ctx.currentTime;
      if (now >= m.nextChord) { m.chord = (m.chord + 1) % m.mood.chords.length; m.mood.chords[m.chord].forEach((f, i) => m.oscs[i].frequency.setTargetAtTime(f, now, 1.8)); m.nextChord = now + m.mood.every; }
      if (now >= m.nextBell) {
        const set = bellNotes(m), f = set[Math.floor(Math.random() * set.length)], g = m.mood.gap;
        pluck(m, f, 0.08 + Math.random() * 0.04, 0.05);
        if (Math.random() < 0.35) pluck(m, set[Math.floor(Math.random() * set.length)], 0.055, 0.05 + 0.22 + Math.random() * 0.2);
        m.nextBell = now + g[0] + Math.random() * (g[1] - g[0]);
      }
    }
    m.timer = setTimeout(musicStep, 250);
  }
  A.musicStart = function (want) { slowMul = 1;
    if (!ctx || pad || !P.settings.music) return; const moodI = pickMood(want), mood = MOODS[moodI];
    const out = ctx.createGain(), lp = ctx.createBiquadFilter(), duck = ctx.createGain(), bells = ctx.createGain(), blp = ctx.createBiquadFilter(), nodes = [out, lp, duck, bells, blp];
    lp.type = 'lowpass'; lp.frequency.value = 560; lp.Q.value = 0.5; out.gain.value = 0; bells.gain.value = 1; blp.type = 'lowpass'; blp.frequency.value = 1400;
    lp.connect(out); bells.connect(blp); blp.connect(out); out.connect(duck); duck.connect(musicBus);
    if (typeof ctx.createDelay === 'function') { // eco suave de las campanitas
      const dl = ctx.createDelay(1), fb = ctx.createGain(), dlp = ctx.createBiquadFilter(); dl.delayTime.value = 0.43; fb.gain.value = 0.32; dlp.type = 'lowpass'; dlp.frequency.value = 1100;
      blp.connect(dl); dl.connect(dlp); dlp.connect(fb); fb.connect(dl); dlp.connect(out); nodes.push(dl, fb, dlp);
    }
    const oscs = mood.chords[0].map((f, i) => { const o = ctx.createOscillator(); o.type = i % 2 ? 'triangle' : 'sine'; o.frequency.value = f; o.detune.value = (i - 1.5) * 5; const g = ctx.createGain(); g.gain.value = i === 3 ? 0.12 : 0.22; o.connect(g); g.connect(lp); o.start(); o._g = g; return o; });
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 110; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
    pad = { out, lp, duck, bells, nodes, oscs, lfo, lg, mood, moodI, chord: 0, nextChord: ctx.currentTime + mood.every, nextBell: ctx.currentTime + 1.2, live: new Set(), timer: 0 };
    out.gain.linearRampToValueAtTime(0.045, ctx.currentTime + 3);
    musicStep();
  };
  A.currentMood = () => (pad ? pad.moodI : -1);
  // Se agacha un momento para dejar oír el pop y vuelve despacio.
  function duckMusic() { if (!pad || !live()) return; const t = ctx.currentTime; pad.duck.gain.cancelScheduledValues(t); pad.duck.gain.setTargetAtTime(0.55, t, 0.015); pad.duck.gain.setTargetAtTime(1, t + 0.09, 0.4); }
  A.suspend = function(){if(ctx&&ctx.state==='running')ctx.suspend().catch(()=>{});};
  // Con el combo se abre un poco, pero nunca por encima de ~1,1 kHz: los agudos son de los sonidos del juego.
  let lastK = 0.25, slowMul = 1;
  A.musicIntensity = function (k) { lastK = k; if (pad) { pad.lp.frequency.setTargetAtTime((560 + k * 520) * slowMul, ctx.currentTime, 0.6); pad.out.gain.setTargetAtTime(0.045 + k * 0.015, ctx.currentTime, 0.6); } };
  // Cámara lenta: la música se oscurece un poco (filtro más cerrado) mientras dura; k = 1 normal, 0.5 media velocidad.
  A.slowmo = function (k) { const m = 0.55 + 0.45 * Math.max(0, Math.min(1, (k - 0.5) / 0.5)); if (Math.abs(m - slowMul) < 0.02) return; slowMul = m; if (pad) pad.lp.frequency.setTargetAtTime((560 + lastK * 520) * slowMul, ctx.currentTime, 0.25); };
  A.musicStop = function () {
    if (!pad) return; const p = pad; pad = null; clearTimeout(p.timer); p.out.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
    setTimeout(() => {
      p.oscs.forEach((o) => { try { o.stop(); } catch (e) {} o.disconnect(); o._g.disconnect(); });
      p.live.forEach((o) => { try { o.stop(); } catch (e) {} });
      try { p.lfo.stop(); } catch (e) {} p.lfo.disconnect(); p.lg.disconnect(); p.nodes.forEach((n) => n.disconnect());
    }, 1200);
  };
  A.vibrate = function (ms) { if (P.settings.haptic && typeof navigator !== 'undefined' && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) {} };
})(typeof window !== 'undefined' ? window : globalThis);
