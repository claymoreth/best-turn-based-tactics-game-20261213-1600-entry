// audio.js — synthesized choir pad, strikes and chimes. No audio files.
let ctx = null;
let muted = false;
let padStarted = false;

function ensure() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (muted) return;
  const ac = ensure();
  const t = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t); osc.stop(t + dur + 0.05);
}

export function startPad() {
  if (padStarted || muted) return;
  padStarted = true;
  const ac = ensure();
  // A slow minor choir: A2 E3 C4 through a gentle lowpass, breathing gain.
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 720;
  const master = ac.createGain(); master.gain.value = 0.035;
  filter.connect(master).connect(ac.destination);
  for (const freq of [110, 164.8, 261.6, 329.6]) {
    const osc = ac.createOscillator();
    osc.type = 'triangle'; osc.frequency.value = freq;
    const lfo = ac.createOscillator(); lfo.frequency.value = 0.07 + Math.random() * 0.05;
    const lfoGain = ac.createGain(); lfoGain.gain.value = 0.012;
    lfo.connect(lfoGain).connect(master.gain);
    osc.connect(filter); osc.start(); lfo.start();
  }
}

export const sfx = {
  select: () => tone(660, 0.12, 'sine', 0.06),
  move: () => tone(220, 0.18, 'triangle', 0.07, 330),
  strike: () => { tone(180, 0.22, 'sawtooth', 0.1, 60); tone(920, 0.1, 'square', 0.04, 240); },
  miss: () => tone(520, 0.2, 'sine', 0.06, 180),
  crit: () => { tone(1180, 0.3, 'square', 0.07, 300); tone(90, 0.35, 'sawtooth', 0.12, 45); },
  heal: () => { tone(523, 0.5, 'sine', 0.08); tone(784, 0.6, 'sine', 0.07, null, 0.12); },
  shield: () => tone(392, 0.45, 'triangle', 0.09, 587),
  teleport: () => tone(1400, 0.35, 'sine', 0.07, 220),
  death: () => tone(140, 0.8, 'sawtooth', 0.1, 38),
  turn: () => { tone(440, 0.3, 'sine', 0.07); tone(659, 0.4, 'sine', 0.06, null, 0.14); },
  victory: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.8, 'triangle', 0.1, null, i * 0.18)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.9, 'triangle', 0.09, null, i * 0.22)),
};
