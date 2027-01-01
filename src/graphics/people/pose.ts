import { clamp, lerp } from '../../core/math';

/** Where the joints of a grown-up are, in metres. x is to the left, z to the front. Every bone hangs down from its joint. */
export const JOINTS = {
  hips: [0, 0.93, 0],
  chest: [0, 1.12, 0],
  head: [0, 1.47, 0.005],
  armL: [0.18, 1.39, 0],
  elbowL: [0.215, 1.13, 0],
  armR: [-0.18, 1.39, 0],
  elbowR: [-0.215, 1.13, 0],
  legL: [0.088, 0.9, 0],
  kneeL: [0.088, 0.49, 0],
  footL: [0.088, 0.08, 0],
  legR: [-0.088, 0.9, 0],
  kneeR: [-0.088, 0.49, 0],
  footR: [-0.088, 0.08, 0],
} as const satisfies Record<string, readonly [number, number, number]>;
export type Joint = keyof typeof JOINTS;
export const PARENTS: Record<Joint, Joint | undefined> = {
  hips: undefined,
  chest: 'hips',
  head: 'chest',
  armL: 'chest',
  elbowL: 'armL',
  armR: 'chest',
  elbowR: 'armR',
  legL: 'hips',
  kneeL: 'legL',
  footL: 'kneeL',
  legR: 'hips',
  kneeR: 'legR',
  footR: 'kneeR',
};
const THIGH = JOINTS.legL[1] - JOINTS.kneeL[1],
  SHIN = JOINTS.kneeL[1] - JOINTS.footL[1],
  ANKLE = JOINTS.footL[1],
  HIP = JOINTS.legL[1];

/** One arm: `up` to the front, `out` to the side, and how far the elbow bends. All in radians. */
interface Arm {
  up: number;
  out: number;
  bend: number;
}
/** One leg: `up` to the front, `out` to the side, how far the knee bends, and `toes` up. */
interface Leg {
  up: number;
  out: number;
  bend: number;
  toes: number;
}
/** How somebody holds their body. Left is first. */
export interface Pose {
  /** How far the hips are lower than when standing, in metres. */
  sink: number;
  /** Forward, to the left, and a turn to the left: first the hips, then the chest against the hips, then the head against the chest. */
  hips: [lean: number, tilt: number, turn: number];
  chest: [lean: number, tilt: number, turn: number];
  head: [nod: number, tilt: number, turn: number];
  arms: [Arm, Arm];
  legs: [Leg, Leg];
}

/** From one pose to another one, `k` is 0 to 1. */
export function between(a: Pose, b: Pose, k: number): Pose {
  const mix = <T>(x: T, y: T): T => {
    if (typeof x === 'number') return lerp(x, y as number, k) as T;
    if (Array.isArray(x)) return x.map((v, i) => mix(v, (y as unknown[])[i])) as T;
    return Object.fromEntries(
      Object.entries(x as object).map(([name, v]) => [name, mix(v, (y as Record<string, unknown>)[name])]),
    ) as T;
  };
  return mix(a, b);
}

/** The leg whose ankle is at this place: metres to the front of the hip, and above the ground. */
function legTo(z: number, y: number, hip: number, lean: number, toes: number, out = 0): Leg {
  const down = hip - y,
    far = clamp(Math.hypot(z, down), 0.2, THIGH + SHIN - 0.002),
    bend = Math.PI - Math.acos(clamp((THIGH ** 2 + SHIN ** 2 - far ** 2) / (2 * THIGH * SHIN), -1, 1)),
    knee = Math.acos(clamp((THIGH ** 2 + far ** 2 - SHIN ** 2) / (2 * THIGH * far), -1, 1)),
    up = Math.atan2(z, down) + knee;
  // The sole stays level, whatever is above it.
  return { up: up + lean, out, bend, toes: toes - up + bend };
}

/** Metres for two steps. */
export const strideOf = (speed: number) => (speed < RUNS ? 0.62 + 0.4 * speed : 0.5 + 0.62 * speed);
/** From here on both feet are in the air for a moment, in m/s. */
export const RUNS = 2.2;
/**
 * Somebody who walks or runs. `stride` counts double steps. A foot on the ground goes back exactly as fast as the body goes forward, so it stays where it is: that is the
 * difference between walking and sliding.
 */
