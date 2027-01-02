import { afterEach, describe, expect, it, vi } from 'vitest';
import { FrameMeter, graphicsCardName } from '../src/core/frames';
import { GameLoop } from '../src/game/loop';
import { Pace } from '../src/game/pace';

/**
 * A screen with `hz` pictures a second and a computer that needs `work(simplified)` seconds for one.
 * A picture that is not ready waits for the next moment of the screen.
 */
function play(hz: number, seconds: number, work: (simplified: number, time: number) => number, levels = 8) {
  let simplified = 0,
    given = 0;
  const changes: number[] = [];
  let clock = 0;
  const pace = new Pace(
    () => simplified < levels && !!++simplified && !!changes.push(clock),
    () => simplified > 0 && simplified-- > 0 && !!changes.push(-clock),
  );
  const lengths: number[] = [];
  const at: number[] = [];
  pace.start(0);
  for (let moment = 1; moment / hz < seconds; ) {
    const time = moment / hz;
    clock = time;
    // The clock of a browser trembles a little.
    const handed = pace.next(time * 1000 + Math.sin(moment * 7) * 0.2);
    let busy = 0;
    if (handed !== undefined) {
      given += handed;
      lengths.push(pace.length);
      at.push(time);
      busy = work(simplified, time);
    }
    moment += Math.max(1, Math.ceil(busy * hz - 1e-6));
  }
  /** The frames after `from` seconds. */
  const later = (from: number) => lengths.filter((_, i) => at[i] > from);
  return { pace, later, given, simplified, changes };
}
const spread = (all: number[]) => Math.max(...all) - Math.min(...all);

describe('the pace of the pictures', () => {
  it.each([
    [60, 60],
    [75, 75],
    [120, 60],
    [144, 72],
    [165, 82.5],
    [240, 60],
  ])('a screen with %i Hz gets %i even pictures a second from a fast computer', (hz, fps) => {
    const { later, simplified, given } = play(hz, 20, () => 0.003);
    const all = later(5);
    expect(all.length / 15).toBeCloseTo(fps, -0.5);
    expect(spread(all)).toBeLessThan(0.001);
    expect(simplified).toBe(0);
    // The clock of the game stays right.
    expect(given).toBeGreaterThan(19.8);
    expect(given).toBeLessThan(20.1);
  });

  it('makes the picture simpler until all frames are in time', () => {
    const { later, simplified, pace } = play(60, 40, (level) => 0.021 * 0.9 ** level);
    expect(simplified).toBe(3);
    expect(pace.every).toBe(1);
    expect(spread(later(20))).toBeLessThan(0.001);
  });

  it('makes the picture beautiful again after a slow moment', () => {
    const { simplified, changes } = play(60, 400, (level, time) =>
      time > 10 && time < 30 ? 0.024 * 0.85 ** level : 0.006,
    );
    expect(changes.filter((t) => t > 0).length).toBeGreaterThan(1);
    expect(simplified).toBe(0);
  });
  it('tries more beauty less and less often when it is too much', () => {
    const { simplified, changes, later } = play(60, 1200, (level) => (level ? 0.014 : 0.021));
    const tries = changes.filter((t) => t < 0).map((t) => -t);
    expect(simplified).toBe(1);
    expect(tries.length).toBeGreaterThan(2);
    expect(tries.length).toBeLessThan(7);
    expect(tries[2] - tries[1]).toBeGreaterThan(1.7 * (tries[1] - tries[0]));
    // Hardly any picture comes late because of it.
    const all = later(20);
    expect(all.filter((l) => l > 0.02).length / all.length).toBeLessThan(0.02);
  });
  it('learns also when the beauty is only too much in some places', () => {
    // A minute in the country, where everything is easy, and a minute in the city
    const { changes } = play(60, 2400, (level, time) => (time % 120 > 60 && !level ? 0.021 : 0.01));
    const tries = changes.filter((t) => t < 0).length;
    expect(tries).toBeGreaterThan(1);
    expect(tries).toBeLessThan(8);
  });
  it('forgets a slow rhythm when somebody has chosen another picture', () => {
    let work = 0.005,
      now = 0;
    const pace = new Pace(() => false),
      on = (seconds: number) => {
        for (const end = now + seconds; now < end; ) {
          const busy = pace.next(now * 1000) === undefined ? 0 : work;
          now += Math.max(1, Math.ceil(busy * 60 - 1e-6)) / 60;
        }
      };
    on(5);
    work = 0.02;
    on(500);
    work = 0.008;
    on(5);
    expect(pace.every).toBe(2);
    pace.judgeAgain();
    on(5);
    expect(pace.every).toBe(1);
  });
  it.each([0.005, 0.011])(
    'gives the beauty up first, and not the rhythm, on a fast screen: %d s for a simple picture',
    (simple) => {
      // 72 pictures a second are possible with the simple picture, and 48 with the beautiful one.
      const work = (level: number, time: number) => (time < 5 ? 0.005 : time < 30 ? 0.03 : level ? simple : 0.018);
      const { simplified, later, changes } = play(144, 700, work);
      expect(simplified).toBe(1);
      // It did try the most beautiful one.
      const all = later(-changes.filter((t) => t < 0).at(-1)! - 20);
      expect(all.filter((l) => Math.abs(l - 1 / 72) < 0.001).length / all.length).toBeGreaterThan(0.95);
    },
  );

  it.each([60, 144])('takes a slower but even pace when nothing is left to give up, at %i Hz', (hz) => {
    // Half of the pictures are a little too slow for the wish.
    const { later, pace } = play(hz, 60, (_, time) => (Math.floor(time * 37) % 2 ? 0.012 : 0.0185), 0);
    expect(pace.every).toBeGreaterThan(1);
    expect(spread(later(20).filter((l) => l < 1))).toBeLessThan((hz === 60 ? 1 : 2) / hz + 0.001);
    // Now and then it tries the faster pace again, so not quite all of them.
    const late = later(20);
    const middle = [...late].sort((a, b) => a - b)[late.length >> 1];
    expect(late.filter((l) => Math.abs(l - middle) < 0.001).length / late.length).toBeGreaterThan(0.9);
  });

  it('goes back to the faster pace when the computer has time again', () => {
    const { pace } = play(60, 120, (_, time) => (time < 20 ? 0.02 : 0.005), 0);
    expect(pace.every).toBe(1);
  });

  it('does not mind single long frames', () => {
    const { simplified, pace } = play(60, 60, (_, time) => (Math.floor(time * 60) % 60 === 0 ? 0.08 : 0.005));
    expect(simplified).toBe(0);
    expect(pace.every).toBe(1);
  });

  it('notices a slower screen, as when a laptop runs on its battery', () => {
    let simplified = 0;
    const pace = new Pace(() => !!++simplified);
    let now = 0;
    const on = (hz: number, seconds: number) => {
      const lengths: number[] = [];
      for (const end = now + seconds * 1000; now < end; ) {
        now += 1000 / hz;
        if (pace.next(now) !== undefined) lengths.push(pace.length);
      }
      return lengths.slice(-60);
    };
    expect(on(144, 10)[0]).toBeCloseTo(1 / 72);
    const slow = on(60, 6);
    expect(slow[0]).toBeCloseTo(1 / 60);
    expect(spread(slow)).toBeLessThan(0.001);
    expect(on(144, 6)[0]).toBeCloseTo(1 / 72);
    expect(simplified).toBe(0);
  });

  it('helps a very slow computer too', () => {
    expect(play(60, 60, (level) => 0.3 * 0.8 ** level).simplified).toBe(8);
  });

  it.each([
    [100, 0.0125, 50],
    [165, 0.0145, 55],
    [144, 0.016, 48],
  ])('a screen with %i Hz gives up its fast rhythm before the beauty of the picture', (hz, work, fps) => {
    // Now and then a picture is quick, so without a rhythm they would be uneven.
    const { simplified, later } = play(hz, 25, (_, time) =>
      time < 6 || Math.floor(time * 31) % 3 === 0 ? 0.004 : work,
    );
    expect(simplified).toBe(0);
    expect(later(12).length / 13).toBeCloseTo(fps, -0.5);
  });

  it('does not stay uneven for ever when every fourth picture is late', () => {
    let n = 0;
    const { pace } = play(60, 60, () => (++n % 4 ? 0.01 : 0.02), 0);
    expect(pace.every).toBe(2);
  });

  it('does not count a rest', () => {
    const pace = new Pace(() => false);
    pace.start(0);
    pace.next(16.7);
    pace.start(60000);
    expect(pace.next(60016.7)).toBeLessThan(0.02);
  });
});

