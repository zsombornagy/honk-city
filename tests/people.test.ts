import { describe, expect, it } from 'vitest';
import { makeColliders } from '../src/world/colliders';
import { type MovingBody, wholeOf } from '../src/world/motion';
import { People } from '../src/world/people';
import { way } from '../src/world/people/walker';
import { BLOCK_HALF, makeLayout } from '../src/world/plan';

const DT = 1 / 60,
  layout = makeLayout(),
  obstacles = makeColliders(layout),
  nobody: MovingBody = { x: 900, y: 0, z: 900, vx: 0, vz: 0, r: 1 },
  makePeople = () => new People(layout, 60, { height: () => 0 }, (x, z, r, y) => obstacles.hit(x, z, r, y)),
  SIZES = { small: { length: 3.5, width: 1.7 }, bus: { length: 9.6, width: 2.4 } };
/** Metres from somebody to the metal of a car. */
const gap = (p: { x: number; z: number }, car: MovingBody) => {
  const { long = { x: 0, z: 0 } } = car;
  let least = Infinity;
  for (let k = -1; k <= 1; k += 0.05)
    least = Math.min(least, Math.hypot(p.x - car.x - long.x * k, p.z - car.z - long.z * k) - car.r);
  return least;
};

describe('people and a car that is parked on the pavement', () => {
  for (const [name, size] of Object.entries(SIZES))
    for (const turned of [0, 0.5, Math.PI / 2])
      it(`go around it and never through it: ${name}, turned by ${turned.toFixed(1)}`, () => {
        // In the middle of one side of the block where the first ones live
        const block = layout.blocks[3],
          car = wholeOf(size, { x: block.x, y: 0, z: block.z - BLOCK_HALF + 1.7, vx: 0, vz: 0, yaw: turned }),
          people = makePeople(),
          side = people.walkers.map(() => new Set<number>());
        let closest = Infinity;
        for (let t = 0; t < 150; t += DT) {
          people.update(DT, t, { ...nobody, x: block.x, z: block.z - 60 }, [], [car]);
          if (t < 5) continue;
          people.walkers.forEach((p, i) => {
            if (Math.abs(p.z - car.z) > 9 || Math.abs(p.x - car.x) > 25) return;
            closest = Math.min(closest, gap(p, car));
            if (Math.abs(p.x - car.x) > 7) side[i].add(Math.sign(p.x - car.x));
          });
        }
        expect(closest).toBeGreaterThan(0.2);
        // And they get past it.
        expect(side.filter((s) => s.size === 2).length).toBeGreaterThan(0);
      });
});

describe('somebody who is hit by a car', () => {
  it('rolls over the ground and not through it, with every hand and foot', () => {
    const people = makePeople(),
      // Two metres in front of somebody, and fast
      [who] = people.walkers,
      car = { ...nobody, x: who.x + 1.2, z: who.z, vx: -18, r: 1.3 };
    let deepest = 0,
      rolled = 0;
    for (let t = 0; t < 4; t += DT) {
      people.update(DT, t, t < 0.1 ? car : { ...car, x: who.x + 12, vx: 0 });
      const all = people.inspect().filter((p) => p.state === 'tumble' || p.state === 'flat');
      rolled += all.length;
      for (const p of all) deepest = Math.max(deepest, p.under);
    }
    expect(rolled).toBeGreaterThan(60);
    expect(deepest).toBeLessThan(0.05);
  });
});

describe('somebody in the way of the police', () => {
  it('leaps aside and is not pushed along in front of the car', () => {
    const people = makePeople(),
      [who] = people.walkers,
      police = (x: number): MovingBody => wholeOf(SIZES.small, { x, y: 0, z: who.z, vx: 20, vz: 0, yaw: Math.PI / 2 });
    const states = new Set<string>();
    let furthest = 0;
    for (let t = 0; t < 1.5; t += DT) {
      people.update(DT, t, { ...nobody, x: who.x, z: who.z + 30 }, [], [police(who.x - 15 + t * 20)]);
      const [p] = people.inspect(0);
      states.add(p.state);
      furthest = Math.max(furthest, Math.abs(p.x - who.x));
    }
    expect([...states].some((s) => s === 'jump' || s === 'tumble')).toBe(true);
    expect(furthest).toBeLessThan(8);
  });
});

