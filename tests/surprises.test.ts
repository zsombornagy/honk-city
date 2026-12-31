import { describe, expect, it, vi } from 'vitest';
import { RELEASES } from '../src/rules/releases';
import { newSave } from '../src/rules/save';
import { allFound, discover, foundSurprises, SURPRISE_REWARD, SURPRISES } from '../src/rules/surprises';
import { Colliders } from '../src/world/colliders';
import { makeBricks } from '../src/world/hideouts/bricks';
import { Cats } from '../src/world/hideouts/cats';
import { Cubes } from '../src/world/hideouts/cubes';
import { addIslandColliders, plants } from '../src/world/island';
import {
  catPlaces,
  fromYard,
  HIDEOUTS,
  inHideout,
  inYard,
  land,
  makeGround,
  makeLayout,
  onRoad,
  PLOT,
  planCountry,
  YARD,
} from '../src/world/plan';

const layout = makeLayout();
const cats = catPlaces(layout.buildings, planCountry().buildings);
const car = (x: number, z: number, vx = 0, vz = 0) => ({ x, y: land.drawn(x, z), z, vx, vz, r: 1.2 });
const DT = 1 / 60;
const solid = new Colliders();
addIslandColliders(solid);

describe('the hiding places', () => {
  it.each(Object.entries(HIDEOUTS))(
    '%s is on dry, flat land without a road, a house or a tree',
    (_, { x, z, free }) => {
      const heights: number[] = [];
      for (let i = 0; i < 24; i++)
        for (const r of [0, 0.5, 0.95]) {
          const px = x + Math.sin(i) * free * r,
            pz = z + Math.cos(i) * free * r;
          expect(solid.hit(px, pz, 0.5), `something stands at ${px} ${pz}`).toBeUndefined();
          expect(land.roads.near(px, pz, 0), `a road at ${px} ${pz}`).toBeUndefined();
          heights.push(land.drawn(px, pz));
        }
      expect(Math.min(...heights)).toBeGreaterThan(1);
      expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(2.5);
      const [i, j] = [Math.floor(x / PLOT), Math.floor(z / PLOT)],
        all = [-1, 0, 1].flatMap((a) => [-1, 0, 1].flatMap((b) => plants.plot(i + a, j + b)));
      expect(all.filter((p) => Math.hypot(p.x - x, p.z - z) < free)).toEqual([]);
    },
  );
  it('knows the inside of the yard, also turned', () => {
    const { x, z, yaw } = HIDEOUTS.yard;
    expect(inYard(x, z)).toBe(true);
    const front = fromYard(x + Math.sin(yaw) * YARD.half, z + Math.cos(yaw) * YARD.half);
    expect(front[0]).toBeCloseTo(0);
    expect(front[1]).toBeCloseTo(YARD.half);
    expect(inYard(x + Math.sin(yaw) * (YARD.half + 1), z + Math.cos(yaw) * (YARD.half + 1))).toBe(false);
    expect(inHideout(x, z)).toBe(true);
    expect(inHideout(0, 0)).toBe(false);
  });
  it('has cats in the city and on the island, and none in a house', () => {
    expect(cats.length).toBeGreaterThan(12);
    expect(cats.length).toBeLessThan(60);
    const houses = [...layout.buildings, ...planCountry().buildings];
    for (const c of cats)
      for (const b of houses) {
        const a = b.yaw ?? 0,
          dx = c.x - b.x,
          dz = c.z - b.z,
          p = Math.abs(dx * Math.cos(a) - dz * Math.sin(a)),
          q = Math.abs(dx * Math.sin(a) + dz * Math.cos(a)),
          [w, d] = b.facing % 2 ? [b.d, b.w] : [b.w, b.d];
        expect(p < w / 2 && q < d / 2, `${c.x} ${c.z} in ${b.kind} ${b.x} ${b.z}`).toBe(false);
      }
  });
});

