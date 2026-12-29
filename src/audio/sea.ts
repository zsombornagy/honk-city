import { clamp, type Rng } from '../core/math';

/** Seconds from one wave to the next. No two are alike, or one would hear a machine. */
const GAPS = [4.6, 6.1, 5.2, 7, 4.1];
export const SEA_SECONDS = GAPS.reduce((a, b) => a + b);

/** How strong a wave is, `t` seconds after it began: it rolls in slowly, breaks, and runs out over the sand. */
const swell = (t: number, rise: number, fall: number) => {
  if (t < 0) return 0;
  const up = clamp(t / rise, 0, 1);
  return t < rise ? up * up * (3 - 2 * up) : Math.exp(-(t - rise) / fall);
};

/**
 * A calm sea, calculated: a deep murmur that never stops, waves that get brighter as they break, and the hiss of the
 * foam that runs back a moment later. The end fits the beginning.
 */
export function seaSound(rate: number, rng: Rng): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.floor(rate * SEA_SECONDS));
  const waves: { at: number; strong: number }[] = [];
  let at = 0;
  for (const gap of GAPS) {
    waves.push({ at, strong: 0.65 + rng() * 0.35 });
    at += gap;
  }
  /** Share of the way that a filter goes towards a new value, for a corner at `hz`. */
  const part = (hz: number) => 1 - Math.exp((-2 * Math.PI * hz) / rate);
  const DEEP = part(140),
    BRIGHT = part(2600),
    SOFT = part(6500);
  let deep = 0,
    deeper = 0,
    roll = 0,
    low = 0,
    soft = 0,
    wave = 0,
    foam = 0,
    open = 0,
    sum = 0;
  for (let i = 0; i < out.length; i++) {
    if (i % 64 === 0) {
      wave = foam = 0;
      for (const w of waves) {
        // The last waves are still running out when the first one comes again.
        const t = (i / rate - w.at + SEA_SECONDS) % SEA_SECONDS;
        wave += w.strong * swell(t, 2.3, 1.5);
        foam += w.strong * swell(t - 1.5, 1.2, 1.9);
      }
      open = part(260 + 900 * Math.min(1, wave));
    }
    const white = rng() * 2 - 1;
    deep += (white - deep) * DEEP;
    deeper += (deep - deeper) * DEEP;
    roll += (white - roll) * open;
    low += (white - low) * BRIGHT;
    soft += (white - low - soft) * SOFT;
    out[i] = deeper * 1.1 + roll * (0.05 + wave * 0.7) + soft * (0.012 + foam * 0.13);
    sum += out[i] * out[i];
  }
  const loud = 0.1 / Math.sqrt(sum / out.length);
  for (let i = 0; i < out.length; i++) out[i] = clamp(out[i] * loud, -1, 1);
  return out;
}
