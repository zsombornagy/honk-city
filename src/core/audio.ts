import { clamp, damp } from './math';

export type HornId = 'beep' | 'truck' | 'ooga' | 'duck' | 'cow' | 'trumpet';

/** All sounds are made here with Web Audio: no files to load. */
export class Sound {
  private ctx?: AudioContext;
  private out!: GainNode;
  private engine!: { a: OscillatorNode; b: OscillatorNode; filter: BiquadFilterNode; gain: GainNode };
  private tyres!: GainNode;
  private wind!: GainNode;
  private noise!: AudioBuffer;
  private rev = 0;
  volume = 0.7;

  /** Browsers only allow sound after a click or a key. */
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const c = (this.ctx = new AudioContext());
    this.out = c.createGain();
    this.out.gain.value = this.volume;
    this.out.connect(c.createDynamicsCompressor()).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    const a = c.createOscillator(), b = c.createOscillator(), filter = c.createBiquadFilter(), gain = c.createGain();
    a.type = 'sawtooth'; b.type = 'square'; filter.type = 'lowpass'; gain.gain.value = 0;
    a.connect(filter); b.connect(filter); filter.connect(gain).connect(this.out);
    a.start(); b.start();
    this.engine = { a, b, filter, gain };
    this.tyres = this.loop('bandpass', 950, 2.5);
    this.wind = this.loop('lowpass', 420, 0.5);
  }
  private loop(type: BiquadFilterType, freq: number, q: number): GainNode {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0;
    s.connect(f).connect(g).connect(this.out);
    s.start();
    return g;
  }
  setVolume(v: number) {
    this.volume = v;
    if (this.ctx) this.out.gain.value = v;
  }
  pause(on: boolean) {
    if (on) void this.ctx?.suspend(); else void this.ctx?.resume();
  }

  drive(rev: number, gas: number, slip: number, speed: number, deep: number, dt: number) {
    if (!this.ctx) return;
    this.rev = damp(this.rev, rev, 16, dt);
    const { a, b, filter, gain } = this.engine, f = (42 + this.rev * 135) * deep;
    a.frequency.value = f * 2; b.frequency.value = f;
    filter.frequency.value = 260 + this.rev * 900 + gas * 700;
    gain.gain.value = 0.045 + gas * 0.05 + this.rev * 0.03;
    this.tyres.gain.value = damp(this.tyres.gain.value, clamp((slip - 1.6) * 0.05, 0, 0.28), 12, dt);
    this.wind.gain.value = clamp(speed / 45, 0, 1) ** 2 * 0.22;
  }

  private tone(type: OscillatorType, from: number, to: number, time: number, volume: number, delay = 0) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + time);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(volume, t + 0.015);
    g.gain.setValueAtTime(volume, t + time * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + time);
    o.connect(g).connect(this.out);
    o.start(t); o.stop(t + time + 0.02);
  }
  private burst(freq: number, time: number, volume: number, type: BiquadFilterType = 'lowpass') {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type;
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(freq * 0.3, t + time);
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + time);
    s.connect(f).connect(g).connect(this.out);
    s.start(t, Math.random()); s.stop(t + time);
  }

  crash(hard: number) { this.burst(500 + hard * 60, 0.35, clamp(hard * 0.06, 0.15, 0.8)); this.tone('triangle', 130, 45, 0.2, clamp(hard * 0.04, 0.1, 0.5)); }
  knock() { this.burst(2200, 0.12, 0.3, 'bandpass'); this.tone('triangle', 420, 160, 0.12, 0.2); }
  boing() { this.tone('sine', 180, 620, 0.16, 0.3); this.tone('sine', 620, 260, 0.2, 0.22, 0.15); }
  splash() { this.burst(1800, 0.9, 0.7); this.tone('sine', 300, 70, 0.5, 0.2); }
  grind() { this.burst(3200, 0.28, 0.35, 'bandpass'); this.tone('sawtooth', 95, 70, 0.28, 0.25); }
  shift() { this.burst(900, 0.05, 0.22); }
  tick() { this.tone('square', 900, 900, 0.05, 0.06); }
  coin(n = 0) { this.tone('triangle', 880 + n * 90, 880 + n * 90, 0.07, 0.25); this.tone('triangle', 1320 + n * 90, 1320 + n * 90, 0.18, 0.25, 0.07); }
  fanfare() { [523, 659, 784, 1047].forEach((f, i) => this.tone('triangle', f, f, i === 3 ? 0.45 : 0.13, 0.28, i * 0.12)); }
  pop() { this.tone('sine', 420, 760, 0.09, 0.22); }

  horn(id: HornId, quiet = 1) {
    const v = 0.22 * quiet;
    switch (id) {
      case 'beep': this.tone('square', 440, 440, 0.32, v * 0.6); this.tone('square', 554, 554, 0.32, v * 0.5); break;
      case 'truck': this.tone('sawtooth', 146, 146, 0.8, v); this.tone('sawtooth', 185, 185, 0.8, v); this.tone('sawtooth', 220, 220, 0.8, v * 0.7); break;
      case 'ooga': this.tone('sawtooth', 210, 480, 0.28, v); this.tone('sawtooth', 480, 170, 0.5, v, 0.28); break;
      case 'duck': for (const d of [0, 0.2]) this.tone('sawtooth', 620, 330, 0.15, v, d); break;
      case 'cow': this.tone('sawtooth', 130, 205, 0.4, v); this.tone('sawtooth', 205, 105, 0.8, v, 0.38); break;
      case 'trumpet': [392, 392, 392, 523, 659, 784].forEach((f, i) => this.tone('sawtooth', f, f, i > 4 ? 0.35 : 0.11, v * 0.8, i * 0.13)); break;
    }
  }
}
