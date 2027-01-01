import { afterEach, describe, expect, it, vi } from 'vitest';
import { beachThings, watersideWalls } from '../src/world/island/waterside';
import type { MovingBody } from '../src/world/motion';
import {
  atWaterside,
  BAR,
  BEACH,
  BOATS,
  coast,
  doorPath,
  FISHING,
  freshWater,
  land,
  makeLayout,
  planCountry,
  shore,
  waterWays,
} from '../src/world/plan';
import { FLOAT } from '../src/world/propKinds';
import { Props, STANDS } from '../src/world/props';

const country = planCountry(),
  near = (p: { x: number; z: number }, reach: number) =>
    country.props.filter((q) => Math.hypot(q.x - p.x, q.z - p.z) < reach);

describe('the fishing spot at the lake', () => {
  it('is on the bank: dry, but with water right in front of it', () => {
    expect(freshWater(FISHING.x, FISHING.z)).toBeUndefined();
    expect(freshWater(FISHING.x, FISHING.z - 7)).toBeDefined();
    const seat = near(FISHING, 5).find((p) => p.kind === 'angler')!;
    expect(seat.y).toBeCloseTo(land.open(seat.x, seat.z), 3);
  });
  it('has a float that swims, and does not hang over the lake', () => {
    const seat = near(FISHING, 5).find((p) => p.kind === 'angler')!,
      x = seat.x + Math.cos(seat.yaw) * FLOAT.side + Math.sin(seat.yaw) * FLOAT.out,
      z = seat.z - Math.sin(seat.yaw) * FLOAT.side + Math.cos(seat.yaw) * FLOAT.out,
      water = freshWater(x, z)!;
    // Not where the bank is only damp
    expect(land.drawn(x, z) + 0.06).toBeLessThan(water - 0.05);
    expect(Math.abs(seat.y! + STANDS + FLOAT.up - water)).toBeLessThan(0.08);
  });
  it('has a way that leads to Lake Road', () => {
    const { to } = waterWays()[0].path;
    expect(land.roads.near(to.x, to.z)?.road.name).toBe('Lake Road');
  });
});

describe('the bar at the river', () => {
  const bar = country.buildings.find((b) => b.kind === 'bar')!;
  it('is the last building, so that no other one has a new number', () => {
    expect(country.buildings.at(-1)).toBe(bar);
  });
  it('stands on a base, with no gap below it and no meadow on its floor', () => {
    const c = Math.cos(BAR.yaw),
      n = Math.sin(BAR.yaw);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const a = (sx * bar.w) / 2,
          b = (sz * bar.d) / 2,
          ground = land.drawn(bar.x + a * c + b * n, bar.z - a * n + b * c);
        // The land is drawn 6 cm higher, and a floor 17 cm over `y`.
        expect(bar.y! + 0.17).toBeGreaterThan(ground + 0.06);
        expect(bar.y! - (bar.foot ?? 0)).toBeLessThan(ground);
      }
  });
  it('has a way from River Road to its counter', () => {
    const path = doorPath(bar, country)!;
    expect(land.roads.near(path.to.x, path.to.z)?.road.name).toBe('River Road');
  });
  it('has tables on dry land between it and the water', () => {
    const tables = near(BAR, 25).filter((p) => p.kind === 'table' || p.kind === 'chair');
    expect(tables.length).toBeGreaterThan(4);
    for (const { x, z } of tables) {
      expect(x).toBeGreaterThan(BAR.x + bar.w / 2);
      expect(freshWater(x, z), `${x}, ${z}`).toBeUndefined();
      expect(land.roads.near(x, z, 1) ?? land.roads.overAt(x, z, 1)).toBeUndefined();
    }
    expect(freshWater(BAR.x + 28, BAR.z)).toBeDefined();
  });
});

describe('the beach in the south', () => {
  it('lies on the sand, far from the ramps', () => {
    const things = near(BEACH, 12);
    expect(things.some((p) => p.kind === 'parasol')).toBe(true);
    for (const { x, z, kind } of things) expect(shore(x, z), `${kind} at ${x}, ${z}`).toBeLessThan(-1.5);
    for (const r of makeLayout().ramps) expect(Math.hypot(r.x - BEACH.x, r.z - BEACH.z)).toBeGreaterThan(60);
  });
  it('has chairs with their legs on the sand', () => {
    for (const p of near(BEACH, 12)) expect(p.y! + STANDS, p.kind).toBeCloseTo(0.02, 3);
  });
  it('has shells and seaweed on the sand, also where the shore bends', () => {
    const { position } = beachThings().geometry()!.attributes;
    expect(position.count).toBeGreaterThan(500);
    for (let i = 0; i < position.count; i++)
      expect(shore(position.getX(i), position.getZ(i)), `${position.getX(i)}, ${position.getZ(i)}`).toBeLessThan(-0.2);
  });
  it('has a way to the last street that meets no tree', () => {
    const { from, to, wide } = waterWays()[1].path,
      long = Math.hypot(to.x - from.x, to.z - from.z);
    for (const t of makeLayout().trees) {
      const k = Math.max(
          0,
          Math.min(1, ((t.x - from.x) * (to.x - from.x) + (t.z - from.z) * (to.z - from.z)) / long ** 2),
        ),
        d = Math.hypot(t.x - from.x - (to.x - from.x) * k, t.z - from.z - (to.z - from.z) * k);
      expect(d, `tree at ${t.x.toFixed(0)}, ${t.z.toFixed(0)}`).toBeGreaterThan(wide / 2 + 0.3);
    }
  });
});

describe('boats on land', () => {
  it('stop a car, and lie neither in the sea nor in a road', () => {
    for (const { x, z } of BOATS) expect(watersideWalls().some((w) => w.x === x && w.z === z)).toBe(true);
    for (const { x, z } of BOATS) {
      expect(land.roads.near(x, z, 2)).toBeUndefined();
      expect(atWaterside(x, z) || shore(x, z) < -1.5, `${x}, ${z}`).toBe(true);
    }
    expect(coast(BOATS[0].x, BOATS[0].z)).toBeGreaterThan(30);
  });
});

describe('what stands at the bar and does not fly away', () => {
  it('stops a car: the pole of the lights, and the barrel', () => {
    for (const [dx, dz] of [
      [17, 0.2],
      [3.55, -1.2],
    ])
      expect(
        watersideWalls().some((w) => Math.hypot(w.x - BAR.x - dx, w.z - BAR.z - dz) < 0.3),
        `${dx}, ${dz}`,
      ).toBe(true);
  });
});

describe('a thing that is knocked down a slope', () => {
  afterEach(() => vi.unstubAllGlobals());
  const ground = (x: number) => (x > 4 ? 7 : 10);
  it('comes to rest on the ground below, and stands where it was when it is back', () => {
    // Drops of water have a small painted picture. Here nobody sees it.
    const paint = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} };
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => paint }) });
    const props = new Props([{ kind: 'table', x: 0, z: 0, yaw: 0, y: 10 }], ground),
      item = (props as unknown as { items: { x: number; y: number; state: string }[] }).items[0],
      car = { x: -1.2, y: 10, z: 0, vx: 18, vy: 0, vz: 0, r: 1 } as MovingBody;
    props.update(0.02, car);
    for (let t = 0; t < 8; t += 0.02) props.update(0.02, { ...car, vx: 0 });
    expect(item.state).toBe('lying');
    expect(item.x).toBeGreaterThan(4);
    expect(item.y).toBeCloseTo(7.25, 2);
    props.reset('table');
    expect([item.x, item.y]).toEqual([0, 10 + STANDS]);
  });
});
