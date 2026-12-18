// Ember Lantern Duel — synthesized sound. Every effect is a short WebAudio
// oscillator envelope; there are no audio files and no network requests.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = !!value; }
export function isMuted() { return muted; }

function ensureCtx() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

// One soft tone with a quick attack and exponential decay.
function tone(freq, dur = 0.12, type = 'sine', gain = 0.12, when = 0) {
  if (muted) return;
  const ac = ensureCtx();
  if (!ac) return;
  if (ac.state === 'suspended') ac.resume();
  const t0 = ac.currentTime + when;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.08); },
  play() { tone(392, 0.1, 'triangle', 0.12); tone(587, 0.14, 'triangle', 0.1, 0.06); },
  hit() { tone(160, 0.12, 'square', 0.1); tone(90, 0.16, 'sine', 0.14, 0.02); },
  heroHit() { tone(110, 0.22, 'sawtooth', 0.12); tone(220, 0.18, 'triangle', 0.1, 0.05); },
  heal() { tone(523, 0.12, 'sine', 0.1); tone(784, 0.18, 'sine', 0.09, 0.07); },
  draw() { tone(880, 0.06, 'sine', 0.06); },
  error() { tone(196, 0.12, 'square', 0.07); },
  turn() { tone(440, 0.09, 'triangle', 0.09); tone(554, 0.11, 'triangle', 0.08, 0.07); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.12, i * 0.11)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.24, 'sine', 0.11, i * 0.13)); },
};
