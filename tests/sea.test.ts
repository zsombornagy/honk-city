import { describe, expect, it } from 'vitest';
import { SEA_SECONDS, seaSound } from '../src/audio/sea';
import { makeRng } from '../src/core/math';

const RATE = 8000,
  sea = seaSound(RATE, makeRng(5));
/** How loud each half second is. */
const loud = Array.from({ length: Math.floor(SEA_SECONDS * 2) }, (_, i) => {
  const part = sea.slice((i * RATE) / 2, ((i + 1) * RATE) / 2);
  return Math.sqrt(part.reduce((s, v) => s + v * v, 0) / part.length);
});

describe('the sound of the sea', () => {
  it('comes and goes, but never stops', () => {
    const quietest = Math.min(...loud),
      loudest = Math.max(...loud);
    expect(loudest / quietest).toBeGreaterThan(1.8);
    expect(loudest / quietest).toBeLessThan(6);
  });
  it('has no hole or bang from one half second to the next, also from the end to the beginning', () => {
    loud.forEach((v, i) => {
      const next = loud[(i + 1) % loud.length];
      expect(Math.max(v / next, next / v)).toBeLessThan(2);
    });
  });
  it('is not cut off at the top', () => {
    expect(sea.reduce((top, v) => Math.max(top, Math.abs(v)), 0)).toBeLessThan(0.99);
  });
});
