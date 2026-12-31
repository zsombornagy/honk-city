import { describe, expect, it } from 'vitest';
import { type CarState, type GameMessage, readMessage } from '../src/link/messages';
import { type Goodbye, Room, type Wire } from '../src/link/room';
import { type Moment, Track } from '../src/link/track';

const car = (more: Partial<CarState> = {}): CarState => ({
  kind: 'car',
  t: 1,
  x: 0,
  y: 0,
  z: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  yaw: 0,
  pitch: 0,
  roll: 0,
  turn: 0,
  steer: 0,
  braking: false,
  car: 'bean',
  paint: 0xffc93c,
  damage: 0,
  ride: '',
  train: [],
  paused: false,
  honks: 0,
  horn: 'beep',
  swims: 0,
  gates: 0,
  ahead: 0,
  ...more,
});

describe('messages from other computers', () => {
  it('pass when they are what they should be', () => {
    for (const m of [
      car(),
      { kind: 'bye' },
      { kind: 'push', to: 0, what: 'city', number: 3, slide: [1, 2, 3] },
      { kind: 'world', t: 1, hour: 9, passes: true, choice: 1, city: [[1, 2]], country: [[]], train: [1, 2, 3] },
    ])
      expect(readMessage(JSON.parse(JSON.stringify(m)))).toEqual(m);
  });
  it('are nothing when anything about them is wrong', () => {
    const wrong: unknown[] = [
      undefined,
      null,
      'car',
      7,
      [],
      {},
      { kind: 'nonsense' },
      { kind: 'toString' },
      { kind: '__proto__' },
      { ...car(), x: 'far away' },
      { ...car(), x: Number.NaN },
      { ...car(), x: Number.POSITIVE_INFINITY },
      { ...car(), x: 1e300 },
      { ...car(), damage: 2 },
      { ...car(), paint: -1 },
      { ...car(), car: 'x'.repeat(1000) },
      { ...car(), ride: 'rocket' },
      { ...car(), honks: 0.5 },
      { kind: 'car' },
      { kind: 'push', to: 0, what: 'house', number: 3, slide: [1] },
      { kind: 'world', t: 1, hour: 9, passes: true, choice: 1, city: [['a']], country: [], train: [] },
      { kind: 'world', t: 1, hour: 9, passes: true, choice: 1, city: Array(5000).fill([1]), country: [], train: [] },
    ];
    for (const m of wrong) expect(readMessage(m), JSON.stringify(m)?.slice(0, 80)).toBeUndefined();
  });
  it('lose everything that nobody has asked for', () => {
    expect(readMessage({ kind: 'left', who: 2, evil: '<b>', toString: 1 })).toEqual({ kind: 'left', who: 2 });
  });
});

/** Two ends of a wire on which everything arrives at once. */
function wires(): [Wire, Wire] {
  const end = (): Wire => ({ send() {}, close() {}, onData() {}, onClose() {} }),
    [a, b] = [end(), end()];
  let open = true;
  for (const [from, to] of [
    [a, b],
    [b, a],
  ]) {
    from.send = (data) => open && to.onData(JSON.parse(JSON.stringify(data)));
    from.close = () => {
      if (!open) return;
      open = false;
      to.onClose();
    };
  }
  return [a, b];
}
/** Everything that a room has said. */
function listenTo(room: Room) {
  const heard: { from: number; message: GameMessage }[] = [],
    ended: { why: Goodbye; version?: string }[] = [];
  room.onMessage = (from, message) => heard.push({ from, message });
  room.onEnd = (why, version) => ended.push({ why, version });
  return { room, heard, ended };
}
function house(guests: number) {
  const clock = { now: 0 },
    now = () => clock.now,
    referee = listenTo(new Room('1.0.0', now));
  const come = (version = '1.0.0') => {
    const [inside, outside] = wires();
    referee.room.accept(inside);
    // It says hello in the constructor, so its ears come a moment later than the answer. The answer waits in here.
    const early: unknown[] = [],
      send = inside.send.bind(inside);
    let ready = false;
    inside.send = (data, fast) => (ready ? send(data, fast) : early.push(data));
    const guest = listenTo(new Room(version, now, outside));
    ready = true;
    for (const data of early) send(data, false);
    return { ...guest, wire: outside };
  };
  return { clock, referee, come, guests: Array.from({ length: guests }, () => come()) };
}

