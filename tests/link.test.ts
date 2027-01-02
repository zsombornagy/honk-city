import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loudnessAt } from '../src/core/math';
import { Rhythm } from '../src/core/rhythm';
import { type Doors, Lobby } from '../src/link/lobby';
import { type CarState, type GameMessage, MOST_PLAYERS, readMessage } from '../src/link/messages';
import { enterRoom, LinkError, type OpenedRoom, openRoom } from '../src/link/peer';
import { type Goodbye, GuestRoom, HostRoom, type Room, type Wire } from '../src/link/room';
import { type Moment, Track } from '../src/link/track';

/** PeerJS without a network: it says what the test wants it to say. */
const { peers, FakePeer } = vi.hoisted(() => {
  class Ears {
    private ears: [string, (x?: unknown) => void][] = [];
    on(what: string, f: (x?: unknown) => void) {
      this.ears.push([what, f]);
    }
    once = this.on;
    off(what: string, f: unknown) {
      this.ears = this.ears.filter(([w, g]) => w !== what || g !== f);
    }
    say(what: string, x?: unknown) {
      for (const [w, f] of [...this.ears]) if (w === what) f(x);
    }
  }
  const peers: FakePeer[] = [];
  class FakePeer extends Ears {
    destroy = vi.fn();
    connect = vi.fn(() => new Ears());
    constructor() {
      super();
      peers.push(this);
    }
  }
  return { peers, FakePeer };
});
vi.mock('peerjs', () => ({ Peer: FakePeer }));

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
  parts: '',
  damage: 0,
  ride: '',
  plane: '',
  axes: [],
  hits: 0,
  washes: 0,
  train: [],
  paused: false,
  honks: 0,
  horn: 'beep',
  swims: 0,
  gates: 0,
  ahead: 0,
  points: 0,
  grabbed: 0,
  stopped: false,
  ...more,
});

/** A car of the traffic: where it is, how fast, how it slides, and its three next crossings. */
const CAR_ROW = [10, 0, 20, 1.5, 8, 0, 0, 0, 0, 1, 2, 1, 3, 2, 3, -1, -1];
const match = {
  kind: 'match',
  id: 1,
  game: 'race',
  phase: 'run',
  asker: 0,
  yes: [0, 1],
  rules: [0, 3, 1, 0],
  round: 0,
  clock: 3,
  total: 0,
  players: [0, 1],
  robber: 0,
  found: [],
  held: 0,
  result: '',
  teams: [],
  score: [2, 1],
  place: 0,
  course: 'block',
  cars: [
    [0, 'bean', 0xffc93c],
    [1, 'bus', 0xf2553d],
  ],
  list: [[1, 62.5]],
};

