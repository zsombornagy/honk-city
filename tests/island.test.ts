import { describe, expect, it } from 'vitest';
import { CarPhysics } from '../src/vehicles/carPhysics';
import { CAR_SPECS } from '../src/vehicles/catalog';
import {
  freshWater,
  land,
  makeGround,
  makeLayout,
  NETWORK,
  NODES,
  pathLength,
  route,
  SEA,
  shore,
  TOWNS,
  TUNNEL_HEIGHT,
} from '../src/world/plan';

const ground = makeGround(makeLayout()),
  { roads } = land.roads;
const at = (node: string) => ({ x: NODES[node].at[0], z: NODES[node].at[1] });

describe('the big island', () => {
  it('has roads that a car can climb', () => {
    for (const { name, points, kind } of roads)
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1],
          b = points[i],
          steep = Math.abs(b.y - a.y) / (b.s - a.s);
        expect(steep, `${name} at ${b.x.toFixed()},${b.z.toFixed()}`).toBeLessThan(kind === 'dirt' ? 0.24 : 0.19);
      }
  });
  it('has dry roads', () => {
    for (const { name, points } of roads)
      for (const p of points) {
        if (p.over || shore(p.x, p.z) < 40) continue;
        const where = `${name} at ${p.x.toFixed()},${p.z.toFixed()}`;
        expect(p.y, where).toBeGreaterThan(SEA + 0.8);
        expect(p.y, where).toBeGreaterThan(freshWater(p.x, p.z) ?? -99);
      }
  });
  it('cuts the roads into the land without steps', () => {
    for (const { name, points, half } of roads)
      for (let i = 1; i < points.length - 1; i++) {
        const p = points[i],
          q = points[i + 1];
        // A steep piece next to another road is another matter.
        if (p.over || q.over || points[i - 1].over || shore(p.x, p.z) < 36) continue;
        const nx = (q.z - p.z) / (q.s - p.s),
          nz = -(q.x - p.x) / (q.s - p.s);
        for (const side of [-1, 1]) {
          const x = p.x + nx * half * 0.8 * side,
            z = p.z + nz * half * 0.8 * side;
          expect(Math.abs(ground.height(x, z, p.y) - p.y), `${name} at ${x.toFixed()},${z.toFixed()}`).toBeLessThan(
            1.1,
          );
        }
      }
  });
  it('lets the wheels follow the road where a bridge or a tunnel begins and ends', () => {
    for (const { name, points } of roads)
      for (let i = 2; i < points.length - 2; i++) {
        const near = points.slice(i - 2, i + 2);
        if (!near.some((p) => p.over) || near.every((p) => p.over)) continue;
        const a = points[i],
          b = points[i + 1];
        for (let t = 0; t < 1; t += 0.1) {
          const x = a.x + (b.x - a.x) * t,
            y = a.y + (b.y - a.y) * t,
            z = a.z + (b.z - a.z) * t;
          expect(Math.abs(ground.height(x, z, y + 0.3) - y), `${name} at ${x.toFixed()},${z.toFixed()}`).toBeLessThan(
            0.12,
          );
        }
      }
  });
  it('has two levels at bridges and tunnels', () => {
    const bridge = roads.find((r) => r.name === 'River Road')!.points.filter((p) => p.over === 'bridge'),
      b = bridge[Math.floor(bridge.length / 2)];
    expect(ground.height(b.x, b.z, b.y)).toBeCloseTo(b.y, 1);
    // In the river, also after a small hop
    for (const hop of [4, 2.4, 1.8]) expect(ground.height(b.x, b.z, b.y - hop)).toBeLessThan(b.y - 2.2);
    const tunnel = roads.find((r) => r.name === 'Mole Tunnel')!.points.filter((p) => p.over === 'tunnel'),
      t = tunnel[Math.floor(tunnel.length / 2)];
    expect(ground.height(t.x, t.z, t.y)).toBeCloseTo(t.y, 1);
    expect(ground.height(t.x, t.z, t.y + 60)).toBeGreaterThan(t.y + 40);
  });
  it('can be reached from the city, all of it', () => {
    const home = { x: 0, z: 3 };
    for (const id of Object.keys(NODES)) {
      const path = route(home, at(id)),
        direct = Math.hypot(at(id).x, at(id).z - 3);
      expect(pathLength(path), id).toBeGreaterThanOrEqual(direct - 1);
      expect(pathLength(path), id).toBeLessThan(direct * 3 + 700);
      for (let i = 2; i < path.length - 1; i++)
        expect(
          NETWORK.nearest({ x: (path[i].x + path[i - 1].x) / 2, z: (path[i].z + path[i - 1].z) / 2 }).d,
        ).toBeLessThan(1);
    }
    for (const t of TOWNS) expect(NETWORK.nearest({ x: t.at[0], z: t.at[1] }).d, t.name).toBeLessThan(80);
  });
});

