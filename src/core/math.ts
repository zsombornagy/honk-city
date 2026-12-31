export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Frame-rate independent smoothing towards a target. */
export const damp = (a: number, b: number, rate: number, dt: number) => lerp(a, b, 1 - Math.exp(-rate * dt));
export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export type Rng = () => number;
/** Small seeded random generator (mulberry32), so the city is the same for everybody. */
export function makeRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const pick = <T>(list: readonly T[], rng: Rng = Math.random): T => list[Math.floor(rng() * list.length)];

/** Metres within which something is as loud as it can be, and where one hears nothing of it any more. */
const CLOSE = 45,
  HEARD = 150;
/** How loud something is that happens so many metres away, 1..0. Others who play along do things all over the island. */
export const loudnessAt = (metres: number) => clamp((HEARD - metres) / (HEARD - CLOSE), 0, 1);
