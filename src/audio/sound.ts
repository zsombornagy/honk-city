import { clamp, damp } from '../core/math';

export type HornId = 'beep' | 'truck' | 'ooga' | 'duck' | 'cow' | 'trumpet';

/** Recorded sounds in public/sounds; CREDITS.txt there says who made them. */
const LOOPS = ['engine', 'rumble', 'skid', 'siren', 'hose', 'fire', 'city', 'waves'] as const;
const SHOTS = [
  'start',
  'door',
  'horn',
  'bonnet',
  'lever',
  'crash',
  'glass',
  'clank',
  'wood',
  'slam',
  'splash',
  'moo',
  'clown',
  'truck',
  'trumpet',
  'cheer',
  'coin',
  'tools',
  'spring',
  'plop',
  'gull',
] as const;
type Loop = (typeof LOOPS)[number];
type Shot = (typeof SHOTS)[number];

/**
 * Real recordings, mixed with sounds made here. The files arrive while the game already runs; until
 * then, and when one is missing, the sound made in code is heard instead.
 */
export class Sound {
  private ctx?: AudioContext;
  private out!: GainNode;
  private engine!: { a: OscillatorNode; b: OscillatorNode; filter: BiquadFilterNode; gain: GainNode };
  private tyres!: GainNode;
  private wind!: GainNode;
  private noise!: AudioBuffer;
  private rev = 0;
  private files = new Map<string, Promise<ArrayBuffer | undefined>>();
  private shots = new Map<string, AudioBuffer>();
  private loops = new Map<string, { source: AudioBufferSourceNode; gain: GainNode }>();
  private gullIn = 6;
  volume = 0.7;

  /** Fetches the recordings. Nothing waits for them. */
  load() {
    for (const n of [...LOOPS, ...SHOTS]) {
      this.files.set(
        n,
        fetch(`${import.meta.env.BASE_URL}sounds/${n}.${n === 'engine' ? 'wav' : 'mp3'}`)
          .then((r) => (r.ok ? r.arrayBuffer() : undefined))
          .catch(() => undefined),
      );
    }
    // Somebody clicked before the files were asked for.
    if (this.ctx) void this.unpack(this.ctx);
  }
  private async unpack(c: AudioContext) {
    const files = [...this.files];
    this.files.clear();
    await Promise.all(
      files.map(async ([n, file]) => {
        const data = await file,
          b = data && (await c.decodeAudioData(data).catch(() => undefined));
        if (!b) return;
        if (!(LOOPS as readonly string[]).includes(n)) {
          this.shots.set(n, b);
          return;
        }
        const source = c.createBufferSource(),
          gain = c.createGain();
        source.buffer = n === 'engine' ? b : seamless(c, b);
        source.loop = true;
        gain.gain.value = 0;
        source.connect(gain).connect(this.out);
        source.start();
        this.loops.set(n, { source, gain });
      }),
    );
    this.play('start', 0.4);
  }
  // For the tests: which recordings are ready, whether sound is running, and how loud everything is.
  get ready() {
    return [...this.shots.keys(), ...this.loops.keys()];
  }
  get state() {
    return this.ctx?.state;
  }
  get levels() {
    if (!this.ctx) return [];
    const { a, gain } = this.engine;
    return [
      a.frequency.value,
      gain.gain.value,
      this.tyres.gain.value,
      this.wind.gain.value,
      this.out.gain.value,
      ...LOOPS.map((name) => this.loops.get(name)?.gain.gain.value ?? -1),
    ];
  }

  private play(name: Shot, volume = 0.5, rate = 1, delay = 0): boolean {
    const b = this.shots.get(name),
      c = this.ctx;
    if (!b || !c) return false;
    const s = c.createBufferSource(),
      g = c.createGain();
    s.buffer = b;
    s.playbackRate.value = rate;
    g.gain.value = volume;
    s.connect(g).connect(this.out);
    s.start(c.currentTime + delay);
    return true;
  }
  /** Volume of a sound that goes on: siren, hose, fire. */
  level(name: Loop, volume: number, dt = 0.02, rate?: number) {
    const l = this.loops.get(name);
    if (!l) return;
    l.gain.gain.value = damp(l.gain.gain.value, volume, 9, dt);
    if (rate) l.source.playbackRate.value = rate;
  }
  /** Traffic far away in town, waves and seagulls at the beach. `coast` is 1 at the sea. */
  place(coast: number, dt: number) {
    this.level('city', 0.1 * (1 - coast), dt);
    this.level('waves', 0.5 * coast, dt);
    this.gullIn -= dt * (0.25 + coast);
    if (this.gullIn < 0) {
      this.gullIn = 9 + Math.random() * 14;
      this.play('gull', 0.05 + coast * 0.12, 0.9 + Math.random() * 0.25);
    }
  }