/** Drives along a way by itself, as a careful player would. */
function follow(car: CarPhysics, path: { x: number; z: number }[], seconds: number, fast: number) {
  let next = 1,
    jumps = 0;
  for (let t = 0; t < seconds && next < path.length; t += 1 / 60) {
    const p = path[next];
    if (Math.hypot(p.x - car.x, p.z - car.z) < 9) next++;
    const want = Math.atan2(p.x - car.x, p.z - car.z) - car.yaw,
      turn = Math.atan2(Math.sin(want), Math.cos(want)),
      limit = fast / (1 + Math.abs(turn) * 4);
    car.step(
      {
        steer: Math.max(-1, Math.min(1, -turn * 2.5)),
        gas: car.speed < limit ? 1 : 0,
        brake: car.speed > limit + 3 ? 0.6 : 0,
        clutch: 0,
      } as never,
      1 / 60,
    );
    if (car.airborne) jumps++;
  }
  return { left: path.length - next, jumps };
}

describe('a car on the hills', () => {
  for (const [name, from, to] of [
    ['over the bridge', 'cityN', 'fork'],
    ['up the serpentines', 'foot', 'alp'],
    ['down the pass', 'alp', 'desertGate'],
    ['through the tunnel', 'foot', 'desertGate'],
    ['over the river', 'pondside', 'oldS'],
  ])
    it(`drives ${name}`, () => {
      const road = roads.find((r) => r.from === from && r.to === to)!,
        car = new CarPhysics(CAR_SPECS[0], ground),
        [a, b] = road.points;
      car.place(a.x, a.z, Math.atan2(b.x - a.x, b.z - a.z));
      expect(follow(car, road.points, 240, 17)).toMatchObject({ left: 0 });
      // It arrives a few metres before the end, and some roads still climb there.
      expect(Math.abs(car.y - road.points.at(-1)!.y)).toBeLessThan(1);
    });
  it('stands still on a slope while nobody touches a pedal', () => {
    const { points } = roads.find((r) => r.name === 'Yodel Climb')!,
      p = points[60],
      car = new CarPhysics(CAR_SPECS[0], ground);
    car.place(p.x, p.z, Math.atan2(points[61].x - p.x, points[61].z - p.z));
    for (let i = 0; i < 300; i++) car.step({ steer: 0, gas: 0, brake: 0, clutch: 0 } as never, 1 / 60);
    expect(Math.hypot(car.x - p.x, car.z - p.z)).toBeLessThan(0.5);
  });
});

describe('the mountain above the tunnel', () => {
  const points = roads.flatMap((r) => r.points).filter((p) => p.over === 'tunnel'),
    spots = points.flatMap((p) => [-4, -2, 0, 2, 4].flatMap((x) => [-4, -2, 0, 2, 4].map((z) => [p.x + x, p.z + z])));
  it('has ground everywhere: whoever drives on top is never inside in the next moment', () => {
    let low = 0;
    for (const [x, z] of spots) {
      const over = land.roads.overAt(x, z, 0.6);
      if (over?.over !== 'tunnel') continue;
      const top = land.height(x, z);
      if (land.open(x, z) < over.y + TUNNEL_HEIGHT) low++;
      expect(top).toBeGreaterThanOrEqual(land.open(x, z));
      // Uphill a car is always a little lower than the ground.
      expect(land.height(x, z, top - 0.3)).toBe(top);
      expect(land.height(x, z, over.y + 1)).toBe(over.y);
    }
    // At both ends the mountain is lower than the tunnel. That is where cars fell in.
    expect(low).toBeGreaterThan(50);
  });
  it('carries a car over both ends of the tunnel', () => {
    for (const [end, inside] of [
      [points[0], points[9]],
      [points.at(-1)!, points.at(-10)!],
    ]) {
      const car = new CarPhysics(CAR_SPECS[0], ground);
      car.place(inside.x, inside.z, Math.atan2(end.x - inside.x, end.z - inside.z));
      expect(car.y).toBeGreaterThan(inside.y + TUNNEL_HEIGHT);
      for (let t = 0; t < 1200 && land.roads.overAt(car.x, car.z, 0.6)?.over === 'tunnel'; t++) {
        car.step({ steer: 0, gas: 0.6, brake: 0, clutch: 0 } as never, 1 / 120);
        const over = land.roads.overAt(car.x, car.z, 0.6);
        if (over) expect(car.y).toBeGreaterThan(over.y + TUNNEL_HEIGHT);
      }
      expect(Math.hypot(car.x - end.x, car.z - end.z)).toBeLessThan(12);
    }
  });
});
