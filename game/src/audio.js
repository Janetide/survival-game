// Sound: tiny WebAudio synth, no audio files. One job: every sound effect the
// game makes. Created lazily on the first user gesture (browsers block audio
// before that); every call is safe when audio is off.
let ctx = null;
let muted = false;

export function ensureAudio() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }

function tone(freq, dur, type, vol, slideTo) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol || 0.12, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur, vol, lowpass) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = lowpass || 1200;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol || 0.15, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t);
}

export function playSfx(name) {
  if (!ctx || muted) return;
  switch (name) {
    case 'chop': noise(0.08, 0.2, 900); tone(180, 0.07, 'triangle', 0.1, 90); break;
    case 'pickup': tone(660, 0.09, 'sine', 0.12, 990); break;
    case 'swing': noise(0.09, 0.08, 2400); break;
    case 'hit': tone(220, 0.1, 'square', 0.1, 110); noise(0.1, 0.14, 700); break;
    case 'hurt': tone(160, 0.25, 'sawtooth', 0.14, 60); break;
    case 'growl': tone(70, 0.5, 'sawtooth', 0.1, 45); tone(93, 0.4, 'sawtooth', 0.06, 60); break;
    case 'build': tone(330, 0.08, 'triangle', 0.12); setTimeout(() => tone(440, 0.1, 'triangle', 0.12), 70); break;
    case 'cook': tone(520, 0.12, 'sine', 0.1, 780); break;
    case 'craft': tone(440, 0.08, 'triangle', 0.1, 660); break;
    case 'win': [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.12), i * 130)); break;
    case 'lose': [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'sine', 0.1), i * 160)); break;
    case 'click': tone(700, 0.05, 'sine', 0.08); break;
    case 'dawn': tone(392, 0.15, 'sine', 0.08, 523); break;
    default: break;
  }
}
