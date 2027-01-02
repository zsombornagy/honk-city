import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { CarDamage } from '../src/game/carDamage';
import type { GameContext } from '../src/game/context';
import { PlayerCar } from '../src/game/playerCar';
import { Stunts } from '../src/game/stunts';
import { CAR_SPECS } from '../src/vehicles/catalog';
import { type Collider, Colliders, makeColliders } from '../src/world/colliders';
import { addIslandColliders } from '../src/world/island';
import { findTunnels } from '../src/world/island/tunnel';
import { makeGround, makeLayout } from '../src/world/plan';

vi.mock('../src/vehicles/carMesh', () => ({
  CarMesh: class {
    root = new THREE.Object3D();
    body = new THREE.Object3D();
    tilt = new THREE.Vector3();
    sitInside() {}
  },
}));

const STEP = 1 / 120,
  idle = { steer: 0, gas: 0, brake: 0, handbrake: false, clutch: 0, shiftUp: false, shiftDown: false };
/** A meadow, and from x = 3 on a mountain with a wall of rock in front. */
const cliff = { height: (x: number) => (x < 3 ? 0 : 30), surface: () => 'grass', hilly: () => true };
const flat = { height: () => 0, surface: () => 'road' };

function player(car: string, ground: object, obstacles: Colliders) {
  const game = {
    ground,
    obstacles,
    stage: { scene: new THREE.Scene() },
    save: { car, colors: {}, parts: {}, setups: {}, stats: {}, gearMode: 'auto' },
  };
  const made = new PlayerCar(game as unknown as GameContext);
  // Sounds, dents and smoke are not what this is about.
  Object.assign(made, { bump: () => {}, hearGears: () => {}, knockAway: () => {} });
  return made;
}
/** Says whether the car came further than `enough` metres. */
function drive(car: PlayerCar, enough: number, seconds: number, controls: Partial<typeof idle>) {
  const { x, z } = car.physics;
  for (let t = 0; t < seconds * 120; t++) {
    car.drive({ ...idle, ...controls }, STEP + 1e-9);
    if (Math.hypot(car.physics.x - x, car.physics.z - z) > enough) return true;
  }
  return false;
}
const escapes = (car: PlayerCar) =>
  [{ brake: 1 }, { brake: 1, steer: 1 }, { gas: 1, steer: -1 }, { gas: 1, steer: 1 }].some((way) =>
    drive(car, 3, 2.5, way),
  );

describe('the picture of the car', () => {
  it('stands still when the car was pushed into a cliff and is put back', () => {
    const car = player('bean', cliff, new Colliders());
    car.physics.place(2, 0, 0);
    car.drive(idle, STEP);
    car.physics.x += 2;
    // One step and a half: a picture between two steps shows the car as far on as it goes.
    car.drive(idle, STEP * 1.5);
    let shown = Number.NaN;
    car.atThisMoment(() => {
      shown = car.physics.x;
    });
    expect(car.physics.x).toBeCloseTo(2, 2);
    expect(shown).toBeCloseTo(2, 2);
  });
});

describe('another paint', () => {
  it('washes off what others have shot at the car, and tells them so', () => {
    const car = player('bean', flat, new Colliders()),
      { mesh } = car as unknown as { mesh: { dispose(): void } },
      order: string[] = [];
    Object.assign(car.mesh, { dispose: () => order.push('new mesh') });
    expect(mesh).toBe(car.mesh);
    (car as unknown as { game: { sound: object } }).game.sound = { setEngine: () => {} };
    car.paintwork = { spots: () => 3, clean: () => order.push('washed') };
    car.change();
    expect(order).toEqual(['washed', 'new mesh']);
  });
});

describe('the engine', () => {
  it('makes the body tremble, but not for somebody who looks from the bonnet', () => {
    const moves = (view: string) => {
      const car = player('bean', flat, new Colliders()),
        { game } = car as unknown as { game: { save: { view: string }; time: number } },
        heights = new Set<number>();
      game.save.view = view;
      for (let i = 0; i < 30; i++) {
        game.time = i / 60;
        car.pose(1 / 60, false);
        heights.add(car.mesh.body.position.y);
      }
      return Math.max(...heights) - Math.min(...heights);
    };
    expect(moves('behind')).toBeGreaterThan(0.005);
    expect(moves('bonnet')).toBe(0);
  });
});

