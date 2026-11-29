// audio.js — synthesized sound for Timberworks. No audio files, no CDN:
// every effect is an oscillator or filtered noise through the Web Audio
// API, started only after the first user gesture. Mute with M or the
// on-screen button; the choice survives reload in localStorage.

export const AudioSys = (() => {
  let ctx = null, master = null, musicBus = null, sfxBus = null, noiseBuf = null;
  let muted = false;
  try { muted = localStorage.getItem('timberworks-muted') === '1'; } catch (_) {}
  let seed = 0x9e3779b9;
  function rnd() {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9;
      master.connect(ctx.destination);
      musicBus = ctx.createGain(); musicBus.gain.value = 0.22; musicBus.connect(master);
      sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
      const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = rnd() * 2 - 1;
      noiseBuf = buf;
    } catch (_) { ctx = null; }
    return ctx;
  }
  function unlock() {
    const c = ensure(); if (!c) return;
    if (c.state === 'suspended') c.resume().catch(() => {});
  }
  function setMuted(m) {
    muted = !!m;
    try { localStorage.setItem('timberworks-muted', muted ? '1' : '0'); } catch (_) {}
    if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.02);
  }
  return {
    ensure, unlock,
    toggleMute() { setMuted(!muted); return muted; },
    isMuted() { return muted; },
    get ctx() { return ctx; },
    get musicBus() { return musicBus; },
    get sfxBus() { return sfxBus; },
    get noiseBuf() { return noiseBuf; },
    rnd,
  };
})();

function tone(opts) {
  const c = AudioSys.ensure(); if (!c) return;
  const t0 = c.currentTime + (opts.at || 0);
  const osc = c.createOscillator(), g = c.createGain();
  osc.type = opts.type || 'sine';
  osc.frequency.setValueAtTime(Math.max(1, opts.freq || 440), t0);
  if (opts.freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(1, opts.freqEnd), t0 + (opts.dur || 0.15));
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(opts.vol || 0.3, t0 + 0.003);
  g.gain.setTargetAtTime(0.0001, t0 + 0.003, (opts.dur || 0.15) / 4);
  let head = osc;
  if (opts.lp) {
    const f = c.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(opts.lp, t0);
    if (opts.lpEnd) f.frequency.exponentialRampToValueAtTime(opts.lpEnd, t0 + (opts.dur || 0.15));
    osc.connect(f); head = f;
  }
  head.connect(g); g.connect(opts.bus || AudioSys.sfxBus);
  osc.start(t0); osc.stop(t0 + (opts.dur || 0.15) + 0.05);
}

function noiseHit(opts) {
  const c = AudioSys.ensure(); if (!c || !AudioSys.noiseBuf) return;
  const t0 = c.currentTime + (opts.at || 0);
  const src = c.createBufferSource(); src.buffer = AudioSys.noiseBuf; src.loop = true;
  const f = c.createBiquadFilter(); f.type = opts.filter || 'lowpass'; f.Q.value = opts.q || 1;
  f.frequency.setValueAtTime(opts.freq || 1200, t0);
  if (opts.freqEnd) f.frequency.exponentialRampToValueAtTime(Math.max(10, opts.freqEnd), t0 + (opts.dur || 0.2));
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(opts.vol || 0.4, t0 + 0.003);
  g.gain.setTargetAtTime(0.0001, t0 + 0.003, (opts.dur || 0.2) / 4);
  src.connect(f); f.connect(g); g.connect(opts.bus || AudioSys.sfxBus);
  src.start(t0); src.stop(t0 + (opts.dur || 0.2) + 0.05);
}

function note(freq, at, dur, type, vol) {
  tone({ type: type || 'square', freq, at, dur, vol: vol || 0.2 });
}

const lastPlay = {};
function playOnce(key, fn, ms) {
  const now = performance.now();
  if (lastPlay[key] && now - lastPlay[key] < (ms || 40)) return;
  lastPlay[key] = now;
  fn();
}