export function walking(stride: number, speed: number): Pose {
  const runs = speed >= RUNS,
    long = strideOf(speed),
    // Part of the time in which a foot is on the ground
    stands = runs ? 0.36 : 0.6,
    reach = (long * stands) / 2,
    lift = runs ? 0.2 : 0.07,
    lean = runs ? 0.16 : 0.03,
    turn = Math.PI * 2 * stride,
    sink = runs ? 0.075 - 0.03 * Math.cos(turn * 2) : 0.032 + 0.016 * Math.cos(turn * 2),
    hip = HIP - sink,
    leg = (at: number): Leg => {
      const u = ((at % 1) + 1) % 1;
      if (u < stands) {
        const k = u / stands,
          // The heel comes first, and at the end it goes up before the toes do.
          rolls = clamp((k - 0.62) / 0.38, 0, 1);
        return legTo(
          lerp(reach, -reach, k),
          ANKLE + rolls * 0.05,
          hip,
          lean,
          0.22 * clamp(1 - k * 6, 0, 1) - rolls * 0.5,
        );
      }
      const k = (u - stands) / (1 - stands),
        soft = k * k * (3 - 2 * k);
      return legTo(
        lerp(-reach, reach, soft),
        ANKLE + 0.05 * (1 - k) + Math.sin(k * Math.PI) * lift,
        hip,
        lean,
        lerp(-0.5, 0.22, Math.min(1, k * 1.6)),
      );
    },
    // The left foot is in front at the beginning, and the right arm with it.
    swing = Math.cos(turn) * (runs ? 0.75 : 0.2 + 0.16 * speed),
    arm = (up: number): Arm => ({ up, out: 0.09, bend: (runs ? 1.45 : 0.28) + Math.max(0, up) * 0.5 }),
    twist = Math.cos(turn) * 0.09;
  return {
    sink,
    hips: [lean, Math.sin(turn) * 0.025, -twist],
    chest: [runs ? 0.04 : 0.02, -Math.sin(turn) * 0.03, twist * 2],
    head: [-lean * 0.8, 0, -twist],
    arms: [arm(-swing), arm(swing)],
    legs: [leg(stride), leg(stride + 0.5)],
  };
}

