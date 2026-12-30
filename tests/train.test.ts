import { describe, expect, it, vi } from 'vitest';
import type { CarInput } from '../src/core/controls';
import { TrainDriver } from '../src/vehicles/trainDriver';
import { BACKWARDS, TOP_SPEED, TrainPhysics } from '../src/vehicles/trainPhysics';
import { Colliders, type Hit } from '../src/world/colliders';
import { isClosed } from '../src/world/island/levelCrossings';
import { stationWalls } from '../src/world/island/stations';
import {
  besideTrack,
  coast,
  freshWater,
  land,
  NETWORK,
  onTrack,
  PLATFORM,
  RAILWAY,
  railsBefore,
} from '../src/world/plan';

vi.mock('../src/world/buildings/sign', () => ({ signMesh: () => ({}) }));

const railway = RAILWAY!,
  { track, stations, crossings } = railway,
  line = { length: track.length, at: railway.at };
const nothing: CarInput = {
  steer: 0,
  gas: 0,
  brake: 0,
  clutch: 0,
  shiftUp: false,
  shiftDown: false,
  handbrake: false,
};
const STEP = 1 / 120;
const drive = (train: TrainPhysics, seconds: number, input: Partial<CarInput>) => {
  for (let t = 0; t < seconds; t += STEP) train.step({ ...nothing, ...input }, STEP);
};

describe('the railway', () => {
  it('ends where it begins, without a corner and without a step', () => {
    const { points } = track,
      first = points[0],
      last = points[points.length - 1];
    expect(Math.hypot(first.x - last.x, first.y - last.y, first.z - last.z)).toBeLessThan(0.01);
    const bends: string[] = [];
    for (let s = 0; s < track.length; s += 5) {
      const a = onTrack(track, s),
        b = onTrack(track, s + 5),
        turn = Math.abs(Math.atan2(a.dx * b.dz - a.dz * b.dx, a.dx * b.dx + a.dz * b.dz));
      if (turn > 0.12) bends.push(`${s}: ${turn}`);
    }
    expect(bends).toEqual([]);
  });
  it('is never steeper than a train can climb', () => {
    const { points } = track,
      steep = points.slice(1).map((p, i) => Math.abs(p.y - points[i].y) / (p.s - points[i].s));
    expect(Math.max(...steep)).toBeLessThan(0.045);
  });
  it('lies on the ground, on dry land, or on the bridge over it', () => {
    const bad: string[] = [];
    for (const p of track.points) {
      if (p.over) {
        if (p.y < land.open(p.x, p.z) && p !== track.points.find((q) => q.over)) bad.push(`bridge ${p.s}`);
      } else if (coast(p.x, p.z) < 8 || freshWater(p.x, p.z) !== undefined) bad.push(`wet ${p.s}`);
      else if (Math.abs(land.height(p.x, p.z, p.y + 1) - p.y) > 0.25) bad.push(`ground ${p.s}`);
    }
    expect(bad).toEqual([]);
  });
  it('meets every road at the same height, and the road is level there', () => {
    expect(crossings).toHaveLength(6);
    for (const { x, y, z, road, roadS } of crossings) {
      for (const p of road.points) if (Math.abs(p.s - roadS) < 5) expect(p.y, road.name).toBeCloseTo(y, 1);
      expect(land.height(x, z, y + 1), road.name).toBeCloseTo(y, 1);
    }
  });
});

describe.each(stations.map((s) => [s.name, s] as const))('the station %s', (_, station) => {
  const walls = new Colliders();
  for (const w of stationWalls()) walls.add(w);
  it('can be reached by car, and there is room for the car', () => {
    for (const { x, y, z } of [station.ring, station.car]) {
      expect(land.height(x, z, y + 1)).toBeCloseTo(y, 1);
      expect(walls.hit(x, z, 2.2, y + 0.5)).toBeUndefined();
    }
    // The way from the yard ends on a real road.
    const gate = station.drive.points[station.drive.points.length - 1];
    expect(NETWORK.nearest(gate).d).toBeLessThan(1);
    // And nothing on it is steeper than a road
    const { points } = station.drive;
    for (let i = 1; i < points.length; i++)
      expect(Math.abs(points[i].y - points[i - 1].y) / (points[i].s - points[i - 1].s)).toBeLessThan(0.12);
  });
  it('lets the train pass its platform, but no car over it', () => {
    for (let k = -24; k <= 24; k += 4) {
      const rails = onTrack(track, station.s + k);
      expect(walls.hit(rails.x, rails.z, 1.5, rails.y + 0.5), `${k}`).toBeUndefined();
      const deck = besideTrack(track, station.s + k, (station.side * (PLATFORM.from + PLATFORM.to)) / 2);
      expect(walls.hit(deck.x, deck.z, 1, deck.y + 0.5), `${k}`).toBeDefined();
    }
  });
});