describe('the bodies with joints', () => {
  it('go to whoever is near, also after a jump to the other end of the world', () => {
    const people = makePeople(),
      joints = () =>
        (people as unknown as { list: { body?: unknown; x: number; z: number }[] }).list.filter((p) => p.body),
      [who] = people.walkers,
      there = { ...nobody, x: who.x + 6, z: who.z + 6 };
    people.update(DT, 0, there);
    expect(joints().length).toBeGreaterThan(0);
    // Far away from everybody, in one moment
    people.update(DT, 1, { ...nobody, x: 9000, z: 9000 });
    expect(joints()).toHaveLength(0);
    people.update(DT, 2, there);
    expect(joints().length).toBeGreaterThan(0);
  });
});

describe('people with something to do', () => {
  type Busy = { x: number; z: number; does?: string; friend?: Busy; mesh: { rotation: { y: number } }; state: string };
  const watch = (seconds: number, each: (list: Busy[], t: number) => void, alone?: number) => {
    const people = makePeople(),
      list = (people as unknown as { list: Busy[] }).list,
      // Where two live who walk together, or somebody who walks alone
      pair = alone === undefined ? list.find((p) => p.friend)! : list.filter((p) => !p.friend)[alone],
      here = { ...nobody, x: pair.x + 12, z: pair.z + 12 };
    for (let t = 0; t < seconds; t += DT) {
      people.update(DT, t, here);
      each(list, t);
    }
  };
  it('walk in pairs, side by side', () => {
    let together = 0,
      apart = 0;
    watch(60, (list, t) => {
      if (t < 5) return;
      for (const p of list)
        if (p.friend && p.state === 'walk') {
          const d = Math.hypot(p.x - p.friend.x, p.z - p.friend.z);
          if (d > 0.5 && d < 2) together++;
          else apart++;
        }
    });
    expect(together).toBeGreaterThan(1000);
    // Around a corner one of them has the longer way.
    expect(apart / together).toBeLessThan(0.1);
  });
  type Resting = Busy & { rest?: { does: string; left: number }; next: number; free: number };
  /** A pair that has just begun to talk, and a car that comes along the pavement at one of them. */
  const disturb = () => {
    const people = makePeople(),
      list = (people as unknown as { list: Resting[] }).list,
      first = list.find((p) => p.friend)!,
      friend = first.friend as Resting,
      here = { ...nobody, x: first.x + 12, z: first.z + 12 };
    let t = 0;
    const pass = (seconds: number, car: MovingBody = here, each = () => {}) => {
      for (const end = t + seconds; t < end; t += DT) {
        people.update(DT, t, car);
        each();
      }
    };
    pass(1);
    first.next = friend.next = 0;
    pass(1);
    return { first, friend, pass };
  };
  it('end a talk together, also when a car chases away only one of them', () => {
    const { first, friend, pass } = disturb();
    expect([first.rest?.does, friend.rest?.does]).toEqual(['talk', 'talk']);
    const away = Math.atan2(first.x - friend.x, first.z - friend.z);
    // From the other side, so that only the first one is in the way
    pass(0.1, {
      ...nobody,
      x: first.x + Math.sin(away) * 1.2,
      z: first.z + Math.cos(away) * 1.2,
      vx: Math.cos(away) * 9,
      vz: -Math.sin(away) * 9,
      r: 0.9,
    });
    expect(first.state).not.toBe('walk');
    pass(0.5);
    expect(friend.rest).toBeUndefined();
  });
  it('wait with a talk until both are back on the pavement', () => {
    const people = makePeople(),
      inside = people as unknown as { list: Resting[] },
      first = inside.list.find((p) => p.friend)!,
      friend = first.friend as Resting,
      here = { ...nobody, x: first.x + 12, z: first.z + 12 };
    for (let t = 0; t < 2; t += DT) people.update(DT, t, here);
    const away = Math.atan2(friend.x - first.x, friend.z - first.z);
    friend.x += Math.sin(away) * 0.9;
    friend.z += Math.cos(away) * 0.9;
    first.next = 0;
    for (let t = 2; t < 6 && !friend.rest; t += DT) people.update(DT, t, here);
    const at = way(friend as never);
    expect(friend.rest).toBeDefined();
    expect(Math.hypot(friend.x - at.x, friend.z - at.z)).toBeLessThan(0.55);
  });
  it('do not stop on the road, but only when they are back on their way', () => {
    const people = makePeople(),
      list = (people as unknown as { list: Resting[] }).list,
      who = list.find((p) => !p.friend)!,
      here = { ...nobody, x: who.x + 12, z: who.z + 12 };
    people.update(DT, 0, here);
    // As after a leap: six metres beside the pavement, and it would be time for a rest
    const at = () => way(who as never);
    who.x += 4;
    who.z += 4;
    who.next = 0;
    for (let t = 0; t < 8; t += DT) {
      people.update(DT, t, here);
      const { x, z } = at();
      if (who.rest) expect(Math.hypot(who.x - x, who.z - z)).toBeLessThan(0.6);
    }
    expect(Math.hypot(who.x - at().x, who.z - at().z)).toBeLessThan(0.6);
  });
  it('stop to talk, to look into a window, or at their phone, and go on again', () => {
    const seen = new Map<string, number>(),
      was = new Map<Busy, string | undefined>();
    let wentOn = 0,
      talks = 0,
      faces = 0;
    const count = (list: Busy[]) => {
      for (const p of list) {
        if (!p.does) continue;
        seen.set(p.does, (seen.get(p.does) ?? 0) + DT);
        const before = was.get(p);
        if (before && ['talk', 'look', 'phone'].includes(before) && p.does === 'walk') wentOn++;
        // Between the two they stand for a moment.
        if (p.does !== 'stand') was.set(p, p.does);
        // Two who talk look at each other.
        if (p.does === 'talk' && p.friend?.does === 'talk') {
          const turn = Math.cos(p.mesh.rotation.y - Math.atan2(p.friend.x - p.x, p.friend.z - p.z));
          talks++;
          if (turn > 0.9) faces++;
        }
      }
    };
    watch(100, count);
    // Whoever walks alone looks into windows, and not every street has some.
    for (const alone of [0, 5, 8]) watch(100, count, alone);
    for (const does of ['talk', 'look', 'phone']) expect(seen.get(does) ?? 0, does).toBeGreaterThan(2);
    expect(wentOn).toBeGreaterThan(2);
    // All but the moment in which they turn to each other
    expect(faces / talks).toBeGreaterThan(0.85);
    // Most of the time they are on their way.
    expect(seen.get('walk')!).toBeGreaterThan((seen.get('talk')! + seen.get('look')! + seen.get('phone')!) * 0.8);
  });
});

