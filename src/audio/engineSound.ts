import { damp } from '../core/math';
import workletUrl from './engine.worklet?worker&url';
import type { EngineVoice } from './engineModel';

/** What the engine does at the moment. */
export interface EngineDrive {
  /** 0 idles, 1 is the red line. */
  rev: number;
  /** How hard it works, 0..1. */
  load: number;
  damage: number;
  /** A broken engine dies, and starts again after the repair. */
  running: boolean;
  /** The driver sits in the car and hears it through the dashboard. */
  inside: boolean;
}

/** The engine of the player's car. The sound itself is calculated in `engineModel.ts`. */
export class EngineSound {
  private node?: AudioWorkletNode;
  private readonly gain: GainNode;
  private readonly walls: BiquadFilterNode;
  private readonly floor: BiquadFilterNode;
  private rev = 0;

  constructor(
    ctx: AudioContext,
    out: AudioNode,
    private voice: EngineVoice,
  ) {
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;
    this.walls = ctx.createBiquadFilter();
    this.walls.type = 'lowpass';
    this.walls.frequency.value = 18000;
    this.floor = ctx.createBiquadFilter();
    this.floor.type = 'peaking';
    this.floor.frequency.value = 130;
    this.floor.gain.value = 0;
    this.gain.connect(this.walls).connect(this.floor).connect(out);
    void this.prepare(ctx);
  }

  /** Tries again when the network has a hiccup; without the engine the car is silent, everything else is not. */
  private async prepare(ctx: AudioContext) {
    for (const pause of [0, 1000, 4000, 15000]) {
      if (pause) await new Promise((r) => setTimeout(r, pause));
      try {
        await ctx.audioWorklet.addModule(pause ? `${workletUrl}?again=${pause}` : workletUrl);
      } catch {
        continue;
      }
      this.node = new AudioWorkletNode(ctx, 'engine', {
        numberOfInputs: 0,
        outputChannelCount: [1],
        processorOptions: this.voice,
      });
      this.node.connect(this.gain);
      return;
    }
  }
  get ready() {
    return this.node !== undefined;
  }
  setVoice(voice: EngineVoice) {
    if (voice === this.voice) return;
    this.voice = voice;
    this.node?.port.postMessage(voice);
  }
  hush() {
    this.gain.gain.value = 0;
  }

  update({ rev, load, damage, running, inside }: EngineDrive, dt: number) {
    // The heavy flywheel needs a moment to speed up, and a dying engine takes its time.
    this.rev = damp(this.rev, running ? rev : 0, 13, dt);
    const { idle, redline } = this.voice,
      set = (name: string, value: number) => {
        const p = this.node?.parameters.get(name);
        if (p) p.value = value;
      };
    set('rpm', running ? idle + this.rev * (redline - idle) : 0);
    set('load', running ? load : 0);
    set('damage', damage);
    // At full gas it must not drown everything else; idling it may be a little louder.
    const volume = running ? 0.56 - load * 0.18 : 0;
    this.gain.gain.value = damp(this.gain.gain.value, volume, running ? 9 : 3, dt);
    this.walls.frequency.value = damp(this.walls.frequency.value, inside ? 1100 : 18000, 12, dt);
    this.floor.gain.value = damp(this.floor.gain.value, inside ? 5 : 0, 12, dt);
  }
  /** For the tests. */
  get levels() {
    return [this.rev, this.gain.gain.value];
  }
}
