/** Beats of the blades in one second. */
const BEATS = 11;

/** One second of a helicopter: each blade gives a soft thump and a breath of air. It repeats without a seam. */
export function rotorSound(rate: number, rng: () => number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(rate);
  let air = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate,
      beat = (t * BEATS) % 1,
      thump = Math.sin(2 * Math.PI * 62 * (beat / BEATS) + 2 * beat) * Math.exp(-beat * 5) * Math.min(1, beat * 30);
    // Small speakers do not play the deep part, so the breath has to tell the rhythm as well.
    air += (rng() * 2 - 1 - air) * 0.22;
    out[i] = thump * 0.6 + air * (0.18 + 0.75 * Math.exp(-beat * 4));
  }
  return out;
}
