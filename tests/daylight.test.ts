import { describe, expect, it } from 'vitest';
import { DAY_MODES, hourText, isDay, later, SUNRISE, SUNSET, wrapHour } from '../src/core/clock';
import { Daylight } from '../src/graphics/daylight';

describe('the clock', () => {
  it('goes around in about a quarter of an hour, with a shorter night', () => {
    let hour = 12,
      seconds = 0,
      dark = 0,
      before = hour;
    do {
      before = hour;
      hour = later(hour, 1);
      seconds++;
      if (!isDay(hour)) dark++;
    } while (!(before < 12 && hour >= 12) && seconds < 5000);
    expect(seconds / 60).toBeGreaterThan(14);
    expect(seconds / 60).toBeLessThan(18);
    expect(dark / seconds).toBeLessThan(0.4);
  });
  it('stays between 0 and 24', () => {
    expect(wrapHour(25)).toBe(1);
    expect(wrapHour(-1)).toBe(23);
    expect(later(23.999, 5)).toBeLessThan(1);
  });
  it('shows whole ten minutes', () => {
    expect(hourText(9)).toBe('9:00');
    expect(hourText(19.5)).toBe('19:30');
    expect(hourText(23.99)).toBe('23:50');
  });
  it('has a fixed hour for every choice but the first', () => {
    const { passes, ...fixed } = DAY_MODES;
    expect(passes.hour).toBeUndefined();
    for (const { hour } of Object.values(fixed)) expect(hour).toBeGreaterThanOrEqual(0);
    expect(isDay(DAY_MODES.day.hour!)).toBe(true);
    expect(isDay(DAY_MODES.night.hour!)).toBe(false);
  });
});

const numbers = (l: Daylight) => ({
  light: [...l.light.toArray(), l.night, l.daylight, l.lamps, l.stars, l.mist, l.awake, l.exposure],
  colors: Object.values(l.colors).flatMap((c) => c.toArray()),
  sun: l.sun.toArray(),
});

describe('the light of the day', () => {
  it('never jumps, not even at midnight', () => {
    const step = 0.02;
    let last = numbers(new Daylight(24 - step));
    for (let hour = 0; hour < 24; hour += step) {
      const now = numbers(new Daylight(hour));
      for (const key of ['light', 'colors', 'sun'] as const)
        now[key].forEach((v, i) =>
          expect(Math.abs(v - last[key][i]), `${key} ${i} at ${hour.toFixed(2)}`).toBeLessThan(0.16),
        );
      last = now;
    }
  });
  it('lets the sun rise in the east and set in the west', () => {
    expect(new Daylight(SUNRISE).sun.x).toBeGreaterThan(0.85);
    expect(new Daylight(SUNSET).sun.x).toBeLessThan(-0.85);
    expect(new Daylight(12.7).sun.y).toBeGreaterThan(0.85);
    expect(new Daylight(0).sun.y).toBeLessThan(-0.2);
  });
  it('swaps sun and moon only while neither shines', () => {
    let last = new Daylight(0);
    for (let hour = 0; hour < 24; hour += 0.01) {
      const now = new Daylight(hour);
      if (now.from.distanceTo(last.from) > 0.1) expect(Math.max(...now.light.toArray())).toBeLessThan(0.02);
      last = now;
    }
  });
  it('always comes from above', () => {
    for (let hour = 0; hour < 24; hour += 0.05) expect(new Daylight(hour).from.y).toBeGreaterThan(0.09);
  });
  it('switches the lamps on at night and off by day', () => {
    expect(new Daylight(12).lamps).toBe(0);
    expect(new Daylight(23).lamps).toBe(1);
    expect(new Daylight(12).stars).toBe(0);
    expect(new Daylight(23).stars).toBe(1);
  });
  it('sends people to bed: fewer windows are lit late at night', () => {
    expect(new Daylight(21).awake).toBeGreaterThan(new Daylight(3).awake);
    expect(new Daylight(12).awake).toBe(0);
  });
});