describe('somebody with a dog', () => {
  it('has it beside them on the leash, also around a parked car, and it sits down when they stop', () => {
    const people = makePeople(),
      list = (
        people as unknown as {
          list: {
            dog?: { group: { position: { x: number; y: number; z: number }; visible: boolean } };
            x: number;
            z: number;
            floor: number;
          }[];
        }
      ).list,
      who = list.find((p) => p.dog)!,
      here = { ...nobody, x: who.x + 10, z: who.z + 10 };
    expect(list.filter((p) => p.dog).length).toBeGreaterThan(4);
    let furthest = 0,
      nearest = 9,
      fastest = 0,
      last: { x: number; z: number } | undefined;
    const car = wholeOf(SIZES.small, { x: who.x + 9, y: 0, z: who.z, vx: 0, vz: 0, yaw: 0.4 });
    for (let t = 0; t < 60; t += DT) {
      people.update(DT, t, { ...here, x: who.x + 10, z: who.z + 10 }, [], [car]);
      const { x, y, z } = who.dog!.group.position,
        d = Math.hypot(x - who.x, z - who.z);
      if (t > 2) {
        furthest = Math.max(furthest, d);
        nearest = Math.min(nearest, d);
        fastest = Math.max(fastest, Math.hypot(x - last!.x, z - last!.z) / DT);
        expect(Math.abs(y - who.floor)).toBeLessThan(0.3);
        expect(gap({ x, z }, car)).toBeGreaterThan(-0.05);
      }
      last = { x, z };
    }
    expect(furthest).toBeLessThan(1.8);
    expect(nearest).toBeGreaterThan(0.25);
    expect(fastest).toBeLessThan(6);
  });
});

