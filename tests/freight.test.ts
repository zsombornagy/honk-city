import { describe, expect, it, vi } from 'vitest';
import { FreightYard } from '../src/game/freightYard';
import { TrainTrips } from '../src/game/trainTrips';
import { EGGS, FREIGHT_COINS, Freight, FURTHER, GOODS, goalOf, placeOf, wantedAt } from '../src/rules/freight';
import { newSave } from '../src/rules/save';
import { HOOK_OVER } from '../src/vehicles/freightMesh';
import { Train } from '../src/vehicles/train';
import { CARS } from '../src/vehicles/trainMesh';
import { Colliders } from '../src/world/colliders';
import { plants } from '../src/world/island';
import { craneWalls } from '../src/world/island/cranes';
import { RAIL_TOP } from '../src/world/island/tracks';
import {
  besideTrack,
  land,
  NETWORK,
  onCraneGround,
  Plants,
  planCountry,
  RAILWAY,
  WAGGON_BEHIND,
} from '../src/world/plan';

vi.mock('../src/effects/marker', () => ({
  Marker: class {
    group = { visible: true };
    set() {}
    update() {}
  },
}));
vi.mock('../src/world/buildings/sign', () => ({ signMesh: () => ({}) }));

const all = GOODS.map((_, i) => i);
const numberOf = (care: string) => GOODS.findIndex((g) => g.care === care);

describe('the goods train', () => {
  it('has goods for every station, and each of them has a station that waits for it', () => {
    expect(GOODS).toHaveLength(RAILWAY!.stations.length);
    for (const goods of all) expect(wantedAt(goalOf(goods))).toBe(goods);
    expect(new Set(all.map(goalOf)).size).toBe(GOODS.length);
  });
  it('never has two loads on the same place, all around the island', () => {
    const freight = new Freight();
    for (let stop = 0; stop < 20; stop++) {
      const station = stop % GOODS.length,
        there = freight.unload(station);
      expect(!!there, `stop ${stop}`).toBe(stop >= FURTHER);
      freight.load(station);
      const places = freight.aboard.map(placeOf);
      expect(new Set(places).size).toBe(places.length);
    }
    expect(freight.aboard).toHaveLength(FURTHER);
  });
  it('unloads only where somebody waits for it', () => {
    const freight = new Freight();
    freight.load(0);
    expect(freight.unload(1)).toBeUndefined();
    expect(freight.unload(2)).toBeUndefined();
    expect(freight.unload(3)?.goods).toBe(GOODS[0]);
    expect(freight.unload(3)).toBeUndefined();
  });
  it('breaks eggs when somebody brakes hard, and none with a soft foot', () => {
    const number = numberOf('fragile'),
      arrive = (braking: number) => {
        const freight = new Freight();
        freight.load(number);
        // From top speed to standing
        for (let speed = 27; speed > 0; speed -= braking / 60) freight.ride(1 / 60, braking);
        return { text: freight.text, ...freight.unload(goalOf(number))! };
      };
    expect(arrive(2.5)).toMatchObject({ coins: FREIGHT_COINS, word: 'Not one egg is broken!' });
    const hard = arrive(4.2);
    expect(hard.coins).toBeLessThan(FREIGHT_COINS);
    expect(hard.coins).toBeGreaterThan(0);
    expect(hard.text).toMatch(/^🥚 \d+\/12$/);
    expect(hard.word).toBe(`${hard.text.slice(3).split('/')[0]} of ${EGGS} eggs are whole.`);
  });
  it('feels the same foot on every screen, and lets somebody with a key for the brake tap it', () => {
    const number = numberOf('fragile'),
      whole = (braking: (frame: number) => number, hz: number) => {
        const freight = new Freight();
        freight.load(number);
        for (let frame = 0; frame < 8 * hz; frame++) freight.ride(1 / hz, braking(frame));
        return freight.text;
      };
    // At 240 Hz every second frame has a whole step of the physics, and the others have none.
    expect(whole((frame) => (frame % 2 ? 5 : 0), 240)).toBe('🥚 12/12');
    expect(whole(() => 2.5, 60)).toBe('🥚 12/12');
    // A third of a second on, a third of a second off
    expect(whole((frame) => (Math.floor(frame / 20) % 2 ? 0 : 4.2), 60)).toBe('🥚 12/12');
    expect(whole(() => 4.2, 60)).not.toBe('🥚 12/12');
  });
  it('lets ice melt by the second, and pays a little also for a puddle', () => {
    const number = numberOf('melts'),
      after = (seconds: number) => {
        const freight = new Freight();
        freight.load(number);
        for (let t = 0; t < seconds; t++) freight.ride(1, 0);
        return freight.unload(goalOf(number))!.coins;
      };
    expect(after(60)).toBeLessThan(after(0));
    expect(after(0)).toBe(FREIGHT_COINS);
    expect(after(5000)).toBeGreaterThan(0);
  });
  it('is slower to start with stones', () => {
    const freight = new Freight();
    expect(freight.strength).toBe(1);
    freight.load(numberOf('heavy'));
    expect(freight.strength).toBeLessThan(0.8);
    expect(freight.strength).toBeGreaterThan(0.5);
  });
  it('tells others in one number what lies there', () => {
    const mine = new Freight(),
      theirs = new Freight();
    for (const goods of [0, 2, 5]) mine.load(goods);
    theirs.load(1);
    theirs.code = mine.code;
    expect(theirs.aboard).toEqual([0, 2, 5]);
    theirs.code = 0;
    expect(theirs.aboard).toEqual([]);
  });
});