describe('a car that drives through a wood', () => {
  /** Knocks over so many trees, one after the other, always at the same speed. */
  const through = (id: string, trees: number, speed: number, falls = true) => {
    const car = player(id, flat, new Colliders()),
      parts = car as unknown as { game: Record<string, unknown>; knockAway?: (thing: object) => void },
      nothing = () => {};
    // The real ones again: `player` has switched them off.
    delete parts.knockAway;
    delete (car as unknown as { bump?: unknown }).bump;
    Object.assign(parts.game, {
      loose: { knock: () => ({ x: 0, y: 0, z: 2, falls }) },
      sound: { knock: nothing, crash: nothing, breakDown: nothing },
      input: { rumble: nothing },
      effects: { puffs: { add: nothing }, debris: { burst: nothing } },
      hud: { toast: nothing },
    });
    Object.assign(car.mesh, { crash: nothing, breakDown: nothing });
    let slowest = 1,
      told = 0;
    car.bumped.on(() => told++);
    for (let i = 0; i < trees; i++) {
      Object.assign(car.physics, { vx: 0, vz: speed });
      parts.knockAway!({});
      slowest = Math.min(slowest, car.physics.vz / speed);
    }
    return { damage: car.damage, slowest, told, deaf: (car as unknown as { bumpPause: number }).bumpPause > 0 };
  };
  it('gets a little damage from a tree, and is a little slower', () => {
    const { damage, slowest } = through('bean', 1, 20);
    expect(damage).toBeGreaterThan(0.02);
    expect(damage).toBeLessThan(0.15);
    expect(slowest).toBeGreaterThan(0.85);
    expect(slowest).toBeLessThan(0.97);
  });
  it('hears and feels the wall right behind the tree, and the pizza does not mind', () => {
    const { deaf, told } = through('bean', 1, 25);
    expect(deaf).toBe(false);
    expect(told).toBe(0);
  });
  it('is never stopped by them, however many there are', () => {
    for (const { id } of CAR_SPECS) expect(through(id, 60, 30).damage, id).toBeLessThan(1);
  });
  it('does not mind a gentle push, or a fence', () => {
    expect(through('bean', 1, 5).damage).toBe(0);
    expect(through('bean', 20, 25, false).damage).toBe(0);
  });
});

