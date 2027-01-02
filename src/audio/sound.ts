import { clamp, damp, makeRng } from '../core/math';
import type { EngineVoice } from './engineModel';
import { type EngineDrive, EngineSound } from './engineSound';
import { rainSound } from './rain';
import { rotorSound } from './rotor';
import { seaSound } from './sea';

export type { EngineVoice } from './engineModel';

export type HornId = 'beep' | 'truck' | 'ooga' | 'duck' | 'cow' | 'trumpet';

/** Recorded sounds in public/sounds; CREDITS.txt there says who made them. */
const RECORDED_LOOPS = ['skid', 'siren', 'hose', 'fire', 'city', 'purr'] as const;
/** The sea is calculated: a short recording of it sounds like a machine after a minute. */
const LOOPS = [...RECORDED_LOOPS, 'waves', 'rotor', 'rain'] as const;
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
  'meow',
  'mew',
] as const;
type Loop = (typeof LOOPS)[number];
type Shot = (typeof SHOTS)[number];

/** Everything about the player's car that goes on making noise. */
export interface DrivingNoise {
  engine: EngineDrive;
  /** Sideways speed of the tyres. */
  slip: number;
  speed: number;
  /** Metal that scratches along the road, 0..1. */
  scrape: number;
}

/**
 * Real recordings, mixed with sounds made here, and an engine that is calculated. The files arrive while
 * the game already runs; until then, and when one is missing, the sound made in code is heard instead.
 */
export class Sound {
  private ctx?: AudioContext;
  private out!: GainNode;
  private engine?: EngineSound;
  private tyres!: GainNode;
  private wind!: GainNode;
  private scrape!: GainNode;
  private noise!: AudioBuffer;
  private files = new Map<string, Promise<ArrayBuffer | undefined>>();
  private shots = new Map<string, AudioBuffer>();
  private loops = new Map<string, { source: AudioBufferSourceNode; gain: GainNode }>();
  private gullIn = 6;
  private chirpIn = 1;
  volume = 0.7;

  /** `voice` is the engine of the car that waits for the player. */
  constructor(private voice: EngineVoice) {}

  /** Another car, another engine. */
  setEngine(voice: EngineVoice) {
    this.voice = voice;
    this.engine?.setVoice(voice);
  }