const level = (bend: number): Leg => ({ up: bend / 2, out: 0.03, bend, toes: bend / 2 });
/** Somebody who stands there and breathes. Nobody stands quite still: the weight goes from one foot to the other. */
export function standing(time: number): Pose {
  const rests = Math.sin(time * 0.5),
    breath = Math.sin(time * 1.7) * 0.012;
  return {
    sink: 0.006,
    hips: [0, rests * 0.03, 0],
    chest: [breath, -rests * 0.045, Math.sin(time * 0.31) * 0.05],
    head: [Math.sin(time * 0.43) * 0.05, 0, Math.sin(time * 0.37) * 0.35],
    arms: [
      { up: 0.04 + breath, out: 0.1, bend: 0.2 },
      { up: 0.02 - breath, out: 0.1, bend: 0.26 },
    ],
    legs: [
      { ...level(0.14), out: 0.05 - rests * 0.03 },
      { ...level(0.14), out: 0.05 + rests * 0.03 },
    ],
  };
}
/** One arm up, and the hand goes to and fro. */
export function waving(time: number): Pose {
  const pose = standing(time);
  pose.arms[1] = { up: 0.25, out: 2.35 + Math.sin(time * 9) * 0.12, bend: 0.75 + Math.sin(time * 9) * 0.35 };
  pose.head = [-0.08, 0.06, 0];
  return pose;
}
/** Both arms up, and little jumps. `hop` is how far off the ground, 0 to 1. */
export function cheering(time: number, hop: number): Pose {
  const pose = standing(time),
    knees = level(0.75 * (1 - hop));
  return {
    ...pose,
    sink: 0.06 * (1 - hop),
    head: [-0.2, 0, 0],
    arms: [1, -1].map((s) => ({ up: 0.2, out: 2.5 + s * Math.sin(time * 15) * 0.18, bend: 0.35 })) as [Arm, Arm],
    legs: [{ ...knees }, { ...knees }],
  };
}
/** A leap out of the way: one leg in front, arms out. */
export const leaping = (): Pose => ({
  sink: 0,
  hips: [0.3, 0, 0],
  chest: [0.1, 0, 0.2],
  head: [-0.3, 0, 0],
  arms: [
    { up: 1.9, out: 0.5, bend: 0.4 },
    { up: -0.5, out: 0.9, bend: 0.5 },
  ],
  legs: [
    { up: -0.5, out: 0.1, bend: 0.5, toes: -0.5 },
    { up: 1.1, out: 0.05, bend: 0.7, toes: 0.1 },
  ],
});
/** Hands at the hips, or one fist in the air: that was close! */
export function scolding(time: number): Pose {
  const pose = standing(time);
  pose.chest = [0.12, 0, 0];
  pose.head = [0, 0, Math.sin(time * 9) * 0.25];
  pose.arms = [
    { up: -0.35, out: 0.75, bend: 1.7 },
    { up: 1.9 + Math.sin(time * 13) * 0.18, out: 0.35, bend: 1.5 + Math.sin(time * 13) * 0.3 },
  ];
  return pose;
}
/** Head over heels, with arms and legs wherever they want to be. */
export function tumbling(time: number): Pose {
  const a = Math.sin(time * 11),
    b = Math.cos(time * 9);
  return {
    sink: 0,
    hips: [0, 0, 0],
    chest: [0.25 + a * 0.15, b * 0.15, 0],
    head: [0.3, 0, a * 0.2],
    arms: [
      { up: 0.8 + a * 0.5, out: 0.8 + b * 0.3, bend: 0.9 },
      { up: 0.6 - b * 0.5, out: 0.9 + a * 0.3, bend: 0.7 },
    ],
    legs: [
      { up: 0.7 + b * 0.4, out: 0.2, bend: 1 + a * 0.4, toes: 0 },
      { up: 0.5 - a * 0.4, out: 0.25, bend: 0.8 - b * 0.4, toes: 0 },
    ],
  };
}
/** Somebody who talks with their hands, and now and then only listens and nods. */
export function talking(time: number): Pose {
  const pose = standing(time),
    speaks = clamp(Math.sin(time * 0.8) * 3, 0, 1),
    hand = Math.sin(time * 5.3) * 0.25;
  pose.head = [Math.sin(time * 3.1) * 0.09 * (1 - speaks * 0.5), 0, Math.sin(time * 0.9) * 0.1];
  pose.arms = [
    { up: lerp(0.1, 0.55 + hand, speaks), out: 0.16, bend: lerp(0.3, 1.25 - hand, speaks) },
    { up: lerp(0.05, 0.4 - hand, speaks), out: 0.18, bend: lerp(0.25, 1.4 + hand, speaks) },
  ];
  return pose;
}
/** Head down, one hand with a phone in front of the chest. */
export function phoning(time: number): Pose {
  const pose = standing(time);
  pose.head = [0.5, 0, 0];
  pose.chest = [0.1, 0, 0];
  pose.arms[1] = { up: 0.62, out: 0.05, bend: 1.55 + Math.sin(time * 7) * 0.03 };
  return pose;
}
/** In front of a window: a little forward, a hand at the chin. */
export function looking(time: number): Pose {
  const pose = standing(time);
  pose.hips = [0.06, 0, 0];
  pose.chest = [0.08, 0, 0];
  pose.head = [0.12, Math.sin(time * 0.6) * 0.1, Math.sin(time * 0.7) * 0.5];
  pose.arms = [
    { up: 0.35, out: -0.02, bend: 1.5 },
    { up: 0.75, out: 0, bend: 2.15 },
  ];
  return pose;
}
/** How high a bench is, in metres. */
export const SEAT = 0.465;
/** On a bench, hands on the knees, and now and then a look around. */
export function sitting(time: number): Pose {
  const pose = standing(time),
    arm = { up: 0.5, out: 0.1, bend: 0.75 },
    leg = { up: 1.45, out: 0.09, bend: 1.45, toes: 0 };
  return {
    ...pose,
    sink: JOINTS.hips[1] - SEAT - 0.1,
    hips: [-0.06, 0, 0],
    chest: [0.05, 0, 0],
    arms: [{ ...arm }, { ...arm, bend: 0.8 }],
    legs: [{ ...leg }, { ...leg, up: 1.42, bend: 1.3, out: 0.12 }],
  };
}
/** Both hands with a phone in front of the eyes: a picture of something one does not see every day. */
export function photographing(time: number): Pose {
  const pose = standing(time);
  pose.hips = [-0.04, 0, 0];
  pose.head = [0.02, 0, 0];
  pose.arms = [
    { up: 0.85, out: -0.18, bend: 1.25 },
    { up: 0.85, out: -0.18, bend: 1.25 },
  ];
  return pose;
}
/** On the way up again: knees bent, hands on them. */
export const crouching = (): Pose => ({
  sink: 0.34,
  hips: [0.5, 0, 0],
  chest: [0.35, 0, 0],
  head: [-0.5, 0, 0],
  arms: [
    { up: 1.2, out: 0.15, bend: 0.5 },
    { up: 1.2, out: 0.15, bend: 0.5 },
  ],
  legs: [legTo(0.06, ANKLE, HIP - 0.34, 0.5, 0), legTo(-0.04, ANKLE, HIP - 0.34, 0.5, 0)],
});
/** Behind a steering wheel that is so far in front of the shoulders, and so far below them, in metres. */
export function steering(front: number, below: number): Pose {
  const upper = JOINTS.armL[1] - JOINTS.elbowL[1],
    fore = 0.27,
    far = clamp(Math.hypot(front, below), 0.2, upper + fore - 0.01),
    bend = Math.PI - Math.acos(clamp((upper ** 2 + fore ** 2 - far ** 2) / (2 * upper * fore), -1, 1)),
    // The elbow hangs down.
    up = Math.atan2(front, below) - Math.acos(clamp((upper ** 2 + far ** 2 - fore ** 2) / (2 * upper * far), -1, 1)),
    arm = { up, out: 0.02, bend },
    leg = { up: 1.35, out: 0.06, bend: 1.05, toes: 0.2 };
  return {
    sink: 0,
    hips: [0, 0, 0],
    chest: [0, 0, 0],
    head: [0, 0, 0],
    arms: [{ ...arm }, { ...arm }],
    legs: [{ ...leg }, { ...leg }],
  };
}
/** Flat on the ground. */
export const lying = (): Pose => ({
  sink: 0,
  hips: [0, 0, 0],
  chest: [0, 0, 0],
  head: [0, 0, 0.5],
  arms: [
    { up: 0.1, out: 0.9, bend: 0.5 },
    { up: 0.1, out: 1.4, bend: 0.9 },
  ],
  legs: [
    { up: 0, out: 0.2, bend: 0.1, toes: -0.6 },
    { up: 0.1, out: 0.3, bend: 0.5, toes: -0.6 },
  ],
});
