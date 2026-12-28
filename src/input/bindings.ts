import { clamp } from '../core/math';

/**
 * Wheels are not "standard" gamepads: a browser only reports numbered axes and buttons, and a separate
 * shifter is a second device. Everything here is therefore about learning which number does what.
 */

/** One device in one frame. `n` tells two identical devices apart. */
export interface PadFrame {
  id: string;
  n: number;
  standard: boolean;
  axes: number[];
  buttons: number[];
}
export interface PadRef {
  id: string;
  n: number;
}
export interface AxisBinding extends PadRef {
  kind: 'axis';
  index: number;
  rest: number;
  full: number;
}
export interface ButtonBinding extends PadRef {
  kind: 'button';
  index: number;
}
export interface SteerBinding extends PadRef {
  index: number;
  left: number;
  right: number;
}
export type PedalBinding = AxisBinding | ButtonBinding;

export const ACTIONS = ['shiftUp', 'shiftDown', 'horn', 'handbrake', 'camera', 'reset', 'fix', 'menu'] as const;
export type Action = (typeof ACTIONS)[number];

export interface Bindings {
  steer?: SteerBinding;
  gas?: PedalBinding;
  brake?: PedalBinding;
  clutch?: PedalBinding;
  /** H-pattern stick: one held button per gear, 'R' for reverse. */
  gears: Partial<Record<string, ButtonBinding>>;
  actions: Partial<Record<Action, ButtonBinding>>;
}
export const emptyBindings = (): Bindings => ({ gears: {}, actions: {} });

export const findPad = (pads: PadFrame[], ref: PadRef) => pads.find((p) => p.id === ref.id && p.n === ref.n);

export function readPedal(pads: PadFrame[], b: PedalBinding | undefined): number {
  if (!b) return 0;
  const pad = findPad(pads, b);
  if (!pad) return 0;
  if (b.kind === 'button') return clamp(pad.buttons[b.index] ?? 0, 0, 1);
  const raw = pad.axes[b.index];
  // Chrome reports exactly 0 for an axis until it moves for the first time. For a pedal resting at
  // -1 or 1 that would look like "half pressed" and the car would drive off on its own.
  if (raw === undefined || (raw === 0 && Math.abs(b.rest) > 0.5)) return 0;
  const v = (raw - b.rest) / (b.full - b.rest);
  return clamp((v - 0.04) / 0.92, 0, 1);
}

/** -1 is full left. `range` is the part of the wheel's travel that means "all the way". */
export function readSteer(pads: PadFrame[], b: SteerBinding | undefined, range = 1): number {
  if (!b) return 0;
  const raw = findPad(pads, b)?.axes[b.index];
  if (raw === undefined) return 0;
  const side = (b.right - b.left) / 2;
  const v = (raw - (b.left + b.right) / 2) / side / range;
  const dead = 0.012;
  return Math.abs(v) < dead ? 0 : clamp((v - Math.sign(v) * dead) / (1 - dead), -1, 1);
}

export function readButton(pads: PadFrame[], b: ButtonBinding | undefined): boolean {
  return !!b && (findPad(pads, b)?.buttons[b.index] ?? 0) > 0.5;
}

/** 0 is neutral, -1 is reverse, undefined means there is no H-pattern stick connected. */
export function readStick(pads: PadFrame[], gears: Bindings['gears']): number | undefined {
  let present = false;
  for (const [name, b] of Object.entries(gears)) {
    if (!b || !findPad(pads, b)) continue;
    present = true;
    if (readButton(pads, b)) return name === 'R' ? -1 : Number(name);
  }
  return present ? 0 : undefined;
}

/** Ordinary game controllers work without any setup. */
export function standardBindings(pad: PadFrame): Bindings {
  const ref = { id: pad.id, n: pad.n };
  const button = (index: number): ButtonBinding => ({ ...ref, kind: 'button', index });
  return {
    steer: { ...ref, index: 0, left: -1, right: 1 },
    gas: button(7),
    brake: button(6),
    gears: {},
    actions: {
      handbrake: button(0),
      shiftUp: button(5),
      shiftDown: button(4),
      horn: button(2),
      camera: button(3),
      fix: button(1),
      reset: button(8),
      menu: button(9),
    },
  };
}

