// audio.js — procedural WebAudio: engine hum that tracks speed, drift hiss,
// item chimes, rocket whoosh, spin wobble and a finish fanfare. No files.

export function makeAudio() {
  let ctx = null;
  let engine = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    engine.frequency.value = 70;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 620;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engine.connect(filter).connect(engineGain).connect(ctx.destination);
    engine.start();
    return ctx;
  }

  function tone(freq, dur, type = 'sine', gain = 0.16, slideTo = null, delay = 0) {
    if (!ensure() || muted) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume();
    },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      return muted;
    },
    engine(speedRatio, drifting) {
      if (!ctx || muted) return;
      engine.frequency.value = 62 + speedRatio * 175 + (drifting ? 26 : 0);
      engineGain.gain.value = 0.018 + speedRatio * 0.035;
    },
    count(final) {
      tone(final ? 880 : 440, final ? 0.5 : 0.22, 'square', 0.12);
    },
    pickup() {
      tone(660, 0.12, 'triangle', 0.18);
      tone(990, 0.16, 'triangle', 0.18, null, 0.09);
    },
    // A super drift-boost (tier 2) whooshes higher and longer than a mini,
    // so the payout tier is audible without looking at the meter.
    boost(tier = 1) {
      if (tier >= 2) {
        tone(240, 0.6, 'sawtooth', 0.13, 1320);
        tone(480, 0.5, 'triangle', 0.1, 1760, 0.05);
      } else {
        tone(240, 0.42, 'sawtooth', 0.12, 880);
      }
    },
    rocket() {
      tone(1200, 0.5, 'sawtooth', 0.08, 300);
    },
    hit() {
      tone(320, 0.5, 'square', 0.16, 70);
    },
    shieldPop() {
      tone(520, 0.3, 'sine', 0.2, 1180);
    },
    lap() {
      tone(784, 0.16, 'triangle', 0.18);
      tone(1046, 0.24, 'triangle', 0.18, null, 0.14);
    },
    fanfare() {
      [523, 659, 784, 1046, 784, 1046].forEach((f, i) =>
        tone(f, 0.34, 'triangle', 0.2, null, i * 0.16));
    },
  };
}
