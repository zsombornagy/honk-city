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
/** One direction of a little cross. Many wheels report it as one axis with a step for each direction. */
export interface HatBinding extends PadRef {
  kind: 'hat';
  index: number;
  value: number;
}
export type PressBinding = ButtonBinding | HatBinding;
/** Nobody touches the cross: its axis is outside of the usual -1 to 1. */
const HAT_REST = 1.05;
/** Eight directions from -1 to 1, and then it begins again: up is -1 and the corner before it is 1. */
const HAT_CIRCLE = 16 / 7;

export const ACTIONS = [
  'shiftUp',
  'shiftDown',
  'horn',
  'handbrake',
  'camera',
  'reset',
  'fix',
  'menu',
  'lookLeft',
  'lookRight',
  'lookBack',
  'map',
  // Only in menus, so a button that does something while driving can do one of these as well.
  'menuUp',
  'menuDown',
  'menuOk',
] as const;
export type Action = (typeof ACTIONS)[number];

export interface Bindings {
  steer?: SteerBinding;
  gas?: PedalBinding;
  brake?: PedalBinding;
  clutch?: PedalBinding;
  /** H-pattern stick: one held button per gear, 'R' for reverse. */
  gears: Partial<Record<string, PressBinding>>;
  actions: Partial<Record<Action, PressBinding>>;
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

export function readButton(pads: PadFrame[], b: PressBinding | undefined): boolean {
  const pad = b && findPad(pads, b);
  if (!pad) return false;
  if (b.kind === 'button') return (pad.buttons[b.index] ?? 0) > 0.5;
  // The two corners next to a direction count as well. 0 is an axis that has said nothing yet.
  const v = pad.axes[b.index];
  if (v === undefined || v === 0 || v > HAT_REST) return false;
  const apart = Math.abs(v - b.value);
  return Math.min(apart, HAT_CIRCLE - apart) < 0.3;
}

export type AnyBinding = PedalBinding | PressBinding | SteerBinding;
/** The same button, or the same direction of a cross. Axes have more than one use, so they are never the same. */
export const same = (a: AnyBinding, b: AnyBinding | undefined) =>
  !!b &&
  'kind' in a &&
  'kind' in b &&
  a.kind === b.kind &&
  a.kind !== 'axis' &&
  a.id === b.id &&
  a.n === b.n &&
  a.index === b.index &&
  (a.kind !== 'hat' || b.kind !== 'hat' || a.value === b.value);

/** The step of the little cross for each straight direction. The corners between them say nothing in a menu. */
const CROSS = { up: -1, right: -3 / 7, down: 1 / 7, left: 5 / 7 } as const;
export type Direction = keyof typeof CROSS;
/**
 * Finds the little cross of any wheel without asking: only its axis is ever outside of the usual -1 to 1, and that is
 * where it rests.
 */
export class CrossFinder {
  private readonly found = new Set<string>();
  /** Where the crosses of all devices are pressed to now. */
  pressed(pads: PadFrame[]): Direction[] {
    return pads.flatMap((pad) =>
      pad.axes.flatMap((v, i) => {
        const k = key(pad, i);
        if (v > HAT_REST) this.found.add(k);
        if (!this.found.has(k)) return [];
        return (Object.keys(CROSS) as Direction[]).filter((d) => Math.abs(v - CROSS[d]) < 0.1);
      }),
    );
  }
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
      lookBack: button(11),
      map: button(12),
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

/** An axis that rests in the middle has room for two pedals, one to each side. */
const inTheMiddle = (rest: number) => Math.abs(rest) < 0.5;
/** Seconds that a pedal stays in one place before that place counts. */
const STILL = 0.25;
/** The same after the words "take your foot off". */
const FOOT_OFF = 1.5;
/** Worn pedals move this much on their own. */
const TREMBLE = 0.12;

/** The way of one axis so far. */
class Track {
  low: number;
  high: number;
  /** The axis came to this end from the other one. Otherwise the end is only where we began to look. */
  private lowReached = false;
  private highReached = false;
  private place: number;
  private since = 0;
  /** Pressed and let go, or let go and pressed? The numbers cannot tell, so the driver has to take the foot off. */
  unsure = false;

  constructor(public first: number) {
    this.low = this.high = this.place = first;
  }

  add(v: number, dt: number) {
    if (v < this.low + 0.02 && v < this.high - TREMBLE) this.lowReached = true;
    if (v > this.high - 0.02 && v > this.low + TREMBLE) this.highReached = true;
    this.low = Math.min(this.low, v);
    this.high = Math.max(this.high, v);
    if (Math.abs(v - this.place) > Math.max(0.05, (this.high - this.low) * 0.06)) {
      this.place = v;
      this.since = 0;
    } else this.since += dt;
  }