describe('loose blocks', () => {
  /** Drives straight through the middle, at 15 m/s. */
  function drive(update: (dt: number, c: ReturnType<typeof car>) => unknown, x: number, z: number) {
    const c = car(x, z - 25, 0, 15);
    for (let t = 0; t < 4; t += DT) {
      c.z += c.vz * DT;
      c.y = land.drawn(c.x, c.z);
      update(DT, c);
    }
    c.vz = 0;
    for (let t = 0; t < 5; t += DT) update(DT, c);
  }
  it('fall when a car drives through, come to rest on the ground, and are built up when nobody is there', () => {
    const wall = makeBricks(),
      { x, z } = HIDEOUTS.bricks;
    wall.update(DT, car(x, z - 25));
    expect(wall.fallen).toBe(0);
    drive((dt, c) => wall.update(dt, c), x, z);
    expect(wall.fallen).toBeGreaterThan(8);
    expect(wall.fallen).toBeLessThan(wall.count);
    expect(wall.deepest).toBeLessThan(0.05);
    wall.update(DT, car(x, z - 200));
    expect(wall.fallen).toBe(0);
  });
  it('fly when a car hits them, and do not only fall down', () => {
    // The same chance in every run
    let n = 1;
    const chance = vi.spyOn(Math, 'random').mockImplementation(() => {
      n = (n * 16807) % 2147483647;
      return n / 2147483647;
    });
    const wall = makeBricks(),
      { x, z } = HIDEOUTS.bricks;
    let high = 0,
      through = 0;
    drive(
      (dt, c) => {
        wall.update(dt, c);
        high = Math.max(high, wall.thrown.high);
        through += wall.inside(c);
      },
      x,
      z,
    );
    expect(wall.thrown.far).toBeGreaterThan(5);
    expect(high).toBeGreaterThan(3);
    // Nothing that flies is driven through.
    expect(through).toBeLessThan(10);
    chance.mockRestore();
  });
  it('slow a car down, but do not stop it', () => {
    const wall = makeBricks(),
      { x, z } = HIDEOUTS.bricks;
    let keep = 1;
    drive((dt, c) => (keep *= wall.update(dt, c)), x, z);
    expect(keep).toBeLessThan(0.95);
    expect(keep).toBeGreaterThan(0.4);
  });
  it('do not hang in the air when what they lie on is gone', () => {
    const cubes = new Cubes(),
      { x, z } = HIDEOUTS.cubes;
    let gems = 0;
    cubes.blocks.onLoose = (b) => {
      if (cubes.isGem(b)) gems++;
    };
    drive((dt, c) => cubes.blocks.update(dt, c), x, z);
    expect(gems).toBe(1);
    expect(cubes.blocks.fallen).toBeGreaterThan(20);
    expect(cubes.blocks.hanging).toBe(0);
  });
});

describe('trees out of cubes', () => {
  it('have nothing left in the air when the trunk is gone', () => {
    const { blocks } = new Cubes(),
      { x, z } = HIDEOUTS.cubes;
    blocks.update(DT, car(x, z));
    expect(blocks.hanging).toBe(0);
    for (const [dx, dz] of [
      [-9, -9],
      [-13, -3],
      [13, 2],
      [8, 10],
      [-3, 13],
      [3, -14],
    ]) {
      const c = car(x + dx, z + dz - 8, 0, 12),
        before = blocks.fallen;
      for (; c.z < z + dz + 8; c.z += c.vz * DT) blocks.update(DT, { ...c, y: land.drawn(c.x, c.z) });
      expect(blocks.fallen, `the tree at ${dx} ${dz}`).toBeGreaterThan(before);
      expect(blocks.hanging, `the tree at ${dx} ${dz}`).toBe(0);
    }
  });
});