  /** Fetches the recordings. Nothing waits for them. */
  load() {
    for (const n of [...RECORDED_LOOPS, ...SHOTS]) {
      this.files.set(
        n,
        fetch(`${import.meta.env.BASE_URL}sounds/${n}.mp3`)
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
        if ((RECORDED_LOOPS as readonly string[]).includes(n)) this.addLoop(c, n, b);
        else this.shots.set(n, b);
      }),
    );
    // It comes here twice when somebody has clicked before the files were asked for, and a loop that is replaced would never be silent again.
    if (this.loops.has('waves')) return;
    const rate = 24000;
    for (const [name, sound] of [
      ['waves', seaSound(rate, makeRng(5))],
      ['rotor', rotorSound(rate, makeRng(6))],
      ['rain', rainSound(rate, makeRng(7))],
    ] as const) {
      const b = c.createBuffer(1, sound.length, rate);
      b.copyToChannel(sound, 0);
      this.addLoop(c, name, b);
    }
  }
  /** Silent until somebody asks for it. */
  private addLoop(c: AudioContext, name: string, b: AudioBuffer) {
    const source = c.createBufferSource(),
      gain = c.createGain();
    source.buffer = seamless(c, b);
    source.loop = true;
    gain.gain.value = 0;
    source.connect(gain).connect(this.out);
    source.start();
    this.loops.set(name, { source, gain });
  }
  // For the tests: which recordings are ready, whether sound is running, and how loud everything is.
  get ready() {
    return [...this.shots.keys(), ...this.loops.keys(), ...(this.engine?.ready ? ['engine'] : [])];
  }
  get state() {
    return this.ctx?.state;
  }
  get levels() {
    if (!this.ctx) return [];
    return [
      ...(this.engine?.levels ?? []),
      this.tyres.gain.value,
      this.wind.gain.value,
      this.scrape.gain.value,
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
  /** Traffic far away in town, waves and seagulls at the beach, birds by day and crickets at night, and rain. All from 0 to 1. */
  place(
    { sea: coast, town, night, rain = 0 }: { sea: number; town: number; night: number; rain?: number },
    dt: number,
  ) {
    this.level('city', (0.025 + 0.075 * town) * (1 - coast) * (1 - 0.55 * night), dt);
    // Softer already a few steps from the water, and never louder than the engine.
    this.level('waves', 0.15 * coast * coast, dt);
    this.level('rain', 0.32 * rain, dt);
    this.chirpIn -= dt;
    if (this.chirpIn < 0 && rain < 0.3) {
      this.chirpIn = 0.55 + Math.random() * 1.1;
      if (night > 0.2) this.chirp(night * (1 - coast * 0.6));
      else if (!town && Math.random() < 0.45) this.tweet(1 - coast * 0.8);
    }
    // Gulls sleep at night.
    this.gullIn -= dt * (0.25 + coast) * (1 - night);
    if (this.gullIn < 0) {
      this.gullIn = 9 + Math.random() * 14;
      this.play('gull', 0.05 + coast * 0.12, 0.9 + Math.random() * 0.25);
    }
  }

  /** A bird in a tree: a few notes that slide. */
  private tweet(volume: number) {
    const pitch = 2300 + Math.random() * 1500,
      notes = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < notes; i++) {
      const p = pitch * (1 + (Math.random() - 0.5) * 0.25);
      this.tone('sine', p, p * (1.1 + Math.random() * 0.25), 0.07 + Math.random() * 0.05, 0.012 * volume, i * 0.13);
    }
  }
  /** A cricket somewhere in the grass. */
  private chirp(volume: number) {
    const pitch = 4100 + Math.random() * 700;
    for (let i = 0; i < 4; i++) this.tone('sine', pitch, pitch * 0.98, 0.028, 0.011 * volume, i * 0.048);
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
    this.out.gain.value = this.paused ? 0 : this.volume;
    // A call or another program can take the sound away. Afterwards it comes back by itself.
    c.onstatechange = () => {
      if (c.state !== 'running' && c.state !== 'closed' && !this.paused) void c.resume();
    };
    this.out.connect(c.createDynamicsCompressor()).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    this.engine = new EngineSound(c, this.out, this.voice);
    this.tyres = this.loop('bandpass', 950, 2.5);
    this.wind = this.loop('lowpass', 420, 0.5);
    this.scrape = this.loop('bandpass', 2900, 4);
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
    if (this.ctx && !this.paused) this.out.gain.value = v;
  }
  private paused = false;
  /** Stops everything that goes on; single sounds such as a horn can still be tried. */
  hush() {
    for (const l of this.loops.values()) l.gain.gain.value = 0;
    this.engine?.hush();
    if (this.ctx) this.tyres.gain.value = this.wind.gain.value = this.scrape.gain.value = 0;
  }
  /** Milliseconds of silence after which the sound of the browser is switched off. */
  offAfter = 180_000;
  private switchOff?: ReturnType<typeof setTimeout>;
  /**
   * In the menu all is quiet at once, but the sound of the browser stays on for some minutes: in Safari it can take seconds until it comes back after it was off. Somebody who
   * leaves the game alone for longer pays nothing for it.
   */
  pause(on: boolean) {
    this.paused = on;
    clearTimeout(this.switchOff);
    if (!this.ctx) return;
    this.out.gain.value = on ? 0 : this.volume;
    if (on) this.switchOff = setTimeout(() => void this.ctx?.suspend(), this.offAfter);
    else if (this.ctx.state !== 'running') void this.ctx.resume();
  }

  drive({ engine, slip, speed, scrape }: DrivingNoise, dt: number) {
    if (!this.ctx) return;
    this.engine?.update(engine, dt);
    const squeal = clamp((slip - 1.6) * 0.05, 0, 0.28);
    this.level('skid', squeal * 1.1, dt, 0.9 + clamp(speed / 60, 0, 0.35));
    this.tyres.gain.value = damp(this.tyres.gain.value, squeal * (this.loops.has('skid') ? 0.25 : 1), 12, dt);
    this.wind.gain.value = clamp(speed / 45, 0, 1) ** 2 * 0.22;
    this.scrape.gain.value = damp(this.scrape.gain.value, scrape * (0.1 + Math.random() * 0.22), 25, dt);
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
  /** The car is done for: glass, steam, and a wheel that says goodbye. */
  breakDown() {
    this.play('crash', 0.9, 0.75);
    this.play('glass', 0.7, 0.85, 0.12);
    this.play('spring', 0.45, 0.8, 0.5);
    this.burst(5200, 2.6, 0.16, 'highpass');
  }
  knock(metal = false, volume = 1) {
    const rate = 0.85 + Math.random() * 0.35;
    if (!this.play(metal ? 'clank' : 'wood', (metal ? 0.35 : 0.5) * volume, rate)) {
      this.burst(2200, 0.12, 0.3, 'bandpass');
      this.tone('triangle', 420, 160, 0.12, 0.2);
    }
  }
  boing(quiet = 1) {
    if (!this.play('spring', 0.4 * quiet, 0.9 + Math.random() * 0.3)) {
      this.tone('sine', 180, 620, 0.16, 0.3 * quiet);
      this.tone('sine', 620, 260, 0.2, 0.22 * quiet, 0.15);
    }
  }
  splash(volume = 0.9) {
    if (!this.play('splash', volume)) this.burst(1800, 0.9, 0.7);
    this.tone('sine', 300, 70, 0.5, volume * 0.22);
  }
  /** A ball as large as a car hits something. */
  thump(volume: number) {
    this.tone('sine', 130, 52, 0.22, 0.55 * volume);
    this.burst(420, 0.07, 0.35 * volume);
  }
  /** Paint leaves the gun. Many times a second, so it is short and soft. */
  squirt() {
    this.tone('sine', 620, 240, 0.07, 0.16);
    this.burst(2600, 0.05, 0.1);
  }
  /** And lands on somebody. */
  splat() {
    this.burst(900, 0.16, 0.5);
    this.tone('sine', 210, 60, 0.16, 0.35);
  }
  /** Air that leaves all four tyres. */
  hiss() {
    this.burst(5200, 0.9, 0.4);
    this.tone('sine', 300, 90, 0.5, 0.2);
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
  /** Another car flies past very closely. Higher for each one in a row. */
  whoosh(row = 1) {
    this.burst(900 + Math.min(row, 6) * 220, 0.32, 0.4, 'bandpass');
    this.tone('triangle', 620 + Math.min(row, 6) * 90, 940 + Math.min(row, 6) * 130, 0.16, 0.13, 0.05);
  }
  /** A ring fills up: higher the fuller it is. */
  fills(part: number) {
    this.tone('sine', 420 + part * 420, 440 + part * 440, 0.09, 0.1);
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
  pop(quiet = 1) {
    if (!this.play('plop', 0.5 * quiet)) this.tone('sine', 420, 760, 0.09, 0.22 * quiet);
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

  /** Three pipes that belong together, and steam. Short, and then long. `pitch` 1 is a toy, and a big engine is deeper. */
  whistle(volume: number, pitch = 1) {
    for (const [at, long] of [
      [0, 0.22],
      [0.32, 0.75],
    ])
      for (const f of [587, 740, 880]) {
        this.tone('sine', f * pitch * 0.97, f * pitch, long, 0.075 * volume, at);
        this.tone('triangle', f * pitch * 1.94, f * pitch * 2, long, 0.014 * volume, at);
      }
    this.burst(5200, 1.1, 0.07 * volume, 'highpass');
  }
  /** One breath of a steam engine. */
  chuff(volume: number, strong: boolean) {
    this.burst(strong ? 760 : 620, 0.17, volume * (strong ? 0.5 : 0.36), 'bandpass');
    this.burst(3400, 0.1, volume * 0.07, 'highpass');
  }
  /** Two wheels over the gap between two rails. */
  railGap(volume: number) {
    for (const at of [0, 0.11]) this.tone('triangle', 210, 95, 0.05, 0.12 * volume, at);
  }
  /** One stroke of the bell at a level crossing. */
  bell(volume: number) {
    for (const [f, v] of [
      [1180, 0.07],
      [2790, 0.025],
    ])
      this.tone('sine', f, f * 0.995, 0.4, v * volume);
  }

  /** What belongs to the things that nobody talks about. */
  surprise(name: 'meow' | 'mew' | 'whistle' | 'hoot' | 'whoosh' | 'sweep' | 'clack' | 'clonk', volume: number) {
    const rate = 0.9 + Math.random() * 0.25;
    switch (name) {
      case 'meow':
      case 'mew':
        if (!this.play(name, 0.6 * volume, rate)) this.tone('triangle', 520, 700, 0.3, 0.15 * volume);
        break;
      case 'whistle':
        this.whistle(volume);
        break;
      case 'hoot':
        for (const [at, long] of [
          [0, 0.22],
          [0.42, 0.12],
          [0.6, 0.5],
        ])
          this.tone('sine', 375, 335, long, 0.2 * volume, at);
        break;
      case 'whoosh':
        this.burst(1500, 0.7, 0.35 * volume, 'bandpass');
        for (const [i, f] of [784, 988, 1175, 1568].entries()) this.tone('sine', f, f, 0.4, 0.06 * volume, i * 0.07);
        break;
      case 'sweep':
        this.burst(3600, 0.3, 0.09 * volume, 'bandpass');
        break;
      case 'clack':
        this.tone('square', 1500 * rate, 900 * rate, 0.03, 0.07 * volume);
        if (!this.play('wood', 0.3 * volume, 1.7 * rate)) this.burst(3000, 0.06, 0.2 * volume, 'bandpass');
        break;
      case 'clonk':
        if (!this.play('wood', 0.45 * volume, 0.75 * rate)) this.burst(900, 0.1, 0.25 * volume);
        break;
    }
  }

  /** The horn comes back from the walls of a tunnel. */
  echo(id: HornId) {
    for (const [seconds, quiet] of [
      [0.32, 0.45],
      [0.66, 0.22],
      [1, 0.1],
    ])
      setTimeout(() => {
        if (!this.paused) this.horn(id, quiet);
      }, seconds * 1000);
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