describe('the train', () => {
  it('gets fast, stops where it should, and goes backwards only when asked twice', () => {
    const train = new TrainPhysics(line, 5);
    train.place(1500);
    drive(train, 40, { gas: 1 });
    expect(train.speed).toBeGreaterThan(TOP_SPEED * 0.8);
    drive(train, 12, { brake: 1 });
    // Whoever still holds the brake stands
    expect(train.speed).toBe(0);
    drive(train, 0.1, {});
    drive(train, 8, { brake: 1 });
    expect(train.speed).toBeLessThan(-2);
    expect(train.speed).toBeGreaterThanOrEqual(-BACKWARDS);
  });
  it('stands on every slope, and climbs every slope', () => {
    const train = new TrainPhysics(line, 5);
    for (let s = 0; s < line.length; s += 60) {
      train.place(s);
      drive(train, 2, {});
      expect(train.speed, `${s}`).toBe(0);
      drive(train, 6, { gas: 1 });
      expect(train.speed, `${s}`).toBeGreaterThan(5);
    }
  });
  it('passes the end of the line without a jump', () => {
    const train = new TrainPhysics(line, 5);
    train.place(line.length - 30);
    let before = { x: train.x, z: train.z };
    for (let t = 0; t < 15; t += STEP) {
      train.step({ ...nothing, gas: 1 }, STEP);
      expect(Math.hypot(train.x - before.x, train.z - before.z)).toBeLessThan(TOP_SPEED * STEP * 1.2);
      before = { x: train.x, z: train.z };
    }
    expect(train.s).toBeLessThan(200);
  });
  it('is driven from station to station when nobody else does it, and waits there', () => {
    const train = new TrainPhysics(line, 5),
      driver = new TrainDriver(
        train,
        stations.map((s) => s.stop),
      ),
      stood: number[] = [];
    train.place(stations[0].stop);
    driver.takeOver(1);
    let still = 0;
    for (let t = 0; t < 420 && stood.length < 7; t += 1 / 60) {
      train.step(driver.drive(Infinity, 1 / 60), 1 / 60);
      still = train.speed === 0 ? still + 1 / 60 : 0;
      if (still > 5 && still < 5 + 1.5 / 60) stood.push(stations.findIndex((s) => Math.abs(s.stop - train.s) < 2));
    }
    expect(stood).toEqual([1, 2, 3, 4, 5, 0, 1]);
  });
  it('has a driver who whistles once at a car on the rails, when it is near', () => {
    const driver = new TrainDriver(new TrainPhysics(line, 5), [3000]),
      heard = (free: number[]) => free.map((f) => driver.warns(f));
    // It was seen from far away first.
    expect(heard([140, 100, 71, 69, 40, 2, 0])).toEqual([false, false, false, true, false, false, false]);
    expect(heard([Infinity, 60, 50])).toEqual([false, true, false]);
  });
  it('sees a car on the rails also when only its nose or its tail is there', () => {
    const s = 1500,
      rails = onTrack(track, s + 100),
      across = Math.atan2(rails.dx, rails.dz) + Math.PI / 2,
      car = (out: number, turn: number, length = 4.7) => ({
        x: rails.x - Math.sin(across) * out,
        z: rails.z - Math.cos(across) * out,
        y: rails.y,
        yaw: across + turn,
        length,
        width: 2,
      });
    expect(railsBefore(s, car(0, 0))).toBeCloseTo(99, 0);
    // At a right angle, with its nose in the way, and with its tail
    for (const turn of [0, Math.PI]) {
      expect(railsBefore(s, car(3.5, turn))).toBeCloseTo(99, 0);
      expect(railsBefore(s, car(4.6, turn, 6.6))).toBeCloseTo(99, 0);
      expect(railsBefore(s, car(4.8, turn))).toBe(Infinity);
    }
    // Along the rails, it only has to be beside them.
    expect(railsBefore(s, car(3.5, Math.PI / 2))).toBe(Infinity);
    expect(railsBefore(s, { ...car(0, 0), y: rails.y + 8 })).toBe(Infinity);
    expect(railsBefore(s + 120, car(0, 0))).toBe(Infinity);
  });
  it('brakes for whoever stands on the rails', () => {
    const train = new TrainPhysics(line, 5),
      driver = new TrainDriver(train, [3000]);
    train.place(1500);
    driver.takeOver(0);
    for (let t = 0; t < 40; t += 1 / 60) train.step(driver.drive(Math.max(0, 1700 - train.s), 1 / 60), 1 / 60);
    expect(train.speed).toBe(0);
    expect(train.s).toBeLessThan(1700);
    expect(train.s).toBeGreaterThan(1680);
  });
});

describe('a level crossing', () => {
  const at = 1000,
    train = (s: number, speed: number) => ({ s, speed, front: 5, tail: 49 });
  it('closes before the train comes, and opens behind it', () => {
    expect(isClosed(at, train(800, 17), 3500)).toBe(false);
    expect(isClosed(at, train(900, 17), 3500)).toBe(true);
    expect(isClosed(at, train(1000, 17), 3500)).toBe(true);
    expect(isClosed(at, train(1045, 17), 3500)).toBe(true);
    expect(isClosed(at, train(1060, 17), 3500)).toBe(false);
  });
  it('stays open for a train that waits at the platform, on either side', () => {
    for (const { stop } of stations)
      for (const c of crossings) expect(isClosed(c.s, train(stop, 0), track.length), `${stop} ${c.s}`).toBe(false);
  });
  it('knows a train that rolls backwards, and the end of the line', () => {
    expect(isClosed(at, train(1080, -6), 3500)).toBe(true);
    expect(isClosed(at, train(1130, -6), 3500)).toBe(false);
    expect(isClosed(20, train(3480, 17), 3500)).toBe(true);
  });
});

describe('something solid that moves', () => {
  it('is found like a wall, and the deeper one of both counts', () => {
    const all = new Colliders(),
      train: Hit = { nx: 1, nz: 0, depth: 0.5, vx: 9, vz: 0 };
    all.add({ x: 0, z: 0, hw: 1, hd: 1 });
    expect(all.hit(1.8, 0, 1)?.depth).toBeCloseTo(0.2);
    all.moving.push((x) => (x > 0 ? train : undefined));
    expect(all.hit(1.8, 0, 1)).toBe(train);
    expect(all.hit(-1.2, 0, 1)?.depth).toBeCloseTo(0.8);
    expect(all.hit(50, 0, 1)).toBe(train);
  });
});