  /** Browsers only allow sound after a click or a key. */
  start() {
    if (this.ctx) {
      if (!this.paused) void this.ctx.resume();
      return;
    }
    const c = new AudioContext();
    this.ctx = c;
    this.out = c.createGain();
    this.out.gain.value = this.volume;
    this.out.connect(c.createDynamicsCompressor()).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    const a = c.createOscillator(),
      b = c.createOscillator(),
      filter = c.createBiquadFilter(),
      gain = c.createGain();
    a.type = 'sawtooth';
    b.type = 'square';
    filter.type = 'lowpass';
    gain.gain.value = 0;
    a.connect(filter);
    b.connect(filter);
    filter.connect(gain).connect(this.out);
    a.start();
    b.start();
    this.engine = { a, b, filter, gain };
    this.tyres = this.loop('bandpass', 950, 2.5);
    this.wind = this.loop('lowpass', 420, 0.5);
    void this.unpack(c);
  }
  private loop(type: BiquadFilterType, freq: number, q: number): GainNode {
    const c = this.ctx!,
      s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = this.noise;
    s.loop = true;
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    g.gain.value = 0;
    s.connect(f).connect(g).connect(this.out);
    s.start();
    return g;
  }
  setVolume(v: number) {
    this.volume = v;
    if (this.ctx) this.out.gain.value = v;
  }
  private paused = false;
  /** Stops everything that goes on; single sounds such as a horn can still be tried. */
  hush() {
    for (const l of this.loops.values()) l.gain.gain.value = 0;
    if (this.ctx) this.engine.gain.gain.value = this.tyres.gain.value = this.wind.gain.value = 0;
  }
  pause(on: boolean) {
    this.paused = on;
    if (on) void this.ctx?.suspend();
    else void this.ctx?.resume();
  }

  drive(rev: number, gas: number, slip: number, speed: number, deep: number, dt: number) {
    if (!this.ctx) return;
    this.rev = damp(this.rev, rev, 16, dt);
    const { a, b, filter, gain } = this.engine,
      f = (42 + this.rev * 135) * deep;
    a.frequency.value = f * 2;
    b.frequency.value = f;
    filter.frequency.value = 260 + this.rev * 900 + gas * 700;
    // The recording gives the character, the oscillators below it a clear note.
    const real = this.loops.has('engine') ? 0.3 : 1,
      loud = rev > 0 ? 1 : 0;
    gain.gain.value = (0.045 + gas * 0.05 + this.rev * 0.03) * real * loud;
    this.level('engine', (0.1 + gas * 0.13 + this.rev * 0.05) * loud, dt, (0.75 + this.rev * 2.3) * deep);
    this.level('rumble', (0.05 + gas * 0.05) * loud, dt, (0.8 + this.rev * 0.7) * deep);
    const squeal = clamp((slip - 1.6) * 0.05, 0, 0.28);
    this.level('skid', squeal * 1.1, dt, 0.9 + clamp(speed / 60, 0, 0.35));
    this.tyres.gain.value = damp(this.tyres.gain.value, squeal * (this.loops.has('skid') ? 0.25 : 1), 12, dt);
    this.wind.gain.value = clamp(speed / 45, 0, 1) ** 2 * 0.22;
  }