describe('the frame rate on the screen', () => {
  it('shows now, average and lowest of the last ten seconds', () => {
    const m = new FrameMeter();
    expect(m.summary()).toBeUndefined();
    m.add(0.5);
    for (let i = 0; i < 300; i++) m.add(1 / 30);
    // The very long one is forgotten after ten seconds.
    m.add(0.1);
    for (let i = 0; i < 60; i++) m.add(1 / 60);
    const s = m.summary()!;
    expect(s.now).toBeCloseTo(60);
    expect(s.lowest).toBeCloseTo(10);
    expect(s.longest).toBeCloseTo(100);
    expect(s.average).toBeGreaterThan(30);
    expect(s.average).toBeLessThan(36);
  });

  it.each([
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 2060 (0x00001F15) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'NVIDIA GeForce RTX 2060'],
    ['ANGLE (Intel, Intel(R) UHD Graphics 630 (0x00003E9B) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'Intel UHD Graphics 630'],
    ['ANGLE (AMD, AMD Radeon RX 5500M Direct3D11 vs_5_0 ps_5_0, D3D11-27.20)', 'AMD Radeon RX 5500M'],
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)', 'Apple M1 Pro'],
    ['Mozilla', 'Mozilla'],
  ])('makes a short name of %s', (raw, name) => {
    expect(graphicsCardName(raw)).toBe(name);
  });
});

describe('waking up', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('gives the game no frame in which no time has passed', () => {
    let next: ((t: number) => void) | undefined;
    vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => {
      next = f;
    });
    vi.stubGlobal('document', { hidden: false });
    const seconds: number[] = [],
      loop = new GameLoop({
        mayRest: () => false,
        frame: (s) => seconds.push(s),
        rest() {},
        drawStill() {},
        listen: () => false,
        simplify: () => false,
        enrich: () => false,
      });
    loop.wake();
    for (const t of [1000, 1016.7, 1033.3]) next!(t);
    expect(seconds).toHaveLength(2);
    expect(Math.min(...seconds)).toBeGreaterThan(0.01);
  });
});