const key = (p: PadRef, index: number) => `${p.id}#${p.n}#${index}`;

/**
 * Learns the wheel: turn left as far as you like, then right. Only the way it moves counts, not where it is:
 * hardly any wheel stands exactly in the middle when the question comes.
 */
export class SteerDetector {
  private start = new Map<string, number>();
  /** The axis that moved, the sign of its way to the left, and how far it has been. */
  private left?: { key: string; way: number; far: number };
  phase: 'left' | 'right' = 'left';

  feed(pads: PadFrame[]): SteerBinding | undefined {
    for (const pad of pads) {
      for (let i = 0; i < pad.axes.length; i++) {
        const k = key(pad, i);
        const v = pad.axes[i];
        // Exactly 0 means "no news yet" (see readPedal), so the first real value is where it stands.
        if (!this.start.get(k)) this.start.set(k, v);
        const moved = v - this.start.get(k)!;
        if (this.phase === 'left') {
          // A pedal's first event can jump from 0 to ±1, so a wheel must pass through the middle values.
          if (Math.abs(moved) > 0.22 && Math.abs(v) < 0.95) {
            this.left = { key: k, way: Math.sign(moved), far: v };
            this.phase = 'right';
          }
        } else if (this.left!.key === k) {
          const { way, far } = this.left!;
          if ((v - far) * way > 0) this.left!.far = v;
          // From the leftmost point, because a wheel that stood far to the right cannot go much further.
          else if ((far - v) * way > 0.3) return { id: pad.id, n: pad.n, index: i, left: way, right: -way };
        }
      }
    }
    return undefined;
  }
}

/** Learns a pedal: press it all the way down and let go. */
export class PedalDetector {
  private seen = new Map<string, { start: number; far: number }>();
  /** 0..1, how far the best candidate is pressed, for the progress bar. */
  progress = 0;

  constructor(private taken: { id: string; n: number; index: number }[] = []) {}

  feed(pads: PadFrame[]): AxisBinding | undefined {
    this.progress = 0;
    for (const pad of pads) {
      for (let i = 0; i < pad.axes.length; i++) {
        if (this.taken.some((t) => t.id === pad.id && t.n === pad.n && t.index === i)) continue;
        const v = pad.axes[i];
        const k = key(pad, i);
        const s = this.seen.get(k);
        // An axis at exactly 0 has probably not reported yet (see readPedal): wait for a real value.
        if (!s) {
          if (v !== 0) this.seen.set(k, { start: Math.abs(v) > 0.8 ? Math.sign(v) : v, far: v });
          continue;
        }
        if (Math.abs(v - s.start) > Math.abs(s.far - s.start)) s.far = v;
        const range = Math.abs(s.far - s.start);
        this.progress = Math.max(this.progress, Math.min(1, Math.abs(v - s.start) / 1.8));
        if (range > 0.7 && Math.abs(v - s.start) < range * 0.12) {
          return { id: pad.id, n: pad.n, kind: 'axis', index: i, rest: s.start, full: s.far };
        }
      }
    }
    return undefined;
  }
}

/** Learns a button: the first one that goes down after the question was asked. */
export class ButtonDetector {
  private down?: Set<string>;

  feed(pads: PadFrame[]): ButtonBinding | undefined {
    const now = new Set<string>();
    let hit: ButtonBinding | undefined;
    for (const pad of pads) {
      pad.buttons.forEach((v, index) => {
        if (v <= 0.5) return;
        const k = key(pad, index);
        now.add(k);
        if (this.down && !this.down.has(k)) hit ??= { id: pad.id, n: pad.n, kind: 'button', index };
      });
    }
    this.down = now;
    return hit;
  }
}
