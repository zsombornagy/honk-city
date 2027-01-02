import { describe, expect, it } from 'vitest';
import { type Look, looksFor, Quality } from '../src/core/quality';

const makeQuality = (sharpest: number) => {
  const seen: Look[] = [];
  return { seen, quality: new Quality(sharpest, (look) => seen.push(look)) };
};
const down = (q: Quality) => {
  let steps = 0;
  while (q.simplify()) steps++;
  return steps;
};

describe('beautiful or fast', () => {
  it.each([1, 1.5, 2])('every step is easier to draw than the one before, on a screen with %d points', (sharpest) => {
    const looks = looksFor(sharpest);
    expect(looks[0]).toEqual({ corners: true, sharp: sharpest });
    for (let i = 1; i < looks.length; i++) {
      const [a, b] = [looks[i - 1], looks[i]];
      expect(b.sharp < a.sharp || (a.corners && !b.corners)).toBe(true);
    }
    expect(looks.at(-1)?.sharp).toBe(0.7);
  });
  it('finds its way down and up by itself', () => {
    const { seen, quality } = makeQuality(2);
    quality.choose('auto');
    expect(seen).toEqual([]);
    const steps = down(quality);
    expect(steps).toBe(looksFor(2).length - 1);
    expect(quality.simplest).toBe(true);
    for (let i = 0; i < steps; i++) expect(quality.enrich()).toBe(true);
    expect(quality.enrich()).toBe(false);
    expect(seen.at(-1)).toEqual({ corners: true, sharp: 2 });
  });
  it('begins where it ended last time, also when the other screen had more steps', () => {
    const { seen, quality } = makeQuality(1);
    quality.choose('auto', 2);
    expect(seen).toEqual([{ corners: false, sharp: 0.85 }]);
    const other = makeQuality(1).quality;
    other.choose('auto', 9);
    expect(other.simplest).toBe(true);
  });
  it('stays beautiful when somebody wants that', () => {
    const { quality } = makeQuality(2);
    quality.choose('auto', 4);
    quality.choose('beautiful');
    expect(quality.look).toEqual({ corners: true, sharp: 2 });
    expect(quality.simplify()).toBe(false);
  });
  it('is never more beautiful than fast, but may get even faster', () => {
    for (const sharpest of [1, 2]) {
      const { quality } = makeQuality(sharpest);
      quality.choose('fast');
      const { look } = quality;
      expect(look.corners).toBe(false);
      expect(look.sharp).toBeLessThanOrEqual(1);
      expect(look.sharp).toBeGreaterThan(0.8);
      expect(quality.enrich()).toBe(false);
      expect(quality.simplify()).toBe(true);
      expect(quality.enrich()).toBe(true);
      expect(quality.look).toEqual(look);
    }
  });
  it('is not slower after "fast" than the game has been by itself', () => {
    const { quality } = makeQuality(1);
    quality.choose('auto', 3);
    const { sharp } = quality.look;
    quality.choose('fast', 3);
    expect(quality.look.sharp).toBe(sharp);
    expect(quality.enrich()).toBe(true);
  });
  it('does not begin again when another setting changes', () => {
    const { quality } = makeQuality(2);
    expect(quality.choose('auto', 0)).toBe(true);
    quality.simplify();
    expect(quality.choose('auto', 0)).toBe(false);
    expect(quality.step).toBe(1);
  });
});