describe('the cranes', () => {
  const { track, at, stations } = RAILWAY!;
  /** The train stands at a station, and its yard looks on. */
  const standAt = (station: number) => {
    const train = new Train({ length: track.length, at }, RAIL_TOP),
      freight = new Freight(),
      down: number[][] = [],
      yard = new FreightYard(freight, train, (x, z) => down.push([x, z])),
      go = (number: number) => train.pose.place(stations[number].stop),
      wait = (seconds: number, each?: () => void) => {
        for (let t = 0; t < seconds; t += 1 / 30) {
          yard.update(1 / 30, train.pose);
          each?.();
        }
      },
      where = (goods: number) => yard.root.children[goods].position;
    go(station);
    return { train, freight, down, go, wait, where };
  };
  const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

  it('stand where the goods waggon stops', () => {
    expect(CARS[3].ahead).toBe(-WAGGON_BEHIND);
    for (const [i, { crane }] of stations.entries()) {
      const { train } = standAt(i);
      expect(apart(crane, train.waggonPlace(1))).toBeLessThan(5);
    }
  });
  it('stand on flat and dry land, off the roads, and leave room for the train', () => {
    const walls = new Colliders();
    for (const w of craneWalls()) walls.add(w);
    for (const { name, crane, stack, drop, s, side } of stations) {
      for (const p of [crane, stack, drop]) {
        expect(Math.abs(land.height(p.x, p.z) - crane.y), name).toBeLessThan(0.3);
        expect(NETWORK.nearest(p).d, name).toBeGreaterThan(8);
        expect(walls.hit(p.x, p.z, 0.5, p.y + 0.5), name).toBeDefined();
      }
      // Also between the crane and the rails there is no way through its foot.
      const foot = besideTrack(track, s + 24 - WAGGON_BEHIND, -side * 4);
      expect(walls.hit(foot.x, foot.z, 0.1, foot.y + 0.5), name).toBeDefined();
      for (let k = -40; k <= 30; k += 2) {
        const p = besideTrack(track, s + k, 0);
        expect(walls.hit(p.x, p.z, 1.5, p.y + 0.5), `${name} ${k}`).toBeUndefined();
      }
    }
  });
  it('lift the goods on the waggon, and bring down what somebody waits for', () => {
    const { train, freight, go, wait, where, down } = standAt(0);
    wait(0.1);
    expect(apart(where(0), stations[0].stack)).toBeLessThan(0.01);
    freight.load(0);
    let highest = 0;
    wait(4, () => {
      highest = Math.max(highest, where(0).y);
    });
    expect(highest).toBeGreaterThan(train.waggonPlace(0).y + 1);
    expect(where(0).distanceTo(train.waggonPlace(0) as never)).toBeLessThan(0.01);
    expect(down).toHaveLength(1);
    // It rides along.
    go(3);
    wait(0.1);
    expect(where(0).distanceTo(train.waggonPlace(0) as never)).toBeLessThan(0.01);
    freight.unload(3);
    wait(4);
    expect(apart(where(0), stations[3].drop)).toBeLessThan(0.01);
    // When the train has gone, somebody brings new ones to their own station.
    go(4);
    wait(0.1);
    expect(apart(where(0), stations[0].stack)).toBeLessThan(0.01);
  });
  it.each(stations.map((_, i) => i))(
    'first bring the old load down and then the new one up, at station %i',
    (station) => {
      // Both belong on the same place, and a crane has only one hook.
      const { train, freight, go, wait, where } = standAt(goalOf(station)),
        old = wantedAt(station);
      freight.code = 2 ** old;
      wait(0.1);
      go(station);
      wait(0.1);
      freight.unload(station);
      freight.load(station);
      let closest = Infinity;
      wait(8, () => {
        closest = Math.min(closest, where(old).distanceTo(where(station)));
      });
      expect(closest).toBeGreaterThan(3);
      expect(apart(where(old), stations[station].drop)).toBeLessThan(0.01);
      expect(where(station).distanceTo(train.waggonPlace(placeOf(station)) as never)).toBeLessThan(0.01);
    },
  );
  it('let go when the train is suddenly somewhere else', () => {
    const { train, freight, go, wait, where } = standAt(1);
    freight.load(1);
    wait(1);
    go(3);
    let furthest = 0;
    wait(1, () => {
      furthest = Math.max(furthest, where(1).distanceTo(train.waggonPlace(1) as never));
    });
    expect(furthest).toBeLessThan(0.01);
  });
  it('have no plant on their ground, no field and no house', () => {
    const on = Plants.squares().flatMap(([a, b]) => plants.plot(a, b).filter((p) => onCraneGround(p.x, p.z)));
    expect(on).toEqual([]);
    for (const { name, crane, stack, drop } of stations)
      for (const p of [crane, stack, drop]) {
        expect(onCraneGround(p.x, p.z), name).toBe(true);
        expect(planCountry().taken(p.x, p.z), name).toBe(false);
      }
  });
  it('do not keep a train that is in a hurry, and lose nothing', () => {
    const { train, freight, wait, where } = standAt(5);
    freight.load(5);
    wait(1);
    let widest = 0;
    train.pose.speed = 3;
    wait(3, () => {
      train.glide(1 / 30);
      widest = Math.max(widest, apart(where(5), stations[5].crane));
    });
    expect(where(5).distanceTo(train.waggonPlace(2) as never)).toBeLessThan(0.3);
    expect(widest).toBeLessThan(20);
  });
  it('show at once what another computer tells', () => {
    const { train, freight, go, wait, where } = standAt(1);
    go(3);
    freight.code = 2 ** 1;
    wait(0.1);
    expect(where(1).distanceTo(train.waggonPlace(1) as never)).toBeLessThan(0.01);
  });
  it('reach every place with a rope that hangs down', () => {
    for (const [i, { crane }] of stations.entries()) {
      const { train } = standAt(i);
      for (const place of [0, 1, 2])
        expect(crane.y + 6.6).toBeGreaterThan(train.waggonPlace(place).y + HOOK_OVER + 1.5);
    }
  });
});

