// Synthesised WebAudio blips — no audio files, nothing fetched.
// The context is created lazily on the first user gesture.
let ctx = null;
let muted = false;
export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }
function tone(freq, dur, type = 'sine', gain = 0.08, slide = 0) {
  if (muted) return;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), ctx.currentTime + dur);
    amp.gain.setValueAtTime(gain, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(amp).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  } catch { /* audio is decoration; never break the game for it */ }
}
export const sfx = {
  click: () => tone(660, 0.06, 'triangle', 0.05),
  card: () => tone(440, 0.09, 'triangle', 0.06, 220),
  hit: () => tone(160, 0.14, 'sawtooth', 0.07, -90),
  hurt: () => tone(110, 0.2, 'sawtooth', 0.09, -60),
  gold: () => { tone(880, 0.08, 'sine', 0.06); setTimeout(() => tone(1320, 0.12, 'sine', 0.06), 70); },
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.07), i * 110)),
  lose: () => [392, 311, 233, 155].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.07), i * 140)),
};