describe('cats', () => {
  it('do not live on a road', () => {
    for (const { x, z } of cats) {
      expect(land.roads.near(x, z, 0.4), `island ${x} ${z}`).toBeUndefined();
      expect(onRoad(x, z), `city ${x} ${z}`).toBe(false);
    }
  });
  it('lie on top of the paving', () => {
    const ground = makeGround(layout);
    for (const { x, y, z, yaw } of cats)
      for (const out of [0, 0.5])
        expect(y - ground.height(x + Math.sin(yaw) * out, z + Math.cos(yaw) * out)).toBeGreaterThan(-0.05);
  });
  it('do not go home while a car stands there', () => {
    const all = new Cats(cats, () => undefined),
      home = cats[0],
      c = { ...car(home.x, home.z - 15, 0, 6), y: home.y };
    for (; c.z < home.z; c.z += c.vz * DT) all.update(DT, c);
    c.vz = 0;
    for (let t = 0; t < 30; t += DT) {
      all.update(DT, c);
      expect(Math.hypot(all.cats[0].x - c.x, all.cats[0].z - c.z)).toBeGreaterThan(c.r + 0.4);
    }
    c.x += 12;
    for (let t = 0; t < 15; t += DT) all.update(DT, c);
    expect(all.cats[0].state).toBe('rest');
    expect(Math.hypot(all.cats[0].x - home.x, all.cats[0].z - home.z)).toBeLessThan(0.3);
  });
  it('that were pushed gently go home as well', () => {
    const all = new Cats(cats, () => undefined),
      home = cats[0],
      c = { ...car(home.x + 0.3, home.z - 5, 0, 1.5), y: home.y };
    for (; c.z < home.z + 1; c.z += c.vz * DT) all.update(DT, c);
    c.x += 12;
    for (let t = 0; t < 15; t += DT) all.update(DT, c);
    expect(Math.hypot(all.cats[0].x - home.x, all.cats[0].z - home.z)).toBeLessThan(0.3);
  });
  it('are never under a car, whatever its speed', () => {
    const all = new Cats(cats, () => undefined);
    for (const speed of [4, 12, 30])
      for (const [i, home] of cats.entries()) {
        const c = { ...car(home.x, home.z - 20, 0, speed), y: home.y };
        let least = 9;
        while (c.z < home.z + 12) {
          c.z += speed * DT;
          all.update(DT, c);
          const cat = all.cats[i];
          if (cat.up < 1.6) least = Math.min(least, Math.hypot(cat.x - c.x, cat.z - c.z));
        }
        expect(least, `${speed} m/s, cat ${i}`).toBeGreaterThan(0.9);
        // Far away they go home at once.
        all.update(DT, car(home.x, home.z - 500));
        all.update(DT, car(home.x + 500, home.z));
      }
  });
  it('jump at a horn, are offended, and go home', () => {
    const all = new Cats(cats, () => undefined),
      [home] = cats,
      seen = new Set<string>();
    all.update(DT, car(home.x + 8, home.z));
    all.honk(home.x + 8, home.z);
    for (let t = 0; t < 12; t += DT) {
      all.update(DT, car(home.x + 8, home.z));
      seen.add(all.cats[0].state);
    }
    expect([...seen]).toEqual(expect.arrayContaining(['leap', 'huff', 'rest']));
    expect(Math.hypot(all.cats[0].x - home.x, all.cats[0].z - home.z)).toBeLessThan(0.3);
  });
});

describe('finding something', () => {
  it('counts once, and pays once', () => {
    const save = newSave(),
      { money } = save;
    expect(discover(save, 'cat')).toBe(true);
    expect(discover(save, 'cat')).toBe(false);
    expect(save.surprises).toEqual(['cat']);
    expect(save.money).toBe(money + SURPRISE_REWARD);
    expect(foundSurprises([...save.surprises, 'from-a-newer-game'])).toEqual([SURPRISES.cat]);
    expect(allFound(save.surprises)).toBe(false);
    expect(allFound(Object.keys(SURPRISES))).toBe(true);
  });
  it('is not spoiled by the news', () => {
    const news = JSON.stringify(RELEASES.map((r) => [r.title, r.news.map((n) => n.text)]));
    for (const { name } of Object.values(SURPRISES)) expect(news).not.toContain(name);
    // The Kettle Express is no secret. The other one is.
    expect(news).not.toMatch(
      /\b(cats?|owls?|brooms?|cubes?|toys?|(small|little|tiny) trains?|junction|yard|letters?)\b/i,
    );
  });
});

describe('a long car', () => {
  const bus = (x: number, z: number, vx = 0, vz = 0) => ({ ...car(x, z, vx, vz), r: 1.4, long: { x: 0, z: 1.9 } });
  it('is never above a cat, also not with its nose', () => {
    const all = new Cats(cats, () => undefined),
      { x, z } = cats[0];
    // The nose stops above the cat.
    for (let t = 0; t < 1; t += DT) all.update(DT, { ...bus(x + 0.3, z - 1.9), y: cats[0].y });
    const cat = all.cats[0];
    expect(Math.hypot(cat.x - x - 0.3, cat.z - z)).toBeGreaterThan(1.8);
  });
  it('knocks over bricks with its nose', () => {
    const { x, z } = HIDEOUTS.bricks;
    // The first place on the way to the wall where the nose touches a brick; the middle is still far from it.
    const first = (long: boolean) => {
      for (let away = 24; away > -12; away -= 0.1) {
        const bricks = makeBricks();
        const body = bus(x, z - away, 0, 5);
        bricks.update(DT, long ? body : { ...body, long: undefined });
        if (bricks.fallen) return away;
      }
      return -99;
    };
    expect(first(true) - first(false)).toBeCloseTo(1.9, 0);
  });
});