describe('whoever drives the train in a room', () => {
  const quiet: object = new Proxy({}, { get: () => () => undefined });
  const trips = () => {
    const save = newSave(),
      game = {
        save,
        time: 1,
        sound: quiet,
        hud: quiet,
        effects: { puffs: quiet },
        stage: { scene: { add() {} }, camera: { position: { x: 0, y: 0, z: 0 } } },
        obstacles: { moving: [] },
        ground: { height: () => 0 },
        input: { wayOut: 'E' },
        store() {},
      },
      player = {
        ride: undefined as unknown,
        physics: { x: 0, y: 0, z: 0, yaw: 0 },
        spec: { length: 4, width: 2 },
        outline: [],
        board(ride: unknown) {
          player.ride = ride;
        },
      },
      crossings = { update() {}, bell: () => 1e9 },
      train = new TrainTrips(game as never, player as never, { crossings, cars: () => [] } as never);
    /** Stands at the next stations, one after the other. */
    const stopAt = (...numbers: number[]) => {
      for (const number of numbers) {
        train.train.pose.place(RAILWAY!.stations[number].stop);
        for (let t = 0; t < 1; t += 1 / 30) train.update(1 / 30);
      }
    };
    return { save, player, train, stopAt };
  };
  it('gets goods and coins for them, also when another computer leads', () => {
    for (const elsewhere of [false, true]) {
      const { save, train, stopAt } = trips();
      train.setElsewhere(elsewhere);
      train.board(0);
      expect(train.freight.aboard).toEqual([0]);
      stopAt(1, 2, 3);
      expect(train.freight.aboard).toEqual([1, 2, 3]);
      expect(save.stats.loads).toBe(1);
      expect(save.money).toBeGreaterThan(FREIGHT_COINS);
    }
  });
  it('decides alone what lies on the waggon: nobody else does, and looking on is not paid', () => {
    const { save, train, stopAt } = trips();
    train.setElsewhere(true);
    train.freight.code = 2;
    stopAt(1, 2, 3);
    expect(train.freight.aboard).toEqual([1]);
    expect(save.stats.loads).toBe(0);
  });
});
