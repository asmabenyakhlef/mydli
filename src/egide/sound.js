// Sound effects, synthesised with the Web Audio API (no audio files, works
// offline). Browsers only allow audio after a user gesture, so the context is
// created on the first click or key press.

let ctx = null;
let master = null;
let ambient = null;
let muted = typeof localStorage !== 'undefined' && localStorage.getItem('egide-muted') === '1';
const listeners = new Set();

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.8;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp).connect(ctx.destination);
  startAmbient();
  return ctx;
}

export function unlock() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume();
}

export const isMuted = () => muted;
export function setMuted(m) {
  muted = m;
  try { localStorage.setItem('egide-muted', m ? '1' : '0'); } catch { /* private mode */ }
  if (master) master.gain.setTargetAtTime(m ? 0 : 0.8, ctx.currentTime, 0.05);
  listeners.forEach((fn) => fn(m));
}
export function onMuteChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

const ready = () => ctx && ctx.state === 'running' && !muted;

// ── building blocks ─────────────────────────────────────────────────────
function noiseBuffer(seconds = 2, brown = false) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
  }
  return buf;
}

function tone({ freq = 440, to, type = 'sine', start = 0, dur = 0.2, vol = 0.2, attack = 0.01, filter }) {
  const t = ctx.currentTime + start;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let node = o.connect(g);
  if (filter) {
    const f = ctx.createBiquadFilter();
    f.type = filter.type || 'lowpass';
    f.frequency.setValueAtTime(filter.freq, t);
    if (filter.to) f.frequency.exponentialRampToValueAtTime(filter.to, t + dur);
    f.Q.value = filter.q ?? 1;
    node = node.connect(f);
  }
  node.connect(master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noise({ start = 0, dur = 0.5, vol = 0.2, type = 'bandpass', freq = 2000, to, q = 1, attack = 0.02, brown = false }) {
  const t = ctx.currentTime + start;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(dur + 0.1, brown);
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t);
  src.stop(t + dur + 0.1);
}

// Gallery room tone + the vault's soft cooling hum, always on (quiet).
function startAmbient() {
  if (ambient) return;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(4, true);
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 420;
  const g = ctx.createGain();
  g.gain.value = 0.05;
  src.connect(f).connect(g).connect(master);
  src.start();

  const hum = ctx.createOscillator();
  hum.frequency.value = 98;
  const hg = ctx.createGain();
  hg.gain.value = 0.012;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.18;
  const lg = ctx.createGain();
  lg.gain.value = 0.006;
  lfo.connect(lg).connect(hg.gain);
  hum.connect(hg).connect(master);
  hum.start();
  lfo.start();
  ambient = { src, hum, lfo };
}

// ── effects ─────────────────────────────────────────────────────────────
export const sfx = {
  // UI
  click() { if (!ready()) return; tone({ freq: 1800, to: 1200, type: 'triangle', dur: 0.06, vol: 0.06 }); },
  hover() { if (!ready()) return; tone({ freq: 2400, type: 'sine', dur: 0.04, vol: 0.025 }); },
  open() { if (!ready()) return; noise({ dur: 0.22, vol: 0.05, type: 'bandpass', freq: 600, to: 2400, q: 0.8 }); tone({ freq: 520, to: 780, type: 'sine', dur: 0.14, vol: 0.04 }); },
  close() { if (!ready()) return; noise({ dur: 0.2, vol: 0.04, type: 'bandpass', freq: 2200, to: 500, q: 0.8 }); tone({ freq: 700, to: 460, type: 'sine', dur: 0.12, vol: 0.035 }); },

  // The sample sinks into the safe: servo whine going down, then a heavy
  // lock thunk and a latch click.
  hide() {
    if (!ready()) return;
    tone({ freq: 340, to: 120, type: 'sawtooth', dur: 1.5, vol: 0.06, attack: 0.08, filter: { freq: 900, to: 300, q: 2 } });
    noise({ dur: 1.5, vol: 0.03, type: 'bandpass', freq: 900, to: 300, q: 3, attack: 0.1 });
    tone({ freq: 70, to: 38, type: 'sine', start: 1.45, dur: 0.5, vol: 0.5, attack: 0.005 });
    noise({ start: 1.45, dur: 0.18, vol: 0.18, type: 'lowpass', freq: 500, attack: 0.003 });
    tone({ freq: 2600, to: 1800, type: 'square', start: 1.7, dur: 0.05, vol: 0.05, attack: 0.002 });
    tone({ freq: 2600, to: 1800, type: 'square', start: 1.78, dur: 0.05, vol: 0.05, attack: 0.002 });
  },
  // ...and comes back up: latch release, servo rising, soft confirmation.
  reveal() {
    if (!ready()) return;
    tone({ freq: 1800, to: 2600, type: 'square', dur: 0.05, vol: 0.05, attack: 0.002 });
    tone({ freq: 120, to: 340, type: 'sawtooth', start: 0.1, dur: 1.4, vol: 0.055, attack: 0.08, filter: { freq: 300, to: 900, q: 2 } });
    tone({ freq: 660, type: 'sine', start: 1.5, dur: 0.25, vol: 0.06 });
    tone({ freq: 990, type: 'sine', start: 1.62, dur: 0.35, vol: 0.05 });
  },
  // Hologram replaces the sample: shimmering rising arpeggio.
  hologramOn() {
    if (!ready()) return;
    [523, 659, 784, 1047, 1319].forEach((f, i) => tone({ freq: f, type: 'triangle', start: i * 0.07, dur: 0.6, vol: 0.04 }));
    noise({ dur: 0.9, vol: 0.02, type: 'highpass', freq: 5000 });
  },
  hologramOff() {
    if (!ready()) return;
    [1319, 1047, 784, 659].forEach((f, i) => tone({ freq: f, type: 'triangle', start: i * 0.06, dur: 0.4, vol: 0.03 }));
  },
  // Nitrogen purge: valve click then a gas hiss.
  purge() {
    if (!ready()) return;
    tone({ freq: 180, type: 'square', dur: 0.04, vol: 0.08, attack: 0.002 });
    noise({ start: 0.05, dur: 2.6, vol: 0.12, type: 'bandpass', freq: 4200, to: 2600, q: 0.7, attack: 0.15 });
  },
  // Observation light switches on.
  lightOn() {
    if (!ready()) return;
    tone({ freq: 140, type: 'square', dur: 0.03, vol: 0.06, attack: 0.002 });
    tone({ freq: 220, to: 440, type: 'sine', start: 0.03, dur: 0.6, vol: 0.03, attack: 0.2 });
  },
  barrier() {
    if (!ready()) return;
    tone({ freq: 90, to: 60, type: 'triangle', dur: 0.4, vol: 0.12 });
    tone({ freq: 880, type: 'sine', start: 0.1, dur: 0.15, vol: 0.04 });
  },
  // Alert levels.
  warning() {
    if (!ready()) return;
    tone({ freq: 784, type: 'sine', dur: 0.35, vol: 0.1 });
    tone({ freq: 587, type: 'sine', start: 0.28, dur: 0.5, vol: 0.1 });
  },
  critical() {
    if (!ready()) return;
    for (let i = 0; i < 3; i++) {
      tone({ freq: 960, type: 'square', start: i * 0.32, dur: 0.16, vol: 0.06, attack: 0.005, filter: { freq: 2400 } });
      tone({ freq: 720, type: 'square', start: i * 0.32 + 0.16, dur: 0.14, vol: 0.06, attack: 0.005, filter: { freq: 2400 } });
    }
  },
  criticalPulse() {
    if (!ready()) return;
    tone({ freq: 960, type: 'square', dur: 0.12, vol: 0.03, filter: { freq: 2000 } });
  },
  resolved() {
    if (!ready()) return;
    [523, 659, 784].forEach((f, i) => tone({ freq: f, type: 'sine', start: i * 0.1, dur: 0.5, vol: 0.07 }));
  },
  // Network.
  offline() {
    if (!ready()) return;
    tone({ freq: 660, to: 110, type: 'sawtooth', dur: 0.9, vol: 0.06, filter: { freq: 1800, to: 200 } });
    noise({ dur: 0.5, vol: 0.05, type: 'highpass', freq: 3000 });
  },
  online() {
    if (!ready()) return;
    tone({ freq: 440, type: 'sine', dur: 0.12, vol: 0.07 });
    tone({ freq: 880, type: 'sine', start: 0.1, dur: 0.3, vol: 0.07 });
  },
  // Demo scenario fired.
  fire() {
    if (!ready()) return;
    noise({ dur: 0.5, vol: 0.08, type: 'bandpass', freq: 300, to: 3000, q: 1.2 });
    tone({ freq: 200, to: 600, type: 'sawtooth', dur: 0.35, vol: 0.04, filter: { freq: 1500 } });
  },
};