describe('benches and funny cars', () => {
  type Sitter = {
    busStop?: number;
    seat?: { x: number; z: number; yaw: number };
    does?: string;
    x: number;
    z: number;
    floor: number;
    state: string;
    rest?: { does: string; yaw: number };
    body?: { mesh: { position: { y: number } } };
  };
  const listOf = (people: People) => (people as unknown as { list: Sitter[] }).list;
  it('have people on them, who sit the way the bench looks, until a car comes', () => {
    const people = makePeople(),
      sitters = listOf(people).filter((p) => p.seat && p.busStop === undefined),
      [who] = sitters;
    expect(sitters.length).toBeGreaterThan(5);
    const benches = layout.props.filter((p) => p.kind === 'bench');
    for (const { seat } of sitters) {
      const at = benches.map((b) => Math.hypot(b.x - seat!.x, b.z - seat!.z));
      if (Math.min(...at) < 30) expect(Math.min(...at)).toBeLessThan(0.7);
    }
    for (let t = 0; t < 3; t += DT) people.update(DT, t, { ...nobody, x: who.x + 8, z: who.z + 8 });
    expect(who.does).toBe('sit');
    expect(Math.hypot(who.x - who.seat!.x, who.z - who.seat!.z)).toBeLessThan(0.1);
    // At full speed over the grass
    people.update(DT, 3, { ...nobody, x: who.x - 4, z: who.z, vx: 15, r: 1 });
    expect(who.state).not.toBe('walk');
    // The bench may be gone now, so nobody sits down on the air.
    for (let t = 3; t < 9; t += DT) people.update(DT, t, { ...nobody, x: who.x + 12, z: who.z + 12 });
    expect(who.seat).toBeUndefined();
    expect(who.state).toBe('walk');
  });
  it('make people stop and take a picture, once, and not of every car', () => {
    const shots = (funny: boolean) => {
      const people = makePeople(),
        list = listOf(people),
        who = list.find((p) => !p.seat)!,
        taken = new Set<Sitter>();
      let turned = -1;
      for (let t = 0; t < 30; t += DT) {
        const car = { ...nobody, x: who.x + 6, z: who.z + 5 };
        people.star = funny ? car : undefined;
        people.update(DT, t, car);
        for (const p of list)
          if (p.does === 'photo' && p.rest) {
            taken.add(p);
            turned = Math.max(turned, Math.cos(p.rest.yaw - Math.atan2(car.x - p.x, car.z - p.z)));
          }
      }
      return { taken: taken.size, turned };
    };
    expect(shots(false).taken).toBe(0);
    const { taken, turned } = shots(true);
    expect(taken).toBeGreaterThan(0);
    expect(turned).toBeGreaterThan(0.99);
  });
});

describe('what a car does to people who have something to do', () => {
  type Any = {
    seat?: unknown;
    dog?: { group: { position: { x: number; z: number } } };
    friend?: Any;
    leads: boolean;
    snapped: number;
    next: number;
    free: number;
    rest?: { does: string; left: number };
    does?: string;
    x: number;
    z: number;
    floor: number;
    state: string;
    vx: number;
    vy: number;
    vz: number;
    time: number;
  };
  const setUp = (find: (p: Any) => boolean) => {
    const people = makePeople(),
      list = (people as unknown as { list: Any[] }).list,
      who = list.find(find)!;
    let t = 0;
    const pass = (seconds: number, car?: MovingBody, each = () => {}) => {
      for (const end = t + seconds; t < end; t += DT) {
        people.update(DT, t, car ?? { ...nobody, x: who.x + 9, z: who.z + 9 });
        each();
      }
    };
    return { people, who, pass };
  };
  it('a bench that flies away leaves nobody sitting on the air', () => {
    const { people, who, pass } = setUp((p) => !!p.seat);
    pass(1);
    const { x, z } = who.seat as { x: number; z: number };
    people.benchGone(x + 0.3, z);
    pass(2);
    expect(who.seat).toBeUndefined();
  });
  it('a horn makes somebody on a bench cheer, and they stay on it', () => {
    const { people, who, pass } = setUp((p) => !!p.seat);
    pass(1);
    people.cheer(who.x, who.z);
    pass(0.5);
    expect(who.does).toBe('sitcheer');
    pass(3);
    expect(who.does).toBe('sit');
  });
  it('a dog runs back to its owner and does not jump there', () => {
    const { who, pass } = setUp((p) => !!p.dog);
    pass(2);
    Object.assign(who, { state: 'jump', time: 0, vx: 5.5, vz: 2, vy: 4.2 });
    const at = who.dog!.group.position;
    let last = { x: at.x, z: at.z },
      fastest = 0;
    pass(5, undefined, () => {
      fastest = Math.max(fastest, Math.hypot(at.x - last.x, at.z - last.z) / DT);
      last = { x: at.x, z: at.z };
    });
    expect(fastest).toBeLessThan(7);
    expect(Math.hypot(at.x - who.x, at.z - who.z)).toBeLessThan(1.6);
  });
  it('two friends take their pictures together, and nobody does so on the road', () => {
    const { people, who, pass } = setUp((p) => !!p.friend && p.leads);
    pass(1);
    people.star = { x: who.x + 7, z: who.z + 7 };
    let alone = 0;
    pass(8, undefined, () => {
      if ((who.rest?.does === 'photo') !== (who.friend!.rest?.does === 'photo')) alone++;
    });
    expect(who.snapped).toBeLessThan(20);
    expect(alone).toBe(0);
    const other = setUp((p) => !p.friend && !p.seat);
    other.pass(1);
    other.who.x += 5;
    other.who.z += 5;
    other.people.star = { x: other.who.x + 5, z: other.who.z };
    other.pass(0.3);
    expect(other.who.rest).toBeUndefined();
  });
});

