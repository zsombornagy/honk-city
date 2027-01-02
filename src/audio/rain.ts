import { clamp, type Rng } from '../core/math';

/** Seconds until it begins again. */
const SECONDS = 4;

/**
 * Rain, calculated: a soft hiss of thousands of drops far away, and some near ones that one hears alone. Drops that reach over the end go on at the beginning, so nobody
 * hears where it starts again.
 */
export function rainSound(rate: number, rng: Rng): Float32Array<ArrayBuffer> {
  const n = Math.floor(rate * SECONDS),
    out = new Float32Array(n),
    part = (hz: number) => 1 - Math.exp((-2 * Math.PI * hz) / rate),
    LOW = part(700),
    HIGH = part(5200);
  let low = 0,
    soft = 0;
  const fade = Math.floor(rate * 0.25),
    hiss = new Float32Array(n + fade);
  for (let i = 0; i < hiss.length; i++) {
    const white = rng() * 2 - 1;
    low += (white - low) * LOW;
    soft += (white - low - soft) * HIGH;
    hiss[i] = soft;
  }
  // The last quarter of a second runs into the first one.
  for (let i = 0; i < n; i++) {
    const t = Math.min(1, i / fade);
    out[i] = (hiss[i] * Math.sqrt(t) + (i < fade ? hiss[n + i] * Math.sqrt(1 - t) : 0)) * 0.55;
  }
  for (let d = 0; d < SECONDS * 90; d++) {
    const at = Math.floor(rng() * n),
      pitch = (1400 + rng() * 3800) / rate,
      strong = 0.05 + 0.3 * rng() ** 3,
      long = Math.floor(rate * (0.004 + rng() * 0.012));
    for (let i = 0; i < long; i++)
      out[(at + i) % n] += Math.sin(i * pitch * Math.PI * 2) * strong * (1 - i / long) ** 2;
  }
  const loud = 0.1 / Math.sqrt(out.reduce((sum, v) => sum + v * v, 0) / n);
  for (let i = 0; i < n; i++) out[i] = clamp(out[i] * loud, -1, 1);
  return out;
}