  /**
   * A pedal that stands still at `v` was pressed and let go if it stands at one end of its way and has been to the
   * other. A foot that keeps it down stands at an end too, but far from where the pedal was seen first.
   */
  pressed(v: number): { rest: number; full: number } | undefined {
    if (this.since < STILL) return undefined;
    if (this.unsure) {
      if (this.since >= FOOT_OFF) this.startAt(v);
      return undefined;
    }
    const down = this.high - v < v - this.low;
    // The end and not `v`: a foot may still lie on the pedal lightly.
    const [rest, full] = down ? [this.high, this.low] : [this.low, this.high];
    const range = this.high - this.low;
    const atTheEnd = Math.abs(v - rest) < range * 0.1;
    if (range > 0.7 && atTheEnd && (down ? this.lowReached : this.highReached)) {
      if (Math.abs(v - this.first) < range * 0.35) return { rest, full };
      // It was far from here when the first value came: a very quick foot, or one that was on the pedal already.
      this.unsure = true;
      this.since = 0;
    } else if (Math.abs(v - this.first) < 0.1) this.startAt(v); // Hardly pressed: judge the next one alone.
    return undefined;
  }

  private startAt(v: number) {
    this.first = this.low = this.high = v;
    this.lowReached = this.highReached = this.unsure = false;
  }
}

/**
 * Learns a pedal: press it all the way down and let go. Without its driver a wheel can report gas and brake as one
 * axis that rests in the middle: gas pulls it to one side, the brake to the other.
 */
export class PedalDetector {
  private tracks = new Map<string, Track>();
  /** How far the second pedal of an axis has been pressed. */
  private far = new Map<string, number>();
  /** 0..1, how far the best candidate is pressed, for the progress bar. */
  progress = 0;
  /** Nothing can be learnt before all feet are off the pedals for a moment. */
  get unsure() {
    return [...this.tracks.values()].some((t) => t.unsure);
  }

  /** `taken` are the axes that have a job already. */
  constructor(private taken: (PadRef & { index: number; rest?: number; full?: number })[] = []) {}

  feed(pads: PadFrame[], dt = 1 / 60): AxisBinding | undefined {
    this.progress = 0;
    for (const pad of pads) {
      for (let i = 0; i < pad.axes.length; i++) {
        const users = this.taken.filter((t) => t.id === pad.id && t.n === pad.n && t.index === i);
        const k = key(pad, i);
        const hit = users.length ? this.otherSide(users, k, pad.axes[i]) : this.whole(k, pad.axes[i], dt);
        if (hit) return { id: pad.id, n: pad.n, kind: 'axis', index: i, ...hit };
      }
    }
    return undefined;
  }

  /** An axis nobody uses yet. */
  private whole(k: string, v: number, dt: number) {
    let track = this.tracks.get(k);
    if (!track) {
      // An axis at exactly 0 has probably not reported yet (see readPedal): wait for a real value.
      if (v === 0) return undefined;
      track = new Track(v);
      this.tracks.set(k, track);
    }
    track.add(v, dt);
    this.show(Math.abs(v - track.first), track.first);
    return track.pressed(v);
  }

  /** The free half of an axis that one other pedal uses. */
  private otherSide(users: { rest?: number; full?: number }[], k: string, v: number) {
    const [{ rest, full }] = users;
    // The wheel itself, a pedal that uses the whole way, or both halves gone.
    if (users.length > 1 || rest === undefined || full === undefined || !inTheMiddle(rest)) return undefined;
    const way = -Math.sign(full - rest);
    const pressed = (v - rest) * way;
    const far = Math.max(this.far.get(k) ?? 0, pressed);
    this.far.set(k, far);
    this.show(pressed, rest);
    // Where it rests is known here, so a stiff brake that goes only half way is good enough.
    return far > 0.5 && pressed < far * 0.25 ? { rest, full: rest + far * way } : undefined;
  }

  private show(moved: number, rest: number) {
    this.progress = Math.max(this.progress, Math.min(1, moved / (inTheMiddle(rest) ? 0.9 : 1.8)));
  }
}

/** Learns a button, or a direction of the little cross: the first one that goes down after the question was asked. */
export class ButtonDetector {
  private down?: Set<string>;
  /** What each axis said when the question came, and since then. */
  private axes = new Map<string, { free: boolean; last?: number }>();

  feed(pads: PadFrame[]): PressBinding | undefined {
    const now = new Set<string>();
    let hit: PressBinding | undefined;
    for (const pad of pads) {
      pad.buttons.forEach((v, index) => {
        if (v <= 0.5) return;
        const k = key(pad, index);
        now.add(k);
        if (this.down && !this.down.has(k)) hit ??= { id: pad.id, n: pad.n, kind: 'button', index };
      });
      pad.axes.forEach((v, index) => {
        const value = this.hat(key(pad, index), v);
        if (value !== undefined) hit ??= { id: pad.id, n: pad.n, kind: 'hat', index, value };
      });
    }
    this.down = now;
    return hit;
  }
  /** Only the cross ever leaves the range from -1 to 1, so it shows what it is when it is let go. */
  private hat(k: string, v: number): number | undefined {
    const seen = this.axes.get(k);
    if (!seen) {
      // Still held from the question before: wait until it is let go.
      this.axes.set(k, { free: v === 0 || v > HAT_REST });
      return undefined;
    }
    if (v > HAT_REST) {
      const { last } = seen;
      this.axes.set(k, { free: true });
      return last;
    }
    if (seen.free && v !== 0) seen.last = v;
    return undefined;
  }
}
