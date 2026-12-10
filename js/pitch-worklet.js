// Real-time pitch shifter (two crossfaded delay-line taps). Changes key without changing tempo.
class ZiamPitch extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'ratio', defaultValue: 1, minValue: 0.25, maxValue: 4, automationRate: 'k-rate' }];
  }
  constructor() {
    super();
    this.win = Math.floor(sampleRate * 0.07); // 70 ms grain
    this.len = this.win * 2 + 4;
    this.buf = [new Float32Array(this.len), new Float32Array(this.len)];
    this.w = 0;
    this.phase = 0;
  }
  read(b, pos) {
    const L = this.len;
    pos = ((pos % L) + L) % L;
    const i = Math.floor(pos), f = pos - i;
    return b[i] * (1 - f) + b[(i + 1) % L] * f;
  }
  process(inputs, outputs, params) {
    const input = inputs[0], output = outputs[0];
    const ratio = params.ratio[0];
    const n = output[0].length;
    if (!input || input.length === 0) { for (const ch of output) ch.fill(0); return true; }
    const bypass = Math.abs(ratio - 1) < 0.001;
    const N = this.win, L = this.len;
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < output.length; c++) {
        const src = input[c] || input[0];
        this.buf[c & 1][this.w] = src[i];
      }
      if (bypass) {
        for (let c = 0; c < output.length; c++) output[c][i] = (input[c] || input[0])[i];
      } else {
        const p1 = this.phase, p2 = (this.phase + 0.5) % 1;
        const g1 = Math.sin(Math.PI * p1), g2 = Math.sin(Math.PI * p2);
        const norm = 1 / Math.sqrt(g1 * g1 + g2 * g2 || 1);
        for (let c = 0; c < output.length; c++) {
          const b = this.buf[c & 1];
          const s1 = this.read(b, this.w - p1 * N - 2);
          const s2 = this.read(b, this.w - p2 * N - 2);
          output[c][i] = (s1 * g1 + s2 * g2) * norm;
        }
        this.phase += (1 - ratio) / N;
        this.phase -= Math.floor(this.phase);
      }
      this.w = (this.w + 1) % L;
    }
    return true;
  }
}
registerProcessor('ziam-pitch', ZiamPitch);
