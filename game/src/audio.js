// Procedural WebAudio: engine hum, drift squeal and every sound effect is
// synthesized live — the game ships no audio files.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let driftNode = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      return false;
    }
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    // Two detuned saws through a low-pass make a passable kart engine.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    const sub = ctx.createOscillator();
    sub.type = 'square';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter);
    sub.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(master);
    engineOsc.start();
    sub.start();
    engineOsc._sub = sub;
    engineOsc._filter = filter;
    return true;
  }

  function tone(freq, dur, type = 'sine', vol = 0.22, slideTo = null, delay = 0) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol = 0.18, freq = 1200, delay = 0) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
  }

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    engine(speedPercent, boosting) {
      if (!ctx || !engineOsc) return;
      const freq = 55 + speedPercent * 165 + (boosting ? 35 : 0);
      engineOsc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.06);
      engineOsc._sub.frequency.setTargetAtTime(freq * 0.5, ctx.currentTime, 0.06);
      engineOsc._filter.frequency.setTargetAtTime(500 + speedPercent * 1500, ctx.currentTime, 0.08);
      engineGain.gain.setTargetAtTime(0.028 + speedPercent * 0.05, ctx.currentTime, 0.09);
    },
    engineOff() {
      if (engineGain && ctx) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    },
    drift(on) {
      if (on && !driftNode && ensure()) {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = 880;
        const gain = ctx.createGain();
        gain.gain.value = 0.035;
        osc.connect(gain);
        gain.connect(master);
        osc.start();
        driftNode = { osc, gain };
      } else if (!on && driftNode) {
        driftNode.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
        const node = driftNode;
        setTimeout(() => { try { node.osc.stop(); } catch { /* already stopped */ } }, 140);
        driftNode = null;
      }
    },
    countBeep(go) { tone(go ? 880 : 440, go ? 0.5 : 0.22, 'square', 0.16); },
    pickup() { tone(660, 0.12, 'sine', 0.2); tone(990, 0.16, 'sine', 0.2, null, 0.09); },
    boost() { noise(0.55, 0.22, 700); tone(220, 0.5, 'sawtooth', 0.12, 660); },
    shield() { tone(520, 0.3, 'sine', 0.18, 780); },
    drop() { tone(300, 0.25, 'sine', 0.16, 120); },
    magnet() { tone(440, 0.4, 'triangle', 0.2, 1320); },
    bump() { noise(0.16, 0.3, 300); tone(90, 0.18, 'sine', 0.3, 55); },
    spin() { tone(700, 0.7, 'triangle', 0.2, 140); noise(0.6, 0.14, 1600); },
    lapBell() { tone(1175, 0.35, 'sine', 0.18); tone(1568, 0.4, 'sine', 0.14, null, 0.12); },
    fanfare(won) {
      const notes = won ? [523, 659, 784, 1047, 784, 1047] : [392, 523, 659, 784];
      notes.forEach((f, i) => tone(f, 0.34, 'triangle', 0.22, null, i * 0.16));
    },
  };
}
