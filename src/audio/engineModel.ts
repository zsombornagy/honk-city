/** What makes one engine sound different from another. */
export interface EngineVoice {
  cylinders: number;
  /** Turns of the crankshaft per minute, standing still and at the red line. */
  idle: number;
  redline: number;
  /** 0 fires evenly like a small car, 1 hobbles like a big American V8. */
  burble: number;
  /** Length of the exhaust in metres: a long one hums deeper. */
  pipe: number;
  /** 0 is a good silencer, 1 is hardly any. */
  open: number;
  /** Hard knocking of a diesel, 0..1. */
  clatter: number;
  /** Crackles when the driver lets go of the gas, 0..1. */
  pops: number;
  volume: number;
}

/** What the driver and the crashes do to the engine at this moment. */
export interface EngineState {
  rpm: number;
  /** How hard it works, 0..1. */
  load: number;
  /** 0 is new, 1 is broken: it coughs and rattles. */
  damage: number;
}

const SPEED_OF_SOUND = 480; // in hot exhaust gas

/** A filter that lets one band through (constant peak, as in the audio cookbook of R. Bristow-Johnson). */
class Band {
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;
  private readonly b: number;
  private readonly a1: number;
  private readonly a2: number;
  constructor(rate: number, frequency: number, q: number) {
    const w = (2 * Math.PI * frequency) / rate,
      alpha = Math.sin(w) / (2 * q),
      a0 = 1 + alpha;
    this.b = alpha / a0;
    this.a1 = (-2 * Math.cos(w)) / a0;
    this.a2 = (1 - alpha) / a0;
  }
  run(x: number) {
    const y = this.b * (x - this.x2) - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1;
    this.x1 = x;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

/** One exhaust: pressure waves run to its open end, turn around there and come back upside down. */
class Pipe {
  private readonly line: Float32Array;
  private at = 0;
  private soft = 0;
  constructor(rate: number, metres: number) {
    this.line = new Float32Array(Math.max(8, Math.round((rate * 2 * metres) / SPEED_OF_SOUND)));
  }
  run(x: number) {
    this.soft += (this.line[this.at] - this.soft) * 0.35;
    const y = x - this.soft * 0.62;
    this.line[this.at] = y;
    this.at = (this.at + 1) % this.line.length;
    return y;
  }
}

/**
 * An engine, calculated sample by sample: every cylinder fires in its turn and sends a bang into the
 * exhaust. The note, the growl and the roughness all follow from that, so nothing has to be stretched
 * as a recording would. It knows nothing about the browser; tests listen to it directly.
 */
export class EngineModel {
  private rpm: number;
  private load = 0;
  private damage = 0;
  /** Where the engine is in its cycle of two turns, 0..1. */
  private cycle = 0;
  /** When each cylinder fires, how strong, and the pressure it still has. */
  private readonly fires: number[] = [];
  private readonly strength: number[] = [];
  private readonly bang: Float32Array;
  private readonly rise: Float32Array;
  private readonly pipes: Pipe[];
  private readonly boom: Band[];
  private readonly hiss: Band;
  private readonly tick: Band;
  private readonly rattle: Band[];
  private intake = 0;
  private click = 0;
  private knock = 0;
  private loose = 0;
  private wander = 0;
  private hollow = 0;
  private dull = 0;
  private duller = 0;
  private missed = false;
  private seed = 1234567;

  constructor(
    private readonly rate: number,
    private readonly voice: EngineVoice,
  ) {
    const n = voice.cylinders;
    this.rpm = voice.idle;
    // The two sides of a V8 do not take turns: left left right left right right ... That is the burble.
    const uneven = [0, 0.32, -0.12, 0.2, -0.05, -0.3, 0.12, -0.2];
    for (let i = 0; i < n; i++) {
      this.fires.push((i + 0.5 + uneven[i % 8] * voice.burble * 0.9) / n);
      this.strength.push(1 + Math.sin(i * 2.4 + 1) * (0.2 + voice.burble * 0.1));
    }
    this.bang = new Float32Array(n);
    this.rise = new Float32Array(n);
    this.pipes = [new Pipe(rate, voice.pipe), new Pipe(rate, voice.pipe * 1.13)];
    const low = 210 / voice.pipe ** 0.6;
    this.boom = [
      new Band(rate, low, 1.3),
      new Band(rate, low * 2.3, 1.6),
      new Band(rate, low * 4.7, 1.4),
      new Band(rate, 1900, 0.9),
    ];
    this.hiss = new Band(rate, 620, 0.8);
    this.tick = new Band(rate, 2700, 1.8);
    this.rattle = [new Band(rate, 830, 28), new Band(rate, 1710, 34), new Band(rate, 2930, 38)];
  }

  /** The same small random numbers every time, so that a test hears the same engine. */
  private chance() {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  private fire(i: number) {
    const { voice, load, damage } = this,
      high = this.rpm / voice.redline;
    let force = this.strength[i] * (0.42 + load * 0.58) * (0.86 + this.chance() * 0.28);
    // A hurt engine misses a beat now and then, and the next bang is louder.
    if (this.missed) force *= 1.7;
    this.missed = damage > 0.2 && this.chance() < (damage - 0.1) * 0.3;
    if (this.missed) force *= 0.06;
    // Petrol that is left over burns in the exhaust after the driver lets go of the gas.
    if (load < 0.08 && high > 0.42 && this.chance() < voice.pops * 0.16) force = 0.9 + this.chance() * 0.7;
    this.bang[i] += force;
    this.knock += voice.clatter * (0.45 + load * 0.55) * (0.7 + this.chance() * 0.6);
    if (damage > 0.15 && this.chance() < damage * 0.3) this.loose += damage * (0.4 + this.chance() * 0.6);
  }

  /** Fills `out` with the next moment of sound. */
  render(out: Float32Array, want: EngineState) {
    const { rate, voice, fires, bang, rise, pipes, boom, rattle } = this,
      n = fires.length;
    const seconds = out.length / rate,
      slow = (now: number, to: number, speed: number) => now + (to - now) * (1 - Math.exp(-speed * seconds));
    const from = this.rpm,
      to = slow(from, want.rpm, 22);
    this.load = slow(this.load, want.load, 18);
    this.damage = want.damage;
    this.wander = slow(this.wander, (this.chance() - 0.5) * 2, 9);
    const { load, damage } = this;

    for (let s = 0; s < out.length; s++) {
      this.rpm = from + ((to - from) * s) / out.length;
      const turns = this.rpm * (1 + this.wander * (0.03 + damage * 0.09)),
        step = turns / 120 / rate,
        before = this.cycle;
      this.cycle += step;
      const wrapped = this.cycle >= 1;
      if (wrapped) this.cycle -= 1;
      for (let i = 0; i < n; i++) {
        const f = fires[i];
        if (wrapped ? f > before || f <= this.cycle : f > before && f <= this.cycle) this.fire(i);
      }

      // The valve opens in a fraction of a millisecond; then the pressure falls, faster at high speed.
      const fall = 1 - 1 / (rate * (0.0005 + 1.7 / Math.max(300, turns))),
        open = Math.min(0.5, 1 / (rate * (0.00034 - load * 0.00022))),
        noise = this.chance() * 2 - 1;
      let left = 0,
        right = 0,
        all = 0;
      for (let i = 0; i < n; i++) {
        bang[i] *= fall;
        rise[i] += (bang[i] - rise[i]) * open;
        const p = rise[i] * (1 + noise * (0.16 + load * 0.34));
        all += rise[i];
        if (voice.burble > 0.2 && (i * 5) % 8 > 3) right += p;
        else left += p;
      }
      const exhaust = pipes[0].run(left) + (voice.burble > 0.2 ? pipes[1].run(right) : 0);
      // The silencer keeps the deep notes, and more of the rest gets out with more gas.
      const cut = 0.05 + voice.open * 0.13 + load * (0.1 + voice.open * 0.22);
      this.dull += (exhaust - this.dull) * cut;
      this.duller += (this.dull - this.duller) * Math.min(1, cut * 2.2);
      let y =
        this.duller * 0.5 +
        boom[0].run(exhaust) * 1.3 +
        boom[1].run(exhaust) * (0.9 + load * 0.5) +
        boom[2].run(exhaust) * (0.5 + load * 0.7 + voice.open * 0.4) +
        boom[3].run(exhaust) * (0.12 + load * 0.5) * (0.5 + voice.open);

      // Air that is sucked in, valves that tick, and the hard knock of a diesel.
      this.intake += (all - this.intake) * 0.02;
      y += this.hiss.run(noise * this.intake) * load * 1.5;
      if (Math.floor(this.cycle * n * 2) !== Math.floor(before * n * 2)) this.click = 0.55 + this.chance() * 0.45;
      this.click *= 0.985;
      this.knock *= 0.988;
      y += this.tick.run(noise * (this.click * 0.1 + this.knock * 0.55));

      // Something is loose in there.
      if (damage > 0.15) {
        for (const r of rattle) y += r.run(this.loose) * 1.9;
        this.loose *= 0.8;
      }

      // Small speakers cannot play the deepest part; without it the rest can be louder.
      this.hollow += (y - this.hollow) * ((2 * Math.PI * 48) / rate);
      y -= this.hollow;
      const turning = Math.min(1, this.rpm / 420),
        level = 1.25 * Math.sqrt((voice.idle * 2) / (turns + voice.idle));
      out[s] = Math.tanh(y * level * (0.55 + load * 0.45)) * voice.volume * turning * turning;
    }
  }
}