  private tone(type: OscillatorType, from: number, to: number, time: number, volume: number, delay = 0) {
    if (!this.ctx) return;
    const c = this.ctx,
      t = c.currentTime + delay,
      o = c.createOscillator(),
      g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + time);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(volume, t + 0.015);
    g.gain.setValueAtTime(volume, t + time * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + time);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + time + 0.02);
  }
  private burst(freq: number, time: number, volume: number, type: BiquadFilterType = 'lowpass') {
    if (!this.ctx) return;
    const c = this.ctx,
      t = c.currentTime,
      s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = this.noise;
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(freq * 0.3, t + time);
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + time);
    s.connect(f).connect(g).connect(this.out);
    s.start(t, Math.random());
    s.stop(t + time);
  }

  crash(hard: number) {
    if (!this.play(hard > 9 ? 'crash' : 'slam', clamp(hard * 0.055, 0.15, 0.95), 0.9 + Math.random() * 0.2))
      this.burst(500 + hard * 60, 0.35, clamp(hard * 0.06, 0.15, 0.8));
    this.tone('triangle', 130, 45, 0.2, clamp(hard * 0.03, 0.08, 0.4));
    if (hard > 9) this.play('glass', clamp(hard * 0.025, 0.2, 0.6), 1, 0.05);
  }
  knock(metal = false) {
    const rate = 0.85 + Math.random() * 0.35;
    if (!this.play(metal ? 'clank' : 'wood', metal ? 0.35 : 0.5, rate)) {
      this.burst(2200, 0.12, 0.3, 'bandpass');
      this.tone('triangle', 420, 160, 0.12, 0.2);
    }
  }
  boing() {
    if (!this.play('spring', 0.4, 0.9 + Math.random() * 0.3)) {
      this.tone('sine', 180, 620, 0.16, 0.3);
      this.tone('sine', 620, 260, 0.2, 0.22, 0.15);
    }
  }
  splash() {
    if (!this.play('splash', 0.9)) this.burst(1800, 0.9, 0.7);
    this.tone('sine', 300, 70, 0.5, 0.2);
  }
  grind() {
    this.burst(3200, 0.28, 0.35, 'bandpass');
    this.tone('sawtooth', 95, 70, 0.28, 0.25);
  }
  shift() {
    if (!this.play('lever', 0.35, 1.3)) this.burst(900, 0.05, 0.22);
  }
  tick() {
    this.tone('square', 900, 900, 0.05, 0.06);
  }
  coin(n = 0) {
    if (!this.play('coin', 0.45, 0.95 + n * 0.03)) {
      this.tone('triangle', 880 + n * 90, 880 + n * 90, 0.07, 0.25);
      this.tone('triangle', 1320 + n * 90, 1320 + n * 90, 0.18, 0.25, 0.07);
    }
  }
  fanfare() {
    for (const [i, f] of [523, 659, 784, 1047].entries())
      this.tone('triangle', f, f, i === 3 ? 0.45 : 0.13, 0.28, i * 0.12);
  }
  cheer() {
    this.play('cheer', 0.5);
  }
  pop() {
    if (!this.play('plop', 0.5)) this.tone('sine', 420, 760, 0.09, 0.22);
  }
  door() {
    this.play('door', 0.55);
  }
  /** Spanners, a bonnet that shuts, and the engine starts again. */
  repair() {
    for (const [i, d] of [0, 0.22, 0.4].entries())
      if (!this.play('tools', 0.5, 0.9 + i * 0.15, d)) this.tone('square', 700 + i * 200, 700, 0.05, 0.1, d);
    this.play('bonnet', 0.5, 1, 0.75);
    this.play('start', 0.45, 1.1, 0.95);
  }

  horn(id: HornId, quiet = 1) {
    const v = 0.22 * quiet;
    switch (id) {
      case 'beep':
        if (this.play('horn', quiet * 0.45)) break;
        this.tone('square', 440, 440, 0.32, v * 0.6);
        this.tone('square', 554, 554, 0.32, v * 0.5);
        break;
      case 'truck':
        if (this.play('truck', quiet * 0.7, 1.15)) break;
        this.tone('sawtooth', 146, 146, 0.8, v);
        this.tone('sawtooth', 185, 185, 0.8, v);
        this.tone('sawtooth', 220, 220, 0.8, v * 0.7);
        break;
      case 'ooga':
        if (this.play('clown', quiet * 0.6)) break;
        this.tone('sawtooth', 210, 480, 0.28, v);
        this.tone('sawtooth', 480, 170, 0.5, v, 0.28);
        break;
      case 'duck':
        for (const d of [0, 0.2]) this.tone('sawtooth', 620, 330, 0.15, v, d);
        break;
      case 'cow':
        if (this.play('moo', quiet * 0.75)) break;
        this.tone('sawtooth', 130, 205, 0.4, v);
        this.tone('sawtooth', 205, 105, 0.8, v, 0.38);
        break;
      case 'trumpet':
        if (this.play('trumpet', quiet * 0.6)) break;
        for (const [i, f] of [392, 392, 392, 523, 659, 784].entries())
          this.tone('sawtooth', f, f, i > 4 ? 0.35 : 0.11, v * 0.8, i * 0.13);
        break;
    }
  }
}

/** Blends the end of a recording into its beginning, so the loop has no click. */
function seamless(c: AudioContext, b: AudioBuffer): AudioBuffer {
  const from = b.getChannelData(0),
    rate = b.sampleRate,
    trim = Math.floor(rate * 0.05),
    fade = Math.floor(rate * Math.min(0.4, b.duration * 0.12));
  const n = from.length - trim * 2 - fade,
    out = c.createBuffer(1, n, rate),
    to = out.getChannelData(0);
  for (let i = 0; i < n; i++) {
    const k = Math.min(1, i / fade);
    to[i] = i < fade ? from[trim + i] * Math.sqrt(k) + from[trim + n + i] * Math.sqrt(1 - k) : from[trim + i];
  }
  return out;
}