describe('people and somebody who drives like mad', () => {
  interface Soul {
    x: number;
    z: number;
    state: string;
    time: number;
    seat?: unknown;
    friend?: unknown;
    helps?: Soul;
    helper?: Soul;
    rest?: { does: string };
  }
  const souls = (people: People) => (people as unknown as { list: Soul[] }).list;
  const between = (a: Soul, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
  it('run over to whoever fell, wait until they are there, and talk about it', () => {
    // Between the two there is a kerb, as soon as it is known where they are.
    let kerb = (_x: number, _z: number) => 0;
    const people = new People(layout, 60, { height: (x, z) => kerb(x, z) }, (x, z, r, y) => obstacles.hit(x, z, r, y)),
      /** Somebody who walks, and a second one a few metres away who is not in the way of the car. */
      look = () => {
        const free = souls(people).filter((p) => p.state === 'walk' && !p.seat && !p.friend);
        for (const a of free) {
          const b = free.find((q) => q !== a && between(a, q) > 4 && between(a, q) < 11);
          if (b) return { a, b };
        }
        return undefined;
      };
    let met = look();
    for (let t = 0; t < 300 && !met; t += DT) {
      people.update(DT, t, { ...nobody, x: 0, z: 0 });
      met = look();
    }
    const { a, b } = met!,
      d = between(a, b),
      [ux, uz] = [(a.x - b.x) / d, (a.z - b.z) / d],
      // From the side of the other one, and away from them
      car = { ...nobody, x: a.x - ux * 1.2, z: a.z - uz * 1.2, vx: ux * 9, vz: uz * 9, r: 1.3 };
    let least = 99,
      lay = 0,
      deep = 0,
      talks = false,
      helped = false;
    kerb = (x, z) => ((x - b.x) * ux + (z - b.z) * uz > d / 2 ? 0.14 : 0);
    people.update(DT, 0, { ...car, vx: 0, vz: 0 });
    for (let t = 0; t < 14; t += DT) {
      people.update(DT, t, t < 0.05 ? car : { ...car, x: car.x + 14, z: car.z + 14, vx: 0, vz: 0 });
      for (const p of souls(people)) {
        if (p.state === 'flat') lay += DT;
        if (!p.helper) continue;
        helped = true;
        const { x, z, floor } = p.helper as Soul & { floor: number };
        deep = Math.max(deep, kerb(x, z) - floor);
        least = Math.min(least, between(p, p.helper));
        // Nobody stands up before the hand is there.
        if (p.state === 'flat' && p.time > 0.75) expect(between(p, p.helper)).toBeLessThan(1.5);
      }
      talks ||= helped && souls(people).some((p) => p.rest?.does === 'talk' && !p.helps);
    }
    expect([helped, talks]).toEqual([true, true]);
    // Up the kerb with the step, and not through it
    expect(deep).toBeLessThan(0.03);
    expect(least).toBeLessThan(1.3);
    expect(lay).toBeLessThan(9);
    // Afterwards everybody goes their own way again.
    expect(souls(people).filter((p) => p.helps || p.helper || p.state !== 'walk')).toEqual([]);
  });
  it('run away from a car that slides before it is there, and come back later', () => {
    const people = makePeople(),
      who = souls(people).find((p) => !p.seat)!,
      home = { x: who.x, z: who.z },
      // It stands still as it turns, so nobody has to leap.
      car = { ...nobody, x: who.x + 6, z: who.z + 2 };
    people.update(DT, 0, car);
    people.wild = car;
    for (let t = 0; t < 2; t += DT) people.update(DT, t, car);
    expect(between(who, car)).toBeGreaterThan(9);
    people.wild = undefined;
    for (let t = 0; t < 12; t += DT) people.update(DT, t, car);
    expect(between(who, home)).toBeLessThan(25);
    expect(who.state).toBe('walk');
  });
});
