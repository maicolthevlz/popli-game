// Web Audio falso para tools/audio-smoke.js: el reloj avanza en tiempo real y se congela en suspensión; registra nodos, conexiones y vibraciones.
module.exports = function install(w, stats) {
  const now = () => w.performance.now() / 1000;
  class Param { constructor(v, owner, name) { this._v = v; this.ev = []; this.owner = owner; this.name = name; }
    get value() { return this._v; } set value(v) { stats.directSets.push({ node: this.owner.kind, name: this.name, v, t: stats.ctx && stats.ctx.currentTime }); this._v = v; }
    setValueAtTime(v, t) { this.ev.push(['set', v, t]); stats.autoEvents++; } linearRampToValueAtTime(v, t) { this.ev.push(['lin', v, t]); stats.autoEvents++; }
    exponentialRampToValueAtTime(v, t) { this.ev.push(['exp', v, t]); stats.autoEvents++; } setTargetAtTime(v, t, c) { this.ev.push(['tgt', v, t, c]); stats.autoEvents++; stats.targetCalls[this.owner.kind + '.' + this.name] = (stats.targetCalls[this.owner.kind + '.' + this.name] || 0) + 1; }
    cancelScheduledValues() {} }
  class Node { constructor(ctx, kind) { this.ctx = ctx; this.kind = kind; this.outs = new Set(); stats.created[kind] = (stats.created[kind] || 0) + 1; stats.liveNodes++; }
    connect(n) { this.outs.add(n); stats.connections++; return n; } disconnect() { if (this.outs.size) stats.disconnected++; this.outs.clear(); } }
  class Src extends Node { constructor(ctx, kind) { super(ctx, kind); this.startT = null; this.stopT = null; this.onended = null; }
    start(t) { this.startT = t || this.ctx.currentTime; this.ctx._srcs.add(this); stats.started++; }
    stop(t) { this.stopT = t == null ? this.ctx.currentTime : t; } }
  class Ctx { constructor() { stats.ctxCreated++; stats.ctx = this; this.state = 'running'; this._base = now(); this._frozen = 0; this._srcs = new Set(); this.sampleRate = 44100; this.destination = new Node(this, 'dest');
      this._iv = w.setInterval(() => this._tick(), 10); }
    get currentTime() { return this.state === 'running' ? now() - this._base : this._frozen; }
    _tick() { const t = this.currentTime; let playing = 0; for (const s of this._srcs) { if (s.startT <= t && (s.stopT == null || s.stopT > t)) playing++;
        if (s.stopT != null && s.stopT <= t) { this._srcs.delete(s); if (this.state === 'running' && s.onended) s.onended(); } }
      stats.maxPlaying = Math.max(stats.maxPlaying, playing); stats.maxPending = Math.max(stats.maxPending, this._srcs.size);
      // count sources whose start time is in the past but that are audible simultaneously in a 20ms window (burst on resume)
      }
    suspend() { if (this.state === 'running') { this._frozen = this.currentTime; this.state = 'suspended'; stats.suspends++; } return Promise.resolve(); }
    resume() { stats.resumeCalls++; if (this.state === 'suspended') { this._base = now() - this._frozen; this.state = 'running'; stats.resumes++; stats.resumeStack.push(new Error().stack.split('\n').slice(2, 5).join('|')); } return Promise.resolve(); }
    createGain() { const n = new Node(this, 'gain'); n.gain = new Param(1, n, 'gain'); return n; }
    createDynamicsCompressor() { const n = new Node(this, 'comp'); n.threshold = new Param(0, n, 'thr'); n.ratio = new Param(1, n, 'ratio'); return n; }
    createStereoPanner() { const n = new Node(this, 'pan'); n.pan = new Param(0, n, 'pan'); return n; }
    createBiquadFilter() { const n = new Node(this, 'biquad'); n.frequency = new Param(350, n, 'freq'); n.Q = new Param(1, n, 'Q'); return n; }
    createOscillator() { const n = new Src(this, 'osc'); n.frequency = new Param(440, n, 'freq'); n.detune = new Param(0, n, 'detune'); return n; }
    createBufferSource() { const n = new Src(this, 'buf'); n.playbackRate = new Param(1, n, 'rate'); return n; }
    createBuffer(c, l, r) { return { getChannelData: () => new Float32Array(l) }; } }
  w.AudioContext = Ctx; w.webkitAudioContext = undefined;
  w.navigator.vibrate = (p) => { stats.vib.push({ t: w.performance.now(), p, scr: w.document.body.dataset.screen }); return true; };
};