export const SFX = {
  click() { playOnce('click', () => {
    noiseHit({ dur: 0.008, vol: 0.3, filter: 'bandpass', freq: 3500, q: 3 });
    tone({ type: 'sine', freq: 1900, freqEnd: 900, dur: 0.05, vol: 0.2 });
  }); },
  place() { playOnce('place', () => {
    tone({ type: 'triangle', freq: 320, freqEnd: 180, dur: 0.09, vol: 0.35 });
    noiseHit({ dur: 0.05, vol: 0.25, freq: 1400 });
  }); },
  snap() { playOnce('snap', () => {
    tone({ type: 'square', freq: 660, dur: 0.06, vol: 0.2 });
    tone({ type: 'square', freq: 880, at: 0.05, dur: 0.08, vol: 0.18 });
  }); },
  creak() { playOnce('creak', () => {
    tone({ type: 'sawtooth', freq: 140, freqEnd: 90, dur: 0.25, vol: 0.12, lp: 600 });
  }, 300); },
  crack() { playOnce('crack', () => {
    noiseHit({ dur: 0.1, vol: 0.5, freq: 2200, freqEnd: 400 });
    tone({ type: 'sine', freq: 180, freqEnd: 60, dur: 0.15, vol: 0.4 });
  }); },
  thud(strength) { playOnce('thud', () => {
    const v = Math.min(0.55, 0.2 + (strength || 0) * 0.03);
    tone({ type: 'sine', freq: 130, freqEnd: 55, dur: 0.1, vol: v });
    noiseHit({ dur: 0.08, vol: 0.25, freq: 900 });
  }, 90); },
  explosion() { playOnce('boom', () => {
    noiseHit({ dur: 0.06, vol: 0.5, filter: 'highpass', freq: 2000 });
    noiseHit({ dur: 0.9, vol: 0.6, freq: 1100, freqEnd: 140 });
    tone({ type: 'sine', freq: 110, freqEnd: 36, dur: 0.7, vol: 0.55 });
  }, 200); },
  win() {
    [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.11, 0.22, 'square', 0.22));
    note(1319, 0.44, 0.5, 'square', 0.22);
    tone({ type: 'sine', freq: 2093, at: 0.44, dur: 0.5, vol: 0.1 });
  },
  lose() {
    [392, 370, 349, 311].forEach((f, i) => note(f, i * 0.16, 0.25, 'triangle', 0.22));
  },
};

// A quiet 16-step loop: pentatonic lead over a root bass, kick and hat.
// Starts only after the first gesture; switches mood on win/lose.
export const Music = (() => {
  let timer = null, step = 0, nextTime = 0, current = null;
  const BPM = 112, STEPS = 16, SPB = 60 / BPM / 4;
  const N = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const TRACKS = {
    calm: {
      lead: [72, null, null, null, 76, null, null, null, 79, null, null, null, 76, null, 74, null],
      bass: [48, null, null, null, null, null, null, null, 53, null, null, null, null, null, null, null],
      hat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      kick: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    },
    build: {
      lead: [72, null, 76, null, 79, null, 76, null, 81, null, 79, 76, 74, 76, null, null],
      bass: [48, null, null, 48, null, null, 53, null, 45, null, null, 45, null, null, 50, null],
      hat: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
      kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
    },
  };
  function scheduleStep(s, t) {
    const tr = TRACKS[current]; if (!tr) return;
    const at = Math.max(0, t - AudioSys.ctx.currentTime);
    if (tr.lead[s] != null) tone({ type: 'square', freq: N(tr.lead[s]), at, dur: SPB * 0.9, vol: 0.09, bus: AudioSys.musicBus });
    if (tr.bass[s] != null) tone({ type: 'triangle', freq: N(tr.bass[s]), at, dur: SPB * 1.8, vol: 0.16, bus: AudioSys.musicBus });
    if (tr.hat[s]) noiseHit({ at, dur: 0.03, vol: 0.04, filter: 'highpass', freq: 6000, bus: AudioSys.musicBus });
    if (tr.kick[s]) tone({ type: 'sine', freq: 120, freqEnd: 45, at, dur: 0.12, vol: 0.2, bus: AudioSys.musicBus });
  }
  function tick() {
    const c = AudioSys.ctx; if (!c) return;
    while (nextTime < c.currentTime + 0.1) {
      scheduleStep(step, nextTime);
      nextTime += SPB; step = (step + 1) % STEPS;
    }
  }
  return {
    start(name) {
      const c = AudioSys.ensure(); if (!c) return;
      if (timer) clearInterval(timer);
      current = TRACKS[name] ? name : 'calm';
      step = 0; nextTime = c.currentTime + 0.05;
      timer = setInterval(tick, 25);
    },
    stop() { if (timer) { clearInterval(timer); timer = null; } current = null; },
    get current() { return current; },
  };
})();