describe('messages from other computers', () => {
  it('pass when they are what they should be', () => {
    for (const m of [
      car(),
      { kind: 'bye' },
      match,
      // Two have won and left.
      { ...match, list: [2, 3].map((who) => [who, 9]) },
      { kind: 'push', to: 0, what: 'city', number: 3, slide: [1, 2, 3], harm: 0 },
      {
        kind: 'world',
        t: 1,
        hour: 9,
        day: 3,
        passes: true,
        beat: 5,
        choice: 1,
        city: [CAR_ROW],
        country: [[]],
        train: [1, 2, 1, 63],
      },
      { kind: 'police', t: 1, howls: true, cars: [[1, 2, 3, 4, 5, 0], [], []], spikes: [], flyer: [1, 2, 3, 4, 5, 6] },
      { kind: 'police', t: 1, howls: true, cars: [], spikes: [1, 2, 3, 4], flyer: [] },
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
      { kind: 'push', to: 0, what: 'house', number: 3, slide: [1], harm: 0 },
      {
        kind: 'world',
        t: 1,
        hour: 9,
        day: 3,
        passes: true,
        beat: 5,
        choice: 1,
        city: [CAR_ROW.map(String)],
        country: [],
        train: [],
      },
      {
        kind: 'world',
        t: 1,
        hour: 9,
        day: 3,
        passes: true,
        beat: 5,
        choice: 1,
        city: Array(61).fill(CAR_ROW),
        country: [],
        train: [],
      },
      { kind: 'police', t: 1, howls: true, cars: Array(9).fill([1, 2, 3, 4, 5, 0]), spikes: [], flyer: [] },
      { kind: 'police', t: 1, howls: true, cars: [], spikes: [1, 2], flyer: [] },
      // Nobody is there twice, nobody finishes before the start, and no more people have begun than a room has places.
      { ...match, players: [0, 1, 1] },
      { ...match, cars: [[0, 'bean']] },
      { ...match, cars: [0, 0].map((who) => [who, 'bean', 1]) },
      { ...match, cars: [2, 3, 4].map((who) => [who, 'bean', 1]) },
      { ...match, players: [0, 1, 2, 3, 4] },
      ...[
        [
          [0, 1],
          [0, 2],
        ],
        [[1, -0.5]],
        [2, 3, 4].map((who) => [who, 9]),
      ].map((list) => ({ ...match, list })),
      // A row is whole, or it is nothing.
      ...[[1], [1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 0, 7], [1, 2, 3, 4, 900, 0]].map((row) => ({
        kind: 'police',
        t: 1,
        howls: true,
        cars: [row],
      })),
      ...[CAR_ROW.slice(1), CAR_ROW.map((v, i) => (i === 4 ? 900 : v)), CAR_ROW.map((v, i) => (i === 5 ? 99 : v))].map(
        (row) => ({
          kind: 'world',
          t: 1,
          hour: 9,
          day: 3,
          passes: true,
          beat: 5,
          choice: 1,
          city: [row],
          country: [],
          train: [],
        }),
      ),
      { ...car(), ride: 'train', train: [5] },
      { ...car(), ride: 'train', train: [5, 900, 1] },
      { kind: 'push', to: 0, what: 'city', number: 3, slide: [], harm: 0 },
      { kind: 'push', to: 0, what: 'city', number: 3, slide: [1, 2], harm: 0 },
      { kind: 'push', to: 0, what: 'bot', number: 3, slide: [1, 2, 3], harm: 7 },
      { kind: 'push', to: 0, what: 'bot', number: 3, slide: [1, 2, 3] },
      { ...car(), vx: 5000 },
      { ...car(), z: 1e6 },
      { kind: 'sky', hour: 90, day: 3, passes: true, choice: 1 },
      { kind: 'hit', to: 0, vx: 1, vz: 1, nx: 50, nz: 0, speed: 3 },
      { ...match, list: [[]] },
      { ...match, list: [[1, 2, 3]] },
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
function listenTo<R extends Room>(room: R) {
  const heard: { from: number; message: GameMessage }[] = [],
    ended: Goodbye[] = [];
  room.onMessage = (from, message) => heard.push({ from, message });
  if (room instanceof GuestRoom) room.onEnd = (why) => ended.push(why);
  return { room, heard, ended };
}
function house(guests: number) {
  const clock = { now: 0 },
    now = () => clock.now,
    referee = listenTo(new HostRoom('1.0.0', now));
  const come = (version = '1.0.0') => {
    const [inside, outside] = wires();
    referee.room.accept(inside);
    const guest = listenTo(new GuestRoom(version, now, outside));
    guest.room.knock();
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
  it('brings paint to everybody, because everybody sees it', () => {
    const { referee, guests } = house(2),
      splat = { kind: 'splat', who: 2, color: 1, at: [1, 1, 1, 0, 1, 0], counts: true } as const;
    for (const message of [{ kind: 'shots', color: 1, blobs: [[1, 2, 3, 4, 5, 6]] }, splat] as const) {
      guests[0].room.send(message as never);
      for (const who of [referee, guests[1]]) expect(who.heard.pop()).toEqual({ from: 1, message });
    }
  });
  it('does not believe a guest who speaks for somebody else or as the referee', () => {
    const { referee, guests } = house(2);
    // Only the referee writes numbers on letters. Whoever does it as a guest says nothing.
    guests[0].wire.send({ from: 2, m: car({ x: 1 }) }, false);
    guests[0].wire.send({ ...car({ x: 7 }), from: 2 }, false);
    guests[0].wire.send({ kind: 'left', who: 2 }, false);
    guests[0].wire.send({ kind: 'match', id: 1 }, false);
    guests[0].wire.send({ kind: 'sky', hour: 1, day: 3, passes: false, choice: 9 }, false);
    expect(referee.heard).toEqual([{ from: 1, message: car({ x: 7 }) }]);
    expect(guests[1].heard).toEqual([{ from: 1, message: car({ x: 7 }) }]);
    expect(referee.room.others).toEqual([1, 2]);
  });
  it('is full with four, and has room again when somebody leaves', () => {
    const { referee, guests, come } = house(3),
      fifth = come();
    expect(fifth.ended).toEqual(['full']);
    expect(referee.room.others).toEqual([1, 2, 3]);
    guests[1].room.leave();
    expect(referee.room.others).toEqual([1, 3]);
    expect(guests[0].room.others).toEqual([0, 3]);
    // Not number 2 again: whatever still speaks of number 2 means the one who has left.
    expect(come().room.me).toBe(4);
  });
  it('does not take late news of somebody who has left for news of the one who came after', () => {
    const { guests, referee, come } = house(2),
      [listener, old] = guests;
    old.room.leave();
    const next = come();
    next.room.send(car({ t: 1 }));
    // The fast lane can bring this after the reliable one has said that somebody left and somebody came.
    referee.heard.length = listener.heard.length = 0;
    listener.wire.onData({ from: 2, m: car({ t: 300 }) });
    expect(listener.heard).toEqual([]);
    next.room.send(car({ t: 2 }));
    expect(listener.heard).toEqual([{ from: 3, message: car({ t: 2 }) }]);
  });
  it('closes the wire itself when it lets nobody in', () => {
    const { referee } = house(0),
      close = vi.fn(),
      said: unknown[] = [],
      wire: Wire = { send: (m) => said.push(m), close, onData() {}, onClose() {} };
    referee.room.accept(wire);
    wire.onData({ kind: 'hello', version: '0.9.0' });
    expect(said).toEqual([{ kind: 'no', why: 'version', version: '1.0.0' }]);
    expect(close).toHaveBeenCalledOnce();
  });
  it('lets nobody in who plays another version', () => {
    const { referee, come } = house(0);
    expect(come('0.9.0').ended).toEqual(['version']);
    expect(referee.room.others).toEqual([]);
  });
  it('hears nothing from somebody who has not been let in', () => {
    const { referee } = house(0),
      [inside, outside] = wires();
    referee.room.accept(inside);
    outside.send(car(), false);
    expect(referee.heard).toEqual([]);
  });
  it('sends somebody away who knocks and never says hello, whatever else they say', () => {
    const { clock, referee } = house(0),
      [inside, outside] = wires(),
      closed = vi.fn();
    outside.onClose = closed;
    referee.room.accept(inside);
    clock.now = 7;
    outside.send(car(), false);
    clock.now = 9;
    referee.room.listen();
    expect(closed).toHaveBeenCalledOnce();
  });
  it('has never more players than fit in, whatever the referee says', () => {
    const [there, here] = wires(),
      { room } = listenTo(new GuestRoom('1.0.0', () => 0, here)),
      joined = vi.fn();
    room.onJoined = joined;
    room.knock();
    there.send({ kind: 'welcome', you: 1, others: [0, 1, 1, 0] }, false);
    expect(room.others).toEqual([0]);
    for (const who of [1, 2, 2, 3, 4, 5, 900]) there.send({ kind: 'joined', who }, false);
    expect(room.others).toEqual([0, 2, 3]);
    expect(joined.mock.calls).toEqual([[2], [3]]);
    expect(room.others).toHaveLength(MOST_PLAYERS - 1);
  });
  it('is quiet after somebody has left', () => {
    const { referee, guests } = house(1),
      [{ room, heard, wire }] = guests;
    room.leave();
    room.send(car());
    wire.onData({ from: 0, m: car() });
    referee.room.send(car());
    expect(heard).toEqual([]);
    expect(referee.heard).toEqual([]);
    expect(room.others).toEqual([]);
  });
  it('closes for all when the referee leaves', () => {
    const { referee, guests } = house(2);
    referee.room.leave();
    for (const g of guests) expect(g.ended).toEqual(['closed']);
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
    expect(guests[0].ended).toEqual(['closed']);
  });
});

describe('the way into a room', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  /** Doors that open when the test says so, and a lobby that writes down what it does. */
  function lobby() {
    const signals: AbortSignal[] = [],
      opened: { code: string; close: ReturnType<typeof vi.fn>; guest: (wire: Wire) => void; now: () => void }[] = [],
      entered: { code: string; give: (wire: Wire) => void; fail: (e: unknown) => void }[] = [];
    const doors: Doors = {
      open: (guest, signal) =>
        new Promise<OpenedRoom>((done) => {
          signals.push(signal);
          const room = { code: String(4711 + opened.length), close: vi.fn() };
          opened.push({ ...room, guest, now: () => done(room) });
        }),
      enter: (code, signal) =>
        new Promise<Wire>((give, fail) => {
          signals.push(signal);
          entered.push({ code, give, fail });
        }),
    };
    const it = new Lobby('1.0.0', () => 0, doors),
      log: string[] = [];
    it.onEnter = (room) => log.push(`in ${room.me}`);
    it.onLeave = () => log.push('out');
    it.onTrouble = (t) => log.push(t);
    return { it, log, opened, entered, signals };
  }
  /** Lets everything happen that waits for a promise. */
  const settle = () => vi.advanceTimersByTimeAsync(0);
  /** A referee behind a wire. */
  const host = (version = '1.0.0') => {
    const [inside, outside] = wires(),
      room = new HostRoom(version, () => 0);
    room.accept(inside);
    return { room, outside };
  };

  it('opens a room and says its number, and whoever knocks early is in as well', async () => {
    const { it: l, log, opened } = lobby();
    void l.open();
    expect(l.phase).toBe('opening');
    const [inside, outside] = wires(),
      guest = new GuestRoom('1.0.0', () => 0, outside);
    opened[0].guest(inside);
    guest.knock();
    opened[0].now();
    await settle();
    expect([l.phase, l.code, log]).toEqual(['open', '4711', ['in 0']]);
    expect(l.room!.others).toEqual([1]);
    l.leave();
    expect([l.phase, l.code, log]).toEqual(['alone', '', ['in 0', 'out']]);
    expect(opened[0].close).toHaveBeenCalledOnce();
  });
  it('is not in before the referee has said so', async () => {
    const { it: l, log, entered } = lobby(),
      [there, here] = wires();
    void l.join('4711');
    entered[0].give(here);
    await settle();
    expect([l.phase, l.code, log]).toEqual(['joining', '4711', []]);
    there.send({ kind: 'welcome', you: 2, others: [0, 1] }, false);
    expect([l.phase, log]).toEqual(['open', ['in 2']]);
    // The patience is not needed any more.
    await vi.advanceTimersByTimeAsync(60_000);
    expect(l.phase).toBe('open');
  });
  it('gives up when the referee never answers', async () => {
    const { it: l, log, entered } = lobby(),
      [there, here] = wires(),
      closed = vi.fn();
    there.onClose = closed;
    void l.join('4711');
    entered[0].give(here);
    await vi.advanceTimersByTimeAsync(13_000);
    expect([l.phase, l.trouble, log]).toEqual(['alone', 'apart', ['apart']]);
    expect(closed).toHaveBeenCalledOnce();
  });
  it('says why it has not worked', async () => {
    const { it: l, entered } = lobby();
    for (const [error, trouble] of [
      [new LinkError('nobody'), 'nobody'],
      [new Error('something else'), 'server'],
    ] as const) {
      void l.join('1111');
      entered.at(-1)!.fail(error);
      await settle();
      expect([l.phase, l.trouble]).toEqual(['alone', trouble]);
    }
    void l.join('4711');
    expect(l.trouble).toBeUndefined();
    entered.at(-1)!.give(host('2.0.0').outside);
    await settle();
    expect([l.phase, l.trouble]).toEqual(['alone', 'version']);
  });
  it('does not go into a room after Stop, however late the answer comes', async () => {
    const { it: l, log, opened, entered } = lobby();
    void l.join('4711');
    l.leave();
    const { room, outside } = host();
    entered[0].give(outside);
    await settle();
    expect(room.others).toEqual([]);
    void l.open();
    l.leave();
    opened[0].now();
    await settle();
    expect(opened[0].close).toHaveBeenCalledOnce();
    // Also when only the welcome is still missing
    const [there, here] = wires();
    void l.join('4712');
    entered[1].give(here);
    await settle();
    l.leave();
    there.send({ kind: 'welcome', you: 1, others: [0] }, false);
    expect([l.phase, log]).toEqual(['alone', []]);
  });
  it('stops the search itself as well, and not only listening to it', () => {
    const { it: l, signals } = lobby(),
      stopped = () => signals.map((s) => s.aborted);
    void l.join('4711');
    expect(stopped()).toEqual([false]);
    void l.open();
    expect(stopped()).toEqual([true, false]);
    l.leave();
    expect(stopped()).toEqual([true, true]);
  });
  it('listens only to the last attempt', async () => {
    const { it: l, entered } = lobby();
    void l.join('1111');
    void l.join('2222');
    entered[0].fail(new LinkError('nobody'));
    await settle();
    expect([l.phase, l.code, l.trouble]).toEqual(['joining', '2222', undefined]);
    const { room, outside } = host();
    entered[1].give(outside);
    await settle();
    expect([l.phase, room.others]).toEqual(['open', [1]]);
  });
  it('is out when the referee closes the room, and says so once', async () => {
    const { it: l, log, entered } = lobby(),
      { room, outside } = host();
    void l.join('4711');
    entered[0].give(outside);
    await settle();
    room.leave();
    expect([l.phase, l.room, log]).toEqual(['alone', undefined, ['in 1', 'out', 'closed']]);
  });
});

describe('looking for a room with PeerJS', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    peers.length = 0;
  });
  afterEach(() => void vi.useRealTimers());

  it('leaves nothing behind when it is stopped, however far it was', async () => {
    for (const far of ['asks the server', 'asks the room']) {
      const stop = new AbortController(),
        search = enterRoom('4711', stop.signal).catch((e) => e);
      await vi.waitFor(() => expect(peers).toHaveLength(1));
      const [peer] = peers;
      if (far === 'asks the room') {
        peer.say('open');
        await vi.waitFor(() => expect(peer.connect).toHaveBeenCalled());
      }
      stop.abort();
      expect(await search, far).toBeInstanceOf(LinkError);
      expect(peer.destroy, far).toHaveBeenCalled();
      expect(vi.getTimerCount(), far).toBe(0);
      peers.length = 0;
    }
  });
  it('does not try another number after it was stopped', async () => {
    const stop = new AbortController(),
      search = openRoom(() => {}, stop.signal).catch((e) => e);
    await vi.waitFor(() => expect(peers).toHaveLength(1));
    stop.abort();
    expect(await search).toBeInstanceOf(LinkError);
    expect(peers).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
    // And it does not even begin when it was stopped before
    await openRoom(() => {}, stop.signal).catch(() => {});
    expect(peers).toHaveLength(1);
  });
});

it('does something not more often than every so many seconds', () => {
  const r = new Rhythm(0.5);
  expect([0, 0.2, 0.5, 0.9, 1.1].map((t) => r.due(t))).toEqual([true, false, true, false, true]);
  r.reset();
  expect(r.due(1.2)).toBe(true);
});
it('hears what happens near the car, and nothing of what friends do far away', () => {
  expect([0, 45, 150, 3000].map(loudnessAt)).toEqual([1, 1, 0, 0]);
  expect(loudnessAt(97.5)).toBeCloseTo(0.5);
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