describe('a room', () => {
  it('gives everybody a number, and everybody knows who is there', () => {
    const { referee, guests } = house(3);
    expect(guests.map((g) => g.room.me)).toEqual([1, 2, 3]);
    expect(referee.room.others).toEqual([1, 2, 3]);
    expect(guests[0].room.others).toEqual([0, 2, 3]);
    expect(guests[2].room.others).toEqual([0, 1, 2]);
  });
  it('passes on what a guest says to all others, and nobody hears themselves', () => {
    const { referee, guests } = house(2);
    guests[0].room.send(car({ x: 5 }));
    for (const who of [referee, guests[1]]) expect(who.heard).toEqual([{ from: 1, message: car({ x: 5 }) }]);
    expect(guests[0].heard).toEqual([]);
  });
  it('brings a message for one player only to that one', () => {
    const { referee, guests } = house(3),
      hit = { kind: 'hit', to: 3, vx: 1, vz: 0, nx: 1, nz: 0, speed: 5 } as const;
    guests[0].room.send(hit);
    referee.room.send({ ...hit, to: 2 });
    expect(guests[2].heard).toEqual([{ from: 1, message: hit }]);
    expect(guests[1].heard).toEqual([{ from: 0, message: { ...hit, to: 2 } }]);
    expect(referee.heard).toEqual([]);
  });
  it('does not believe a guest who speaks for somebody else or as the referee', () => {
    const { referee, guests } = house(2);
    guests[0].wire.send({ from: 2, m: car({ x: 1 }) }, false);
    guests[0].wire.send({ kind: 'left', who: 2 }, false);
    guests[0].wire.send({ kind: 'match', id: 1 }, false);
    guests[0].wire.send({ kind: 'sky', hour: 1, passes: false, choice: 9 }, false);
    expect(referee.heard).toEqual([{ from: 1, message: car({ x: 1 }) }]);
    expect(guests[1].heard).toEqual([{ from: 1, message: car({ x: 1 }) }]);
    expect(referee.room.others).toEqual([1, 2]);
  });
  it('is full with four, and has room again when somebody leaves', () => {
    const { referee, guests, come } = house(3),
      fifth = come();
    expect(fifth.ended).toEqual([{ why: 'full', version: '1.0.0' }]);
    expect(referee.room.others).toEqual([1, 2, 3]);
    guests[1].room.leave();
    expect(referee.room.others).toEqual([1, 3]);
    expect(guests[0].room.others).toEqual([0, 3]);
    expect(come().room.me).toBe(2);
  });
  it('lets nobody in who plays another version', () => {
    const { referee, come } = house(0);
    expect(come('0.9.0').ended).toEqual([{ why: 'version', version: '1.0.0' }]);
    expect(referee.room.others).toEqual([]);
  });
  it('hears nothing from somebody who has not been let in', () => {
    const { referee } = house(0),
      [inside, outside] = wires();
    referee.room.accept(inside);
    outside.send(car(), false);
    expect(referee.heard).toEqual([]);
  });
  it('closes for all when the referee leaves', () => {
    const { referee, guests } = house(2);
    referee.room.leave();
    for (const g of guests) expect(g.ended).toEqual([{ why: 'closed', version: undefined }]);
  });
  it('drops a computer that fell asleep, and keeps the others', () => {
    const { clock, referee, guests } = house(2);
    clock.now = 6;
    guests[1].room.send(car());
    clock.now = 9;
    referee.room.listen();
    expect(referee.room.others).toEqual([2]);
    expect(guests[1].room.others).toEqual([0]);
  });
  it('ends for a guest who hears nothing more of the referee', () => {
    const { clock, guests } = house(1);
    clock.now = 9;
    guests[0].room.listen();
    expect(guests[0].ended).toEqual([{ why: 'closed', version: undefined }]);
  });
});

describe('a car that another computer drives', () => {
  /** Drives a circle: 20 m/s, a quarter of a radian in a second. */
  const real = (t: number): Moment => {
    const yaw = t * 0.25,
      r = 80;
    return {
      t: t + 500,
      x: -Math.cos(yaw) * r,
      y: 0,
      z: Math.sin(yaw) * r,
      vx: Math.sin(yaw) * 20,
      vy: 0,
      vz: Math.cos(yaw) * 20,
      yaw,
      turn: 0.25,
    };
  };
  /** Looks at it sixty times a second for ten seconds. `delay` says how late the message of a moment comes, or undefined if it is lost. */
  function watch(delay: (n: number) => number | undefined) {
    const track = new Track(),
      mail: { at: number; news: Moment }[] = [];
    let worst = 0,
      jump = 0,
      before: { x: number; z: number } | undefined;
    for (let n = 0; n < 600; n++) {
      const t = n / 60,
        late = delay(n);
      if (late !== undefined) mail.push({ at: t + late, news: real(t) });
      for (const m of mail.filter((m) => m.at <= t)) {
        mail.splice(mail.indexOf(m), 1);
        track.receive(m.news, t);
      }
      if (!track.known) continue;
      const shown = track.at(t),
        there = real(t);
      if (n > 60) worst = Math.max(worst, Math.hypot(shown.x - there.x, shown.z - there.z));
      if (before && n > 60)
        jump = Math.max(jump, Math.abs(Math.hypot(shown.x - before.x, shown.z - before.z) * 60 - 20));
      before = shown;
    }
    return { worst, jump };
  }
  it('is where it really is, although all news is a little late', () => {
    const { worst, jump } = watch(() => 0.02);
    // It is looked at in the next picture only, so up to a sixtieth of a second later than it could be known.
    expect(worst).toBeLessThan(20 / 60);
    expect(jump).toBeLessThan(1);
  });
  it('moves evenly when the network holds up messages, loses some and mixes up their order', () => {
    const { worst, jump } = watch((n) => ((n * 7) % 5 === 0 ? undefined : 0.01 + ((n * 13) % 7) * 0.012));
    expect(worst).toBeLessThan(0.6);
    expect(jump).toBeLessThan(6);
  });
  it('does not believe older news', () => {
    const track = new Track();
    expect(track.receive(real(1), 1)).toBe(true);
    expect(track.receive(real(0.9), 1.01)).toBe(false);
  });
  it('stops after a moment when there is no news at all', () => {
    const track = new Track();
    track.receive(real(0), 0);
    expect(track.at(5)).toEqual(track.at(60));
  });
  it('is somewhere else at once after a jump on the map', () => {
    const track = new Track();
    track.receive(real(0), 0);
    track.receive({ ...real(0.02), x: 900 }, 0.02);
    expect(track.at(0.02).x).toBeGreaterThan(899);
  });
});
