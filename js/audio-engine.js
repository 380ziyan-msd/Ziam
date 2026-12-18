// Ziam audio engine — Web Audio graph with EQ, bass, treble, clear sound, lo-fi,
// stereo width, 8D, reverb, pitch shift, speed, normalizer and a safety limiter.

export const EQ_FREQS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

export const EQ_PRESETS = {
  Flat:        [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  'Bass Boost':[7, 6, 4.5, 2, 0, 0, 0, 0, 0, 0],
  'Bass Reducer':[-6, -5, -3.5, -2, 0, 0, 0, 0, 0, 0],
  Vocal:       [-2, -2, -1, 1.5, 3.5, 4, 3.5, 2, 0.5, 0],
  Pop:         [-1, 1, 3, 4, 3, 0, -1, -1, 1, 2],
  Rock:        [5, 4, 3, 1, -1, -1, 1, 3, 4, 5],
  'Hip-Hop':   [6, 5, 2, 3, -1, -1, 1, 0, 2, 3],
  Electronic:  [5, 4, 1, 0, -2, 2, 1, 1, 4, 5],
  Acoustic:    [4, 4, 3, 1, 2, 2, 3, 3, 3, 2],
  Classical:   [4, 3, 3, 2, -1, -1, 0, 2, 3, 4],
  Jazz:        [3, 2, 1, 2, -1, -1, 0, 1, 2, 3],
  'Late Night':[3, 2, 1, 0, -1, 0, 1, 1, -1, -2],
  'Treble Boost':[0, 0, 0, 0, 0, 1, 2.5, 4, 5, 6],
};

export const DEFAULT_SOUND = {
  enabled: true,
  eq: [...EQ_PRESETS.Flat],
  eqPreset: 'Flat',
  preamp: 0,        // dB
  bass: 0,          // dB
  treble: 0,        // dB
  clear: false,
  normalize: false,
  reverb: 0,        // 0..1 mix
  room: 2.2,        // seconds
  speed: 1,         // 0.5..2
  pitch: 0,         // semitones -12..12
  linkPitch: false, // nightcore style (speed changes pitch)
  width: 1,         // 0 mono .. 2 extra wide
  eightD: 0,        // 0..1 depth
  eightDRate: 0.15, // Hz
  lofi: false,
  volume: 0.85,
  headphones: false, // headphone mode unlocks the options below
  subBass: 0,        // dB, deep sub-bass (headphones)
  spatial: 0,        // 0..1 binaural spatial audio (headphones)
  quality: 'high',   // low | normal | high | extra | lossless
  boost: 1,          // loudness boost 1..3 (100%–300%)
  karaoke: 0,        // 0..1 vocal removal
};

/** Audio quality levels, from lowest to highest. */
export const QUALITY = [
  { id: 'low',      name: 'Data Saver', rate: 22050, desc: '22 kHz processing · smallest data use' },
  { id: 'normal',   name: 'Normal',     rate: 44100, desc: '44.1 kHz · CD rate' },
  { id: 'high',     name: 'High',       rate: 48000, desc: '48 kHz · studio rate' },
  { id: 'extra',    name: 'Extra High', rate: 96000, desc: '96 kHz hi-res processing' },
  { id: 'lossless', name: 'Lossless',   rate: 0,     desc: 'Native device rate, no resampling, transparent limiter' },
];

export const HP_PRESETS = {
  'Bass Head':      { headphones: true, subBass: 16, bass: 14, spatial: 0.2, eightD: 0, boost: 1.4 },
  'Spatial Concert':{ headphones: true, spatial: 0.85, reverb: 0.3, room: 3.4, subBass: 3, eightD: 0 },
  '8D Immersive':   { headphones: true, eightD: 1, eightDRate: 0.1, spatial: 0.4, reverb: 0.22, room: 2.6, subBass: 4 },
  'Cinema':         { headphones: true, spatial: 0.65, subBass: 8, width: 1.4, reverb: 0.18, room: 2.2, eightD: 0 },
};

export const FX_PRESETS = {
  'Studio':           { eqPreset: 'Flat', bass: 0, treble: 0, reverb: 0, speed: 1, pitch: 0, linkPitch: false, width: 1, eightD: 0, lofi: false, clear: false },
  'Bass Boost':       { eqPreset: 'Bass Boost', bass: 12, reverb: 0 },
  'Concert Hall':     { reverb: 0.45, room: 4.2, width: 1.4, eqPreset: 'Classical' },
  'Slowed + Reverb':  { speed: 0.82, linkPitch: true, pitch: 0, reverb: 0.5, room: 3.8, bass: 3 },
  'Nightcore':        { speed: 1.25, linkPitch: true, pitch: 0, eqPreset: 'Pop', reverb: 0.05 },
  '8D Audio':         { eightD: 1, eightDRate: 0.12, reverb: 0.25, room: 2.6, width: 1.2 },
  'Lo-Fi':            { lofi: true, reverb: 0.2, room: 1.8, bass: 3, treble: -4, speed: 0.95, linkPitch: true },
  'Vocal Clarity':    { eqPreset: 'Vocal', clear: true, bass: -1 },
  'Club':             { eqPreset: 'Electronic', bass: 5, width: 1.5, reverb: 0.12, room: 1.4 },
  'Karaoke Key -2':   { pitch: -2, linkPitch: false, speed: 1 },
};

const dbToGain = (db) => Math.pow(10, db / 20);

export class AudioEngine extends EventTarget {
  constructor() {
    super();
    this.el = this._makeEl(true);
    // Fallback element for streams that refuse CORS (plays without effects)
    this.raw = this._makeEl(false);
    this.active = this.el;
    this.ctx = null;
    this.s = { ...DEFAULT_SOUND, eq: [...DEFAULT_SOUND.eq] };
  }

  _makeEl(cors) {
    const a = new Audio();
    if (cors) a.crossOrigin = 'anonymous';
    a.preload = 'auto';
    a.setAttribute('playsinline', '');
    for (const ev of ['play', 'pause', 'ended', 'timeupdate', 'loadedmetadata', 'waiting', 'playing', 'error']) {
      a.addEventListener(ev, () => { if (a === this.active) this.dispatchEvent(new Event(ev)); });
    }
    return a;
  }

  /** Change processing quality; rebuilds the audio graph and resumes where it was. */
  async setQuality(q) {
    this.s.quality = q;
    if (!this.ctx) return;
    const wasActive = this.active === this.el, src = this.el.src, time = this.el.currentTime, playing = wasActive && !this.el.paused;
    this.el.pause();
    try { this.lfo?.stop(); this.orbOscs?.forEach((o) => o.stop()); await this.ctx.close(); } catch {}
    const old = this.el;
    this.el = this._makeEl(true);
    if (wasActive) this.active = this.el;
    old.removeAttribute('src'); old.load();
    this.ctx = null; this._initP = null; this.master = null; this._hpOn = undefined;
    await this.init();
    if (src) {
      this.el.src = src;
      this.apply({});
      await new Promise((r) => { this.el.addEventListener('loadedmetadata', r, { once: true }); setTimeout(r, 3000); });
      try { this.el.currentTime = time; } catch {}
      if (playing) this.el.play().catch(() => {});
    }
  }

  get fxAvailable() { return !!this.ctx && this.active === this.el; }

  init() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return (this._initP ||= this._init());
  }

  async _init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const q = QUALITY.find((x) => x.id === this.s.quality) || QUALITY[2];
    let ctx;
    try { ctx = new AC(q.rate ? { latencyHint: 'playback', sampleRate: q.rate } : { latencyHint: 'playback' }); }
    catch { ctx = new AC({ latencyHint: 'playback' }); }
    this.ctx = ctx;
    this.ctx.resume().catch(() => {});
    this.src = ctx.createMediaElementSource(this.el);

    // pitch shifter (AudioWorklet; needs https or localhost)
    this.pitchNode = null;
    try {
      if (ctx.audioWorklet) {
        await ctx.audioWorklet.addModule(new URL('./pitch-worklet.js', import.meta.url));
        this.pitchNode = new AudioWorkletNode(ctx, 'ziam-pitch', { outputChannelCount: [2] });
      }
    } catch (e) { console.warn('Pitch worklet unavailable', e); }

    this.pre = ctx.createGain();
    this.eqNodes = EQ_FREQS.map((f, i) => {
      const b = ctx.createBiquadFilter();
      b.type = i === 0 ? 'lowshelf' : i === EQ_FREQS.length - 1 ? 'highshelf' : 'peaking';
      b.frequency.value = f; b.Q.value = 1.1; b.gain.value = 0;
      return b;
    });
    this.bassF = ctx.createBiquadFilter(); this.bassF.type = 'lowshelf'; this.bassF.frequency.value = 95;
    this.trebF = ctx.createBiquadFilter(); this.trebF.type = 'highshelf'; this.trebF.frequency.value = 6500;
    // Clear sound: cut mud, lift presence & air
    this.mudF = ctx.createBiquadFilter(); this.mudF.type = 'peaking'; this.mudF.frequency.value = 320; this.mudF.Q.value = 1;
    this.presF = ctx.createBiquadFilter(); this.presF.type = 'peaking'; this.presF.frequency.value = 3200; this.presF.Q.value = 0.9;
    this.airF = ctx.createBiquadFilter(); this.airF.type = 'highshelf'; this.airF.frequency.value = 11000;
    this.lofiF = ctx.createBiquadFilter(); this.lofiF.type = 'lowpass'; this.lofiF.frequency.value = 20000; this.lofiF.Q.value = 0.5;
    this.lofiHP = ctx.createBiquadFilter(); this.lofiHP.type = 'highpass'; this.lofiHP.frequency.value = 10;
    // Headphone deep bass
    this.subF = ctx.createBiquadFilter(); this.subF.type = 'lowshelf'; this.subF.frequency.value = 55;
    this.punchF = ctx.createBiquadFilter(); this.punchF.type = 'peaking'; this.punchF.frequency.value = 80; this.punchF.Q.value = 0.8;

    // Laptop-speaker bass: punch where small speakers can still move air
    this.kickF = ctx.createBiquadFilter(); this.kickF.type = 'peaking'; this.kickF.frequency.value = 120; this.kickF.Q.value = 0.9;
    // Psychoacoustic bass: generate harmonics of the low end so bass is heard even on speakers that can't play it
    this.hbIn = ctx.createBiquadFilter(); this.hbIn.type = 'lowpass'; this.hbIn.frequency.value = 130; this.hbIn.Q.value = 0.6;
    this.hbDrive = ctx.createGain(); this.hbDrive.gain.value = 4;
    this.hbShape = ctx.createWaveShaper();
    { const n = 2048, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(1.6 * x) * 0.6 + Math.abs(x) * 0.4 - 0.2; } this.hbShape.curve = c; this.hbShape.oversample = '2x'; }
    this.hbBand = ctx.createBiquadFilter(); this.hbBand.type = 'bandpass'; this.hbBand.frequency.value = 220; this.hbBand.Q.value = 0.55;
    this.hbOut = ctx.createGain(); this.hbOut.gain.value = 0;
    this.hbIn.connect(this.hbDrive).connect(this.hbShape).connect(this.hbBand).connect(this.hbOut);

    // Karaoke: lower the centre (mid) channel in the vocal band, keep bass, highs and the sides
    this.kIn = ctx.createGain(); this.kOut = ctx.createGain(); this.kDry = ctx.createGain(); this.kWet = ctx.createGain(); this.kWet.gain.value = 0;
    {
      const sp = ctx.createChannelSplitter(2), mg = ctx.createChannelMerger(2);
      const mono = () => { const g = ctx.createGain(); g.channelCount = 1; g.channelCountMode = 'explicit'; return g; };
      const M = mono(), Sd = mono(), L2M = ctx.createGain(), R2M = ctx.createGain(), L2S = ctx.createGain(), R2S = ctx.createGain();
      L2M.gain.value = 0.5; R2M.gain.value = 0.5; L2S.gain.value = 0.5; R2S.gain.value = -0.5;
      sp.connect(L2M, 0); sp.connect(R2M, 1); sp.connect(L2S, 0); sp.connect(R2S, 1);
      L2M.connect(M); R2M.connect(M); L2S.connect(Sd); R2S.connect(Sd);
      const bq = (type, f) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = 0.707; return b; };
      // Linkwitz-Riley crossovers (they sum back flat): low | vocal band | high
      const lr = (from, type, f) => { const a = bq(type, f), b = bq(type, f); from.connect(a).connect(b); return b; };
      const split3 = (x) => { const low = lr(x, 'lowpass', 200), rest = lr(x, 'highpass', 200); return { low, band: lr(rest, 'lowpass', 6500), high: lr(rest, 'highpass', 6500) }; };
      const m = split3(M), sd = split3(Sd);
      this.kCut = ctx.createGain(); this.kCut.gain.value = 1;
      const M2 = mono(); m.low.connect(M2); m.high.connect(M2); m.band.connect(this.kCut).connect(M2);
      const S2 = mono(); sd.low.connect(S2); sd.band.connect(S2); sd.high.connect(S2); // same phase as the mid
      const negS = ctx.createGain(); negS.gain.value = -1; S2.connect(negS);
      const outL = mono(), outR = mono();
      M2.connect(outL); S2.connect(outL); M2.connect(outR); negS.connect(outR);
      outL.connect(mg, 0, 0); outR.connect(mg, 0, 1);
      this.kIn.connect(this.kDry).connect(this.kOut);
      this.kIn.connect(sp); mg.connect(this.kWet).connect(this.kOut);
    }

    // Stereo width matrix
    const split = ctx.createChannelSplitter(2), merge = ctx.createChannelMerger(2);
    this.wLL = ctx.createGain(); this.wRR = ctx.createGain(); this.wLR = ctx.createGain(); this.wRL = ctx.createGain();
    split.connect(this.wLL, 0); split.connect(this.wLR, 0);
    split.connect(this.wRR, 1); split.connect(this.wRL, 1);
    this.wLL.connect(merge, 0, 0); this.wRL.connect(merge, 0, 0);
    this.wRR.connect(merge, 0, 1); this.wLR.connect(merge, 0, 1);
    this.widthIn = split; this.widthOut = merge;

    // 8D panner with LFO
    this.panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (this.panner) {
      this.lfo = ctx.createOscillator(); this.lfo.frequency.value = 0.15;
      this.lfoDepth = ctx.createGain(); this.lfoDepth.gain.value = 0;
      this.lfo.connect(this.lfoDepth).connect(this.panner.pan); this.lfo.start();
    }

    // Reverb
    this.dry = ctx.createGain(); this.wet = ctx.createGain(); this.wet.gain.value = 0;
    this.conv = ctx.createConvolver();
    this.sum = ctx.createGain();

    // Normalizer + makeup + limiter
    this.comp = ctx.createDynamicsCompressor();
    this.makeup = ctx.createGain();
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -1.5; this.limiter.knee.value = 0; this.limiter.ratio.value = 20;
    this.limiter.attack.value = 0.001; this.limiter.release.value = 0.09;
    this.loud = ctx.createGain(); // loudness boost drives the limiter
    this.master = ctx.createGain();
    // transparent below -3 dBFS, then a soft knee instead of harsh digital clipping
    this.clip = ctx.createWaveShaper();
    { const n = 4096, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 4 - 2, a = Math.abs(x); c[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.29 * Math.tanh((a - 0.7) / 0.29)); } this.clip.curve = c; this.clip.oversample = '4x'; }
    // per-side meters for the live speaker map
    this.meterSplit = ctx.createChannelSplitter(2);
    this.aL = ctx.createAnalyser(); this.aR = ctx.createAnalyser();
    for (const a of [this.aL, this.aR]) { a.fftSize = 1024; a.smoothingTimeConstant = 0.6; }
    this._fL = new Uint8Array(512); this._fR = new Uint8Array(512);
    this.analyser = ctx.createAnalyser(); this.analyser.fftSize = 256; this.analyser.smoothingTimeConstant = 0.8;

    // Wire it
    let node = this.src;
    if (this.pitchNode) { node.connect(this.pitchNode); node = this.pitchNode; }
    node.connect(this.pre); node = this.pre;
    node.connect(this.kIn); node = this.kOut;
    for (const f of this.eqNodes) { node.connect(f); node = f; }
    node.connect(this.hbIn); // harmonic bass taps the EQ'd signal
    for (const f of [this.bassF, this.kickF, this.subF, this.punchF, this.trebF, this.mudF, this.presF, this.airF, this.lofiHP, this.lofiF]) { node.connect(f); node = f; }
    const hbSum = ctx.createGain(); node.connect(hbSum); this.hbOut.connect(hbSum); node = hbSum;
    node.connect(this.widthIn); node = this.widthOut;
    if (this.panner) { node.connect(this.panner); node = this.panner; }
    // Headphone block: binaural spatial audio + 3D 8D orbit (HRTF)
    this.hpIn = ctx.createGain(); this.hpOut = ctx.createGain();
    this.spDry = ctx.createGain(); this.spWet = ctx.createGain(); this.spWet.gain.value = 0;
    this.hpIn.connect(this.spDry).connect(this.hpOut);
    this.spWet.connect(this.hpOut);
    const hrtf = (x, y, z) => { const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'linear'; p.rolloffFactor = 0; p.refDistance = 1;
      if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z); return p; };
    this.spSplit = ctx.createChannelSplitter(2);
    this.spL = hrtf(-0.77, 0.05, -0.64); this.spR = hrtf(0.77, 0.05, -0.64);
    this.spSplit.connect(this.spL, 0); this.spSplit.connect(this.spR, 1);
    this.spL.connect(this.spWet); this.spR.connect(this.spWet);
    this.orbIn = ctx.createGain(); this.orbIn.channelCount = 1; this.orbIn.channelCountMode = 'explicit';
    this.orb = hrtf(0, 0, -1); this.orbGain = ctx.createGain(); this.orbGain.gain.value = 0;
    this.orbIn.connect(this.orb).connect(this.orbGain).connect(this.hpOut);
    if (this.orb.positionX) {
      const sin = ctx.createOscillator(), cos = ctx.createOscillator();
      cos.setPeriodicWave(ctx.createPeriodicWave(new Float32Array([0, 1]), new Float32Array([0, 0])));
      this.orbRad = ctx.createGain(); this.orbRad.gain.value = 1.4;
      this.orbRadZ = ctx.createGain(); this.orbRadZ.gain.value = 1.4;
      this.orb.positionZ.value = 0;
      sin.connect(this.orbRad).connect(this.orb.positionX);
      cos.connect(this.orbRadZ).connect(this.orb.positionZ);
      const t0 = ctx.currentTime + 0.05; sin.start(t0); cos.start(t0);
      this.orbOscs = [sin, cos];
    }
    node.connect(this.hpIn); node = this.hpOut;
    node.connect(this.dry); node.connect(this.conv);
    this.conv.connect(this.wet);
    this.dry.connect(this.sum); this.wet.connect(this.sum);
    this.sum.connect(this.comp).connect(this.makeup).connect(this.loud).connect(this.limiter).connect(this.master).connect(this.clip).connect(this.analyser).connect(ctx.destination);
    this.clip.connect(this.meterSplit); this.meterSplit.connect(this.aL, 0); this.meterSplit.connect(this.aR, 1);

    this._room = null;
    this.apply(this.s);
  }

  makeImpulse(seconds) {
    const ctx = this.ctx, rate = ctx.sampleRate;
    const len = Math.max(1, Math.floor(rate * seconds));
    const buf = ctx.createBuffer(2, len, rate);
    const pre = Math.floor(rate * 0.018);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let lp = 0;
      for (let i = pre; i < len; i++) {
        const t = (i - pre) / (len - pre);
        const n = Math.random() * 2 - 1;
        lp = lp * 0.6 + n * 0.4; // soften the tail
        d[i] = lp * Math.pow(1 - t, 3.2) * (i < pre + 400 ? (i - pre) / 400 : 1);
      }
    }
    return buf;
  }

  /** Ziam for Mac: full songs are shaped by the native Ziam Sound Engine with the same settings. */
  syncNative() {
    const h = window.webkit?.messageHandlers?.ziamfx;
    if (!h) return;
    clearTimeout(this._nt);
    this._nt = setTimeout(() => {
      try { h.postMessage(JSON.stringify({ ...this.s, active: !!this.nativeOn, playing: !!this.nativePlaying, track: this.nativeTrack || '' })); } catch {}
    }, 0);
  }

  /** Apply (partial) sound settings. */
  apply(patch = {}) {
    Object.assign(this.s, patch);
    if (patch.eq) this.s.eq = [...patch.eq];
    const s = this.s;
    this.syncNative();
    // speed works even without Web Audio
    for (const a of [this.el, this.raw]) {
      a.defaultPlaybackRate = a.playbackRate = s.enabled ? s.speed : 1;
      const keep = !(s.enabled && s.linkPitch);
      if ('preservesPitch' in a) a.preservesPitch = keep;
      if ('webkitPreservesPitch' in a) a.webkitPreservesPitch = keep;
      if ('mozPreservesPitch' in a) a.mozPreservesPitch = keep;
    }
    this.raw.volume = s.volume;
    if (!this.ctx || !this.master) { this.el.volume = s.volume; return; }
    this.el.volume = 1;
    const t = this.ctx.currentTime, on = s.enabled;
    const set = (param, v) => param.setTargetAtTime(v, t, 0.03);
    set(this.master.gain, s.volume);
    const hp = on && s.headphones;
    // BASS — tuned to what the speakers can actually play.
    // Headphones reach the deep lows; laptop speakers can't, so there the boost goes to the punchy
    // 90–180 Hz range plus generated harmonics, and the useless sub-bass is cut to save headroom.
    const b = on ? s.bass : 0, sb = hp ? s.subBass : 0, bp = Math.max(0, b);
    this.bassF.frequency.setTargetAtTime(hp ? 85 : 125, t, 0.03);
    this.kickF.frequency.setTargetAtTime(hp ? 100 : 115, t, 0.03);
    this.kickF.Q.value = hp ? 0.8 : 1.1;
    const SIG = 3; // Ziam signature: +3 dB of warm low end on every song, before any setting is touched
    set(this.bassF.gain, (b > 0 ? b * (hp ? 0.9 : 0.5) : b) + SIG);
    set(this.kickF.gain, b > 0 ? b * (hp ? 0.3 : 0.6) : b * 0.3);
    set(this.subF.gain, sb);
    set(this.punchF.gain, sb * 0.5);
    set(this.hbOut.gain, bp ? Math.min(1.8, (bp / 24) * (hp ? 0.6 : 1.8)) + sb / 24 * 0.3 : 0);
    // headroom for the boosted lows, then a slow "glue" compressor brings the loudness back —
    // so the bass gets bigger instead of the limiter squashing the whole song
    const lowPeak = hp ? bp * 1.0 + sb * 1.15 : bp * 0.85;
    const head = lowPeak * 0.8 + SIG * 0.6;
    set(this.pre.gain, dbToGain((on ? s.preamp : 0) - head));
    this._head = head;
    set(this.loud.gain, on ? Math.max(1, Math.min(3, s.boost || 1)) : 1);
    const k = on ? Math.max(0, Math.min(1, s.karaoke || 0)) : 0;
    set(this.kDry.gain, k > 0 ? 0 : 1); set(this.kWet.gain, k > 0 ? 1 : 0); set(this.kCut.gain, 1 - k * 0.985);
    this._hpRoute(hp && (s.spatial > 0 || s.eightD > 0));
    const orbit = hp && this.orbOscs ? s.eightD : 0;
    const sp = hp ? s.spatial : 0;
    const keep = 1 - orbit * 0.85;
    set(this.spDry.gain, (1 - sp * 0.85) * keep);
    set(this.spWet.gain, sp * 1.15 * keep);
    set(this.orbGain.gain, orbit * 1.25);
    if (this.orbOscs) this.orbOscs.forEach((o) => set(o.frequency, s.eightDRate));
    set(this.limiter.threshold, (s.quality === 'lossless' || s.quality === 'extra' ? -0.3 : -1.5) - (on && s.boost > 1 ? 1.5 : 0));
    this.eqNodes.forEach((n, i) => set(n.gain, on ? s.eq[i] : 0));
    set(this.trebF.gain, on ? s.treble : 0);
    set(this.mudF.gain, on && s.clear ? -2.5 : 0);
    set(this.presF.gain, on && s.clear ? 3 : 0);
    set(this.airF.gain, on && s.clear ? 2.5 : 0);
    set(this.lofiF.frequency, on && s.lofi ? 3400 : 20000);
    set(this.lofiHP.frequency, on && s.lofi ? 180 : !hp && bp > 0 ? 42 : 10);
    const w = on ? s.width : 1;
    set(this.wLL.gain, (1 + w) / 2); set(this.wRR.gain, (1 + w) / 2);
    set(this.wLR.gain, (1 - w) / 2); set(this.wRL.gain, (1 - w) / 2);
    if (this.panner) {
      set(this.lfoDepth.gain, on && !orbit ? s.eightD * 0.9 : 0);
      set(this.lfo.frequency, s.eightDRate);
      if (!on || !s.eightD) set(this.panner.pan, 0);
    }
    const mix = on ? s.reverb : 0;
    set(this.wet.gain, mix * 1.4);
    set(this.dry.gain, 1 - mix * 0.45);
    if (mix > 0 && this._room !== s.room) { this._room = s.room; this.conv.buffer = this.makeImpulse(s.room); }
    if (on && s.normalize) {
      this.comp.threshold.value = -26; this.comp.knee.value = 24; this.comp.ratio.value = 5;
      this.comp.attack.value = 0.006; this.comp.release.value = 0.28;
      set(this.makeup.gain, dbToGain(7 + head * 0.4));
    } else if (head > 0.5) {
      this.comp.threshold.value = -8 - head * 0.6; this.comp.knee.value = 10; this.comp.ratio.value = 2.5;
      this.comp.attack.value = 0.02; this.comp.release.value = 0.22;
      set(this.makeup.gain, dbToGain(head * 0.75));
    } else {
      this.comp.threshold.value = 0; this.comp.knee.value = 0; this.comp.ratio.value = 1;
      set(this.makeup.gain, 1);
    }
    if (this.pitchNode) {
      const r = on && !s.linkPitch ? Math.pow(2, s.pitch / 12) : 1;
      this.pitchNode.parameters.get('ratio').setValueAtTime(r, t);
    }
  }

  /** Only run the (CPU-heavy) HRTF nodes when headphone effects are in use. */
  _hpRoute(onFlag) {
    if (this._hpOn === onFlag) return;
    this._hpOn = onFlag;
    try {
      if (onFlag) { this.hpIn.connect(this.spSplit); this.hpIn.connect(this.orbIn); }
      else { this.hpIn.disconnect(this.spSplit); this.hpIn.disconnect(this.orbIn); }
    } catch {}
  }

  async load(url, { cors = true } = {}) {
    this.pauseAll();
    this.active = cors ? this.el : this.raw;
    this.active.src = url;
    this.apply({});
  }

  pauseAll() { this.el.pause(); this.raw.pause(); }

  async play() {
    await this.init();
    if (this.ctx && this.ctx.state !== 'running') await this.ctx.resume().catch(() => {});
    return this.active.play();
  }
  pause() { this.active.pause(); }
  get paused() { return this.active.paused; }
  get currentTime() { return this.active.currentTime; }
  set currentTime(v) { try { this.active.currentTime = v; } catch {} }
  get duration() { return this.active.duration; }

  /** Byte frequency data for visualizers (empty if no context). */
  spectrum() {
    if (!this.analyser || this.active !== this.el) return null;
    const a = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(a);
    return a;
  }

  /** Live per-side levels for the speaker map: overall, bass and highs for left and right (0..1). */
  levels() {
    if (!this.aL || this.active !== this.el || this.el.paused) return null;
    this.aL.getByteFrequencyData(this._fL); this.aR.getByteFrequencyData(this._fR);
    const hz = this.ctx.sampleRate / 1024, bEnd = Math.max(2, Math.round(160 / hz)), hStart = Math.round(2500 / hz), mEnd = Math.round(12000 / hz);
    const band = (a, i0, i1) => { let t = 0; for (let i = i0; i < i1; i++) t += a[i]; return t / ((i1 - i0) * 255); };
    const side = (a) => ({ bass: band(a, 1, bEnd), mid: band(a, bEnd, hStart), high: band(a, hStart, mEnd), all: band(a, 1, mEnd) });
    return { l: side(this._fL), r: side(this._fR) };
  }

  /** Frequency response of the EQ chain for drawing curves. */
  response(freqs) {
    const n = freqs.length;
    const total = new Float32Array(n).fill(1);
    if (!this.ctx) return null;
    const mag = new Float32Array(n), ph = new Float32Array(n);
    for (const f of [...this.eqNodes, this.bassF, this.kickF, this.trebF, this.mudF, this.presF, this.airF]) {
      f.getFrequencyResponse(freqs, mag, ph);
      for (let i = 0; i < n; i++) total[i] *= mag[i];
    }
    return total;
  }
}
