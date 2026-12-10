// Ziam — tiny synthesized sound effects (no files to download).
let ctx = null, out = null, enabled = true;
export const setSfx = (on) => { enabled = on; };

function ac() {
  if (!enabled) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    ctx = new AC({ latencyHint: 'interactive' });
    out = ctx.createDynamicsCompressor(); out.threshold.value = -12; out.ratio.value = 4;
    const g = ctx.createGain(); g.gain.value = 0.55; out.connect(g).connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}
/** True when the browser lets us make sound right now (autoplay rules). */
export function sfxReady() { const c = ac(); return !!c && c.state === 'running'; }
export function unlockSfx() { ac(); }

let noiseBuf = null;
function noise(c) {
  if (noiseBuf) return noiseBuf;
  noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}
function env(g, t, a, peak, hold, rel) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.setValueAtTime(peak, t + a + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + rel);
}
function tone(c, t, freq, { type = 'sine', a = 0.02, peak = 0.2, hold = 0, rel = 1, detune = 0, pan = 0, glideTo } = {}) {
  const o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : null;
  o.type = type; o.frequency.setValueAtTime(freq, t); o.detune.value = detune;
  if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + a + hold + rel);
  env(g, t, a, peak, hold, rel);
  o.connect(g); if (p) { p.pan.value = pan; g.connect(p).connect(out); } else g.connect(out);
  o.start(t); o.stop(t + a + hold + rel + 0.05);
}
function whoosh(c, t, dur, { from = 300, to = 5000, peak = 0.35, q = 0.9, reverse = false } = {}) {
  const s = c.createBufferSource(); s.buffer = noise(c); s.loop = true;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q;
  f.frequency.setValueAtTime(reverse ? to : from, t);
  f.frequency.exponentialRampToValueAtTime(reverse ? from : to, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + dur * 0.75);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.25);
  s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + dur + 0.3);
}

/** Logo appears: soft glassy bloom. */
export function sfxLogo() {
  const c = ac(); if (!c || c.state !== 'running') return;
  const t = c.currentTime + 0.02;
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(c, t + i * 0.035, f, { a: 0.25, peak: 0.07, hold: 0.15, rel: 1.6, detune: i % 2 ? 6 : -6, pan: (i - 1.5) * 0.3 }));
  tone(c, t, 130.81, { a: 0.3, peak: 0.12, hold: 0.2, rel: 1.4 });
}
/** Camera dives into the note: rising air. */
export function sfxDive(dur = 2) {
  const c = ac(); if (!c || c.state !== 'running') return;
  const t = c.currentTime + 0.02;
  whoosh(c, t, dur, { from: 220, to: 6500, peak: 0.28, q: 0.7 });
  tone(c, t, 110, { a: dur * 0.8, peak: 0.08, rel: 0.4, glideTo: 220 });
}
/** Through the note into the light: bright chime. */
export function sfxShine() {
  const c = ac(); if (!c || c.state !== 'running') return;
  const t = c.currentTime + 0.02;
  [1567.98, 2093, 2637, 3135.96].forEach((f, i) => tone(c, t + i * 0.06, f, { a: 0.005, peak: 0.06 - i * 0.01, rel: 1.8 - i * 0.25, pan: i % 2 ? 0.4 : -0.4 }));
  tone(c, t, 783.99, { a: 0.01, peak: 0.08, rel: 2.2 });
}
/** Dive-in button: whoosh into it, then a soft low landing. */
export function sfxEnter(dur = 1.4) {
  const c = ac(); if (!c) return;
  const t = c.currentTime + 0.02;
  whoosh(c, t, dur * 0.9, { from: 400, to: 9000, peak: 0.32, q: 0.6 });
  tone(c, t + dur * 0.85, 92, { a: 0.02, peak: 0.28, rel: 1.1, glideTo: 46 });
  tone(c, t + dur * 0.85, 523.25, { a: 0.01, peak: 0.05, rel: 1.2 });
  tone(c, t + dur * 0.85, 783.99, { a: 0.01, peak: 0.04, rel: 1.2 });
}
