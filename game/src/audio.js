// Timberworks sound: every effect is synthesized with Web Audio.
// No audio files, no network — oscillators and filtered noise only.

export function createAudio() {
  const state = { ctx: null, muted: false, noiseBuf: null };

  function ctx() {
    if (!state.ctx) {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return null;
      state.ctx = new AC();
      const len = state.ctx.sampleRate * 0.5;
      state.noiseBuf = state.ctx.createBuffer(1, len, state.ctx.sampleRate);
      const data = state.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (state.ctx.state === 'suspended') void state.ctx.resume();
    return state.ctx;
  }

  function tone(freq, dur, type, vol, slideTo = null, delay = 0) {
    if (state.muted) return;
    const c = ctx();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g).connect(c.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol, filterFreq, delay = 0) {
    if (state.muted) return;
    const c = ctx();
    if (!c || !state.noiseBuf) return;
    const t0 = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = state.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = filterFreq;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(f).connect(g).connect(c.destination);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  return {
    /** Warm the context on a user gesture so later sounds play at once. */
    unlock() {
      ctx();
    },
    toggleMute() {
      state.muted = !state.muted;
      return state.muted;
    },
    get muted() {
      return state.muted;
    },
    /** A soft wooden knock, louder for harder hits. */
    thud(strength) {
      const v = Math.min(0.5, 0.08 + strength / 900);
      tone(140, 0.12, 'sine', v, 60);
      noise(0.08, v * 0.6, 500);
    },
    /** A beam snapping. */
    snap() {
      noise(0.12, 0.35, 2400);
      tone(320, 0.08, 'square', 0.08, 140);
    },
    /** A bomb going off. */
    boom() {
      noise(0.5, 0.6, 900);
      tone(90, 0.5, 'sine', 0.5, 32);
    },
    /** A UI click. */
    click() {
      tone(660, 0.06, 'triangle', 0.12, 520);
    },
    /** A short win arpeggio. */
    win() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.18, null, i * 0.11));
    },
  };
}