describe('a car across a thin wall', () => {
  /** A wall at z = 0, as thin as that of the tunnel, and perhaps something else. */
  const across = (id: string, z: number, more?: Collider) => {
    const walls = new Colliders();
    // In two pieces, as long walls are
    for (const x of [-10, 10]) walls.add({ x, z: 0, hw: 10, hd: 0.2 });
    if (more) walls.add(more);
    const car = player(id, flat, walls);
    car.physics.place(0, z, 0);
    return car;
  };
  /** The train moves, so it is no wall of the city. */
  const underTrain = (id: string, z: number) => {
    const rails = new Colliders(),
      train = new Colliders();
    train.add({ x: 0, z: 0, hw: 40, hd: 1.42 });
    rails.moving.push((x, z, r) => train.hit(x, z, r));
    const car = player(id, flat, rails);
    car.physics.place(0, z, 0);
    return car;
  };
  it('comes off whatever it stands across, every car at every angle, and slides instead of jumping', () => {
    const wrong: string[] = [];
    let runs = 0;
    for (const { id } of CAR_SPECS)
      for (const thing of ['wall', 'train'])
        for (let yaw = 0; yaw < Math.PI; yaw += Math.PI / 12)
          for (const [x0, z] of [
            [0.3, -0.6],
            [0, -0.3],
            [0, 0.05],
            [0.3, 0.15],
            [0, 0.5],
          ]) {
            const car = thing === 'wall' ? across(id, z) : underTrain(id, z),
              c = car.physics,
              name = `${id}, ${thing}, ${((yaw * 180) / Math.PI).toFixed()} degrees, ${x0}, ${z}`;
            // Two pieces of the wall meet at 0.
            c.place(x0, z, yaw);
            // The first step does not count: only this test puts a car into a wall.
            car.drive(idle, STEP + 1e-9);
            let jump = 0;
            for (let t = 0; t < 480; t++) {
              const before = [c.x, c.z];
              car.drive(idle, STEP + 1e-9);
              jump = Math.max(jump, Math.hypot(c.x - before[0], c.z - before[1]));
            }
            const { x, z: end } = c;
            drive(car, 99, 0.2, {});
            runs++;
            if (jump > 0.2) wrong.push(`${name}: jumps ${jump.toFixed(2)} m`);
            if (Math.hypot(c.x - x, c.z - end) > 0.001) wrong.push(`${name}: trembles`);
            const { length } = car.spec,
              reach = Math.max(length * 0.28, length / 2 - car.spec.width * 0.55) * Math.abs(Math.cos(yaw));
            // Both ends on the same side. Between the ends of a few cars there is just enough room for the wall: they stand over it, and can drive off.
            const free = () => [{ gas: 1 }, { brake: 1 }].every((way) => c.place(x0, z, yaw) ?? drive(car, 5, 6, way));
            if (Math.abs(c.z) < reach && !free()) wrong.push(`${name}: is still across, at ${c.z.toFixed(2)}`);
          }
    expect(runs).toBe(CAR_SPECS.length * 120);
    expect(wrong).toEqual([]);
  }, 30_000);
  it('is hit by a train that comes, however far that came in one picture', () => {
    for (const yaw of [0.3, 0.5, 0.9]) {
      const rails = new Colliders(),
        car = player('bean', flat, rails),
        bump = vi.fn();
      Object.assign(car, { bump });
      car.physics.place(0, 0, yaw);
      const { length, width } = car.spec,
        offset = Math.max(length * 0.28, length / 2 - width * 0.55),
        [x, z] = [Math.sin(yaw) * offset, Math.cos(yaw) * offset],
        train = new Colliders();
      // Its front is almost at the middle of the front end.
      train.add({ x: x - 40.2, z: z + 1, hw: 40, hd: 1.42 });
      rails.moving.push((px, pz, r) => {
        const hit = train.hit(px, pz, r);
        return hit && { ...hit, vx: 27, vz: 0 };
      });
      car.drive(idle, STEP + 1e-9);
      expect(bump.mock.calls[0]?.[0].speed, `${yaw}`).toBeGreaterThan(20);
      expect(car.physics.vx).toBeGreaterThan(20);
    }
  });
  it('is pushed aside by a post at its side, and not held back', () => {
    for (const { id, width, length } of CAR_SPECS) {
      const walls = new Colliders(),
        radius = width * 0.55,
        offset = Math.max(length * 0.28, length / 2 - radius);
      // Beside the front wheel and a little behind it
      walls.add({ x: radius * 0.75, z: offset - radius * 0.4, hw: 0.05, hd: 0.05 });
      const car = player(id, flat, walls);
      car.physics.place(0, 0, 0);
      car.drive(idle, STEP + 1e-9);
      expect(car.physics.x, id).toBeLessThan(-0.05);
      expect(car.physics.z, id).toBeGreaterThan(0);
    }
  });
  it('does not sink into a house when others push it against the wall', () => {
    const car = across('bean', 9, { x: 0, z: 14, hw: 9, hd: 4 });
    for (let t = 0; t < 120; t++) {
      car.physics.z += 0.2;
      car.drive(idle, STEP + 1e-9);
      expect(car.physics.z).toBeLessThan(10 - car.spec.length * 0.4);
    }
  });
  it('is pushed out of a house to its side, also when it is long', () => {
    for (const { id, length } of CAR_SPECS) {
      const walls = new Colliders();
      walls.add({ x: 0, z: 0, hw: 5, hd: 20 });
      const car = player(id, flat, walls);
      car.physics.place(-2, 0, 0);
      drive(car, 99, 2, { gas: 1 });
      expect(car.physics.x, id).toBeLessThan(-5);
      expect(Math.abs(car.physics.z), `${id} ${length}`).toBeLessThan(27);
    }
  });
  it('does not slide into a house on its way', () => {
    const car = across('rocket', -0.9, { x: 0, z: -8, hw: 9, hd: 4 });
    drive(car, 99, 5, { brake: 1 });
    expect(car.physics.z).toBeGreaterThan(-4);
  });
  it('is stopped by a post between its ends while it comes off', () => {
    const car = across('bus', -0.4, { x: 1.4, z: -1.6, hw: 0.3, hd: 0.3 });
    for (let t = 0; t < 360; t++) {
      car.drive(idle, STEP + 1e-9);
      if (t > 60) expect(Math.abs(car.physics.x - 1.4)).toBeGreaterThan(car.spec.width * 0.5);
    }
  });
  it('comes off to the side where its middle is', () => {
    for (const id of ['bean', 'monster', 'bus'])
      for (const side of [-0.3, 0.3]) {
        const walls = new Colliders();
        walls.add({ x: 0, z: 0, hw: 20, hd: 0.2 });
        const car = player(id, flat, walls);
        car.physics.place(0, side, 0);
        drive(car, 99, 3, side > 0 ? { gas: 0.5 } : { brake: 0.5 });
        expect(car.physics.z * Math.sign(side), id).toBeGreaterThan(car.spec.length * 0.4);
      }
  });
  it('is still stopped by a wall in front of it', () => {
    const walls = new Colliders();
    walls.add({ x: 0, z: 12, hw: 20, hd: 0.2 });
    const car = player('monster', flat, walls);
    car.physics.place(0, 0, 0);
    drive(car, 99, 5, { gas: 1 });
    expect(car.physics.z).toBeLessThan(12);
  });
  it('comes out again wherever one drives off the roof of the tunnel', () => {
    const layout = makeLayout(),
      ground = makeGround(layout),
      walls = makeColliders(layout),
      [{ line }] = findTunnels(),
      caught: string[] = [];
    addIslandColliders(walls);
    let runs = 0;
    for (const id of ['bean', 'monster', 'rocket', 'bus'])
      for (const i of [1, 3, 4, -2, -4])
        for (const beside of [-9, 0, 9])
          for (let way = 0; way < 8; way++) {
            const p = line.at(i)!,
              car = player(id, ground, walls);
            car.physics.place(p.x + p.rx * beside, p.z + p.rz * beside, (way * Math.PI) / 4 + 0.2);
            runs++;
            // Whoever is that far away is not beside the roof any more.
            if (!drive(car, 25, 4, { gas: 1 }) && !escapes(car)) caught.push(`${id} from ${i}, ${beside}, way ${way}`);
          }
    expect(runs).toBe(480);
    expect(caught).toEqual([]);
  }, 30_000);
});

