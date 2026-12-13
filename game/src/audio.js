// Tiny WebAudio sound effects: oscillator blips only, no audio files, no network.
// The context is created lazily on the first user gesture; in headless staging
// (no gesture) every call is a safe no-op.
let ctx = null;
let muted = false;

function ensureCtx() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  } catch {
    return null;
  }
  return ctx;
}

export function unlockAudio() {
  const c = ensureCtx();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}

export function setMuted(v) {
  muted = !!v;
}

function blip(freq, dur, type, vol, slideTo) {
  if (muted) return;
  const c = ensureCtx();
  if (!c) return;
  try {
    const t = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol || 0.05, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t);
    osc.stop(t + dur);
  } catch {
    // Audio is cosmetic; never break the game.
  }
}

export const sfx = {
  select() { blip(660, 0.07, 'triangle', 0.04); },
  move() { blip(330, 0.09, 'sine', 0.05, 520); },
  attack() { blip(180, 0.14, 'sawtooth', 0.06, 90); },
  hit() { blip(120, 0.12, 'square', 0.05, 70); },
  heal() { blip(520, 0.16, 'sine', 0.05, 880); },
  ability() { blip(440, 0.2, 'triangle', 0.06, 990); },
  turn() { blip(392, 0.1, 'triangle', 0.045); blip(523, 0.12, 'triangle', 0.045); },
  win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(f, 0.18, 'triangle', 0.06), i * 110)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => blip(f, 0.2, 'sawtooth', 0.04), i * 130)); },
  error() { blip(140, 0.12, 'square', 0.04); },
};