describe('on the field of the stadium', () => {
  const quiet = { add() {}, burst() {} },
    nothing = new Proxy({}, { get: () => () => {} });
  it('nothing breaks, not even the gears', () => {
    const wear = (tough: boolean) => {
      const car = player('bean', flat, new Colliders());
      Object.assign((car as unknown as { game: object }).game, {
        sound: nothing,
        hud: nothing,
        input: nothing,
        effects: { puffs: quiet, debris: quiet },
      });
      Object.assign(car.mesh, { crash() {}, breakDown() {} });
      car.tough = tough;
      for (let i = 0; i < 12; i++) (car as unknown as { harm: CarDamage }).harm.wearGears();
      return car.broken;
    };
    expect([wear(false), wear(true)]).toEqual([true, false]);
  });
  it('a jump with the horn is no stunt, and one from a ramp is', () => {
    const far = (hop: boolean, moved = false) => {
      const car = player('rocket', flat, new Colliders()),
        said: string[] = [],
        stats = { bestJump: 0, drift: 0 };
      const game = Object.assign((car as unknown as { game: object }).game, {
        sound: nothing,
        input: nothing,
        effects: { puffs: quiet, skid: quiet, tracks: quiet },
        hud: { toast: (title: string) => said.push(title) },
      });
      Object.assign((game as unknown as { save: object }).save, { stats });
      const stunts = new Stunts(game as unknown as GameContext, car),
        c = car.physics;
      c.place(0, 0, 0);
      c.vz = 20;
      if (hop) car.jump();
      else c.jump();
      if (moved) {
        // Put somewhere else in the middle of it, and then over a ramp
        stunts.update(STEP, 20);
        c.place(0, 0, 0);
        stunts.forgetJump();
        c.vz = 20;
        c.jump();
      }
      for (let t = 0; t < 2; t += STEP) {
        c.step(idle, STEP);
        stunts.update(STEP, 20);
      }
      return stats.bestJump;
    };
    expect(far(false)).toBeGreaterThan(15);
    expect(far(true)).toBe(0);
    expect(far(true, true)).toBeGreaterThan(15);
  });
});

describe('a car in deep water', () => {
  const nothing = new Proxy({}, { get: () => () => {} }),
    swim = (depth: number, limit = Infinity) => {
      const car = player('bean', { ...flat, surface: () => 'ford', depth: () => depth }, new Colliders()),
        drops: number[] = [];
      Object.assign((car as unknown as { game: object }).game, {
        sound: nothing,
        input: nothing,
        hud: nothing,
        effects: { puffs: { add() {} }, spray: { add: (_x: number, y: number) => drops.push(y) } },
      });
      const { game } = car as unknown as { game: GameContext };
      Object.assign(game.save.stats, { bestJump: 0, topSpeed: 0, splashes: 0, drift: 0 });
      const stunts = new Stunts(game, car);
      let swims = 0;
      stunts.onSwim = () => {
        swims++;
      };
      stunts.limit = limit;
      car.physics.place(400, 400, 0);
      for (let t = 0; t < 1; t += STEP) {
        car.physics.step({ ...idle, gas: 1 }, STEP);
        stunts.update(STEP, 2);
      }
      return { car, swims, drops };
    };
  it('is rescued when the water is over the roof, and sooner in a chase', () => {
    expect(swim(1.4).swims).toBe(0);
    expect(swim(1.5).swims).toBe(0);
    expect(swim(1.5, 1.45).swims).toBeGreaterThan(0);
    expect(swim(2.4).swims).toBeGreaterThan(0);
  });
  it('throws up drops where one sees them: at the surface and not at the ground', () => {
    const { drops } = swim(1.4);
    expect(drops.length).toBeGreaterThan(3);
    expect(Math.min(...drops)).toBeGreaterThan(1.3);
  });
  it('is looked at from behind as soon as the eyes of the driver are under water', () => {
    const { car } = swim(0.55),
      { save } = (car as unknown as { game: { save: { view: string } } }).game;
    save.view = 'inside';
    expect(car.view).toBe('inside');
    car.physics.depth = 1.4;
    expect(car.view).toBe('behind');
    save.view = 'far';
    expect(car.view).toBe('far');
  });
});
