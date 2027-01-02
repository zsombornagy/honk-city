/** Everybody in a room together. */
export const MOST_PLAYERS = 4;
/** So many cars can be in one game, with those of the computer. */
export const MOST_CARS = 8;

/** Where a car of somebody else is and what it does. Sent for every picture, so it says everything again each time and none has to arrive. */
export interface CarState {
  kind: 'car';
  /** Seconds on the clock of the sender. */
  t: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  /** Radians a second. */
  turn: number;
  steer: number;
  braking: boolean;
  /** The name of the model, and the colour of its paint. */
  car: string;
  paint: number;
  /** What is in it from the tuning shop, see `packSetup`. Empty for a car as it comes. */
  parts: string;
  /** 0 is new, 1 is broken. */
  damage: number;
  /** What is driven instead of the car. Empty for the car. */
  ride: '' | 'plane' | 'train';
  /** Which plane, and where it points: three numbers for its nose and three for its top. Empty in everything else. */
  plane: string;
  axes: number[];
  /** How often this player has hit others with paint, and how often they have washed what they drive. */
  hits: number;
  washes: number;
  /** Only in the train: metres along the line, speed, what the engine gives, and the goods on the waggon. */
  train: number[];
  /** A menu is open. */
  paused: boolean;
  /** How often this horn was pressed, and how often the car was in the water. */
  honks: number;
  horn: string;
  swims: number;
  /** In a race: gates passed, and metres to the next one. */
  gates: number;
  ahead: number;
  /** Drift points on the course of a duel. */
  points: number;
  /** Police cars of the computer that are at the bumper of this one now. */
  grabbed: number;
  /** In the getaway gang: the police have this one, and a friend has to come. */
  stopped: boolean;
}
/** Everything that all players share: other cars, the train and the time of day. Only one computer sends it. */
export interface WorldState {
  kind: 'world';
  t: number;
  hour: number;
  /** How many days have passed. The weather follows from it. */
  day: number;
  /** False when somebody has stopped the clock at an hour they like. */
  passes: boolean;
  /** Seconds that everybody counts together, for people on zebras. */
  beat: number;
  /** Which choice of the referee this is, see `SkyMessage`. */
  choice: number;
  /** One row of numbers for each car, see `Driver.pack`. */
  city: number[][];
  country: number[][];
  train: number[];
}
/** The referee has chosen a time of day, or somebody has come and has to know it. `choice` counts up. */
export interface SkyMessage {
  kind: 'sky';
  hour: number;
  /** How many days have passed. The weather follows from it. */
  day: number;
  passes: boolean;
  choice: number;
}
/** The police that chase the sender: x, y, z, yaw and speed of each car. An empty row is a car that is not there. */
export interface PoliceState {
  kind: 'police';
  t: number;
  howls: boolean;
  cars: number[][];
  /** Spikes on the road: x, y, z, yaw. And the helicopter with its light: x, y, z, yaw, and where the light falls. Empty when there are none. */
  spikes: number[];
  flyer: number[];
}
/** Somebody has hit a car that another computer drives. That one is told how it slides away. */
export interface PushMessage {
  kind: 'push';
  to: number;
  what: 'city' | 'country' | 'police' | 'bot' | 'roof';
  number: number;
  /** Two parts of the speed, and the spin. */
  slide: number[];
  /** In the derby: how much of the car that has broken. */
  harm: number;
}
/** Two players have bumped into each other, and the sender was the first to notice. */
export interface HitMessage {
  kind: 'hit';
  to: number;
  /** What it adds to the speed of the other car. */
  vx: number;
  vz: number;
  /** From the car of the sender to the other one. */
  nx: number;
  nz: number;
  speed: number;
}
/** How a game stands. Only the referee sends it, and it says everything each time. */
export interface MatchState {
  kind: 'match';
  /** A new number for every game. */
  id: number;
  game: 'cops' | 'race' | 'paint' | 'ball' | 'tag' | 'hide' | 'derby' | 'gang' | 'drift';
  /**
   * `ask`: everybody still drives around and says yes or no. `ready`: everybody is at the start and waits. `over`: the result is shown. `ended`:
   * there is no game any more.
   */
  phase: 'ask' | 'ready' | 'run' | 'over' | 'ended';
  /** Who has started it, and who has said yes, the asker first. */
  asker: number;
  yes: number[];
  /** What the asker has chosen, see `read` of each game in `rules/games`. */
  rules: number[];
  /** Rounds of cops and robbers, from 0. */
  round: number;
  /** Seconds: until nobody is asked any more, until the start, or in cops and robbers until the robber has won. In a race those since the start. */
  clock: number;
  total: number;
  /** Those who play. In `ask` those who have not said no. */
  players: number[];
  /** In tag whoever is "it", and in hide and seek the first one who seeks. */
  robber: number;
  /** In hide and seek: those who were found, and seek as well now. In the getaway gang those whom the police have at the moment. */
  found: number[];
  /** How nearly the robber is caught, 0..1. */
  held: number;
  /** `nobody`: only the asker wanted to play. */
  result: '' | 'away' | 'caught' | 'nobody';
  /** With the ball: everybody who was there at the start, in the order that makes the teams. It stays as it is when somebody leaves. */
  teams: number[];
  /** Goals of the two teams. Empty in every other game. */
  score: number[];
  /** Which street or course. */
  place: number;
  course: string;
  /**
   * Everybody who was there at the start: who, the model and the paint of the car. Names are made from that, also of those who have left, and also on
   * a computer that has only come later.
   */
  cars: [number, string, number][];
  /** Who and seconds, the best first: those who have finished the race, or how long each robber got away. With paint it is who and hits, in tag how long
   * everybody was "it", and in hide and seek how long nobody has found them. */
  list: number[][];
}
/** The ball of the stadium. Only the computer that leads the world sends it. */
export interface BallMessage {
  kind: 'ball';
  t: number;
  /** Place and speed. */
  at: number[];
  /** Goals of both teams since the room is open. They only count up, because a message could get lost. */
  goals: number[];
}
/** Cars of the computer that play in the stadium: x, y, z, yaw, speed and turn of each. Only the computer that leads the world sends them. */
export interface BotsMessage {
  kind: 'bots';
  t: number;
  cars: number[][];
  /** How broken each of them is, 1 is out. */
  damage: number[];
}
/** Blobs of paint that somebody has just shot: place and speed of each. */
export interface ShotsMessage {
  kind: 'shots';
  color: number;
  blobs: number[][];
}
/** Somebody was hit, as the computer of the one who shot has seen it. Everybody hears it, because everybody sees the blot. */
export interface SplatMessage {
  kind: 'splat';
  /** Not `to`: that would be a message for one player only. */
  who: number;
  color: number;
  /** Where, seen from the middle of what was hit, and which way that place looks. */
  at: number[];
  /** It brings a point. */
  counts: boolean;
}
/** Somebody would like to start or to stop a game, or answers whether they play. */
export interface WishMessage {
  kind: 'wish';
  wish: 'cops' | 'race' | 'paint' | 'ball' | 'tag' | 'hide' | 'derby' | 'gang' | 'drift' | 'stop' | 'yes' | 'no';
  course: string;
  /** What was chosen, see `choices` of each game in `rules/games`. */
  rules: readonly number[];
  /** Those who go on driving around and are not asked. */
  without: readonly number[];
  /** An answer: the number of the game that was asked about. Another one may have begun on the way. */
  about: number;
}
/**
 * Between two computers that get to know each other. The room deals with these itself. `hello` and `no` have to stay as they are for
 * ever: they are the only words that two different versions say to each other.
 */
export type RoomMessage =
  | { kind: 'hello'; version: string }
  | { kind: 'welcome'; you: number; others: number[] }
  | { kind: 'no'; why: 'full' | 'version'; version: string }
  | { kind: 'joined'; who: number }
  | { kind: 'left'; who: number }
  | { kind: 'bye' };
export type GameMessage =
  | CarState
  | WorldState
  | SkyMessage
  | PoliceState
  | PushMessage
  | HitMessage
  | MatchState
  | WishMessage
  | ShotsMessage
  | BallMessage
  | BotsMessage
  | SplatMessage;
export type Message = RoomMessage | GameMessage;

/** Returns what is good about a value, or undefined. */
type Check = (v: unknown) => unknown;
/** A number that is not further from zero than `most`. "Not a number" and "infinite" are never that. */
const within =
  (most: number): Check =>
  (v) =>
    typeof v === 'number' && Math.abs(v) <= most ? v : undefined;
/** Seconds: a page that has been open for months. */
const seconds = within(1e7),
  since: Check = (v) => (Number(v) >= 0 ? seconds(v) : undefined),
  /** The island is a few kilometres wide. */
  metres = within(2e4),
  /** Metres a second. A blob of paint from a jet in a dive does less than four hundred. */
  speed = within(500),
  /** Radians, or radians a second. */
  angle = within(1e3),
  /** Part of a direction that is one metre long. */
  part = within(1.01);
const LARGEST = 1e6;
/** Colours are larger than anything else. */
const color: Check = (v) => (Number.isInteger(v) && Number(v) >= 0 && Number(v) <= 0xffffff ? v : undefined);
const share: Check = (v) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : undefined);
const count: Check = (v) => (Number.isInteger(v) && Number(v) >= 0 && Number(v) <= LARGEST ? v : undefined);
const yesOrNo: Check = (v) => (typeof v === 'boolean' ? v : undefined);
const text: Check = (v) => (typeof v === 'string' && v.length <= 40 ? v : undefined);
const oneOf =
  (...all: string[]): Check =>
  (v) =>
    all.find((a) => a === v);
const list =
  (check: Check, longest: number): Check =>
  (v) => {
    if (!Array.isArray(v) || v.length > longest) return undefined;
    const good = v.map(check);
    return good.includes(undefined) ? undefined : good;
  };
/** A row with a meaning for each place: all of them, or an empty row for something that is not there. */
const row =
  (...checks: Check[]): Check =>
  (v) => {
    if (!Array.isArray(v) || (v.length && v.length !== checks.length)) return undefined;
    const good = v.map((x, i) => checks[i](x));
    return good.includes(undefined) ? undefined : good;
  };
const either =
  (...checks: Check[]): Check =>
  (v) => {
    for (const check of checks) {
      const good = check(v);
      if (good !== undefined) return good;
    }
    return undefined;
  };
const full =
  (check: Check): Check =>
  (v) =>
    Array.isArray(v) && v.length ? check(v) : undefined;
/** x, y, z, yaw, speed, and how it slides: seconds, speed along x and z, spin. Then where it is on its way. */
const DRIVER = [metres, metres, metres, angle, speed, within(10), speed, speed, angle],
  /** The three next crossings, and where it parks, for how many seconds already. */
  CITY = row(...DRIVER, ...Array<Check>(8).fill(within(1000))),
  /** Road, direction, and metres along it. */
  COUNTRY = row(...DRIVER, count, within(1), metres),
  /** x, y, z, yaw, speed, turn */
  POLICE = row(metres, metres, metres, angle, speed, angle),
  /** Metres along the line, speed, throttle, and the goods on the waggon: one bit for each kind */
  TRAIN = row(metres, speed, share, within(63)),
  /** Seconds, head start, how hard to catch, police of the computer. Which values are possible is known to the referee. */
  RULES = row(seconds, seconds, within(10), within(10)),
  /** Speed along x and z, spin */
  SLIDE = full(row(speed, speed, angle));
/** Every number only once: a player who stands in a list twice would count twice. `who` finds the number in an entry. */
const once =
  (check: Check, who: (entry: unknown) => unknown = (entry) => entry): Check =>
  (v) => {
    const good = check(v) as unknown[] | undefined;
    return good && new Set(good.map(who)).size === good.length ? good : undefined;
  };
const first = (entry: unknown) => (entry as unknown[])[0];
/** More cars than the leader ever sends, and more police than ever chase somebody. Each one costs memory here. */
const MOST_TRAFFIC = 60,
  MOST_POLICE = 8;

const SHAPES: { [K in Message['kind']]: Record<Exclude<keyof Extract<Message, { kind: K }>, 'kind'>, Check> } = {
  hello: { version: text },
  welcome: { you: count, others: list(count, 8) },
  no: { why: oneOf('full', 'version'), version: text },
  joined: { who: count },
  left: { who: count },
  bye: {},
  car: {
    t: seconds,
    x: metres,
    y: metres,
    z: metres,
    vx: speed,
    vy: speed,
    vz: speed,
    yaw: angle,
    pitch: angle,
    roll: angle,
    turn: angle,
    steer: angle,
    braking: yesOrNo,
    car: text,
    paint: color,
    parts: text,
    damage: share,
    ride: oneOf('', 'plane', 'train'),
    plane: text,
    axes: row(part, part, part, part, part, part),
    hits: count,
    washes: count,
    train: TRAIN,
    paused: yesOrNo,
    honks: count,
    horn: text,
    swims: count,
    gates: count,
    ahead: within(1e5),
    points: count,
    grabbed: count,
    stopped: yesOrNo,
  },
  sky: { hour: within(24), day: count, passes: yesOrNo, choice: count },
  world: {
    t: seconds,
    hour: within(24),
    day: count,
    passes: yesOrNo,
    beat: seconds,
    choice: count,
    city: list(CITY, MOST_TRAFFIC),
    country: list(COUNTRY, MOST_TRAFFIC),
    train: TRAIN,
  },
  police: {
    t: seconds,
    howls: yesOrNo,
    cars: list(POLICE, MOST_POLICE),
    spikes: row(metres, metres, metres, angle),
    // Where it is, and where its light falls when that is on
    flyer: either(row(metres, metres, metres, angle, metres, metres), row(metres, metres, metres, angle)),
  },
  push: { to: count, what: oneOf('city', 'country', 'police', 'bot', 'roof'), number: count, slide: SLIDE, harm: part },
  hit: { to: count, vx: speed, vz: speed, nx: part, nz: part, speed },
  ball: {
    t: seconds,
    at: full(row(metres, metres, metres, speed, speed, speed)),
    goals: full(row(count, count)),
  },
  bots: { t: seconds, cars: list(full(POLICE), MOST_CARS), damage: list(part, MOST_CARS) },
  shots: { color, blobs: list(full(row(metres, metres, metres, speed, speed, speed)), 12) },
  splat: {
    who: count,
    color,
    at: full(row(within(30), within(30), within(30), part, part, part)),
    counts: yesOrNo,
  },
  match: {
    id: count,
    game: oneOf('cops', 'race', 'paint', 'ball', 'tag', 'hide', 'derby', 'gang', 'drift'),
    phase: oneOf('ask', 'ready', 'run', 'over', 'ended'),
    asker: count,
    yes: once(list(count, MOST_PLAYERS)),
    rules: RULES,
    round: count,
    clock: seconds,
    total: seconds,
    players: once(list(count, MOST_PLAYERS)),
    robber: count,
    found: once(list(count, MOST_PLAYERS)),
    held: share,
    result: oneOf('', 'away', 'caught', 'nobody'),
    teams: once(list(count, MOST_PLAYERS)),
    score: row(count, count),
    place: count,
    course: text,
    cars: once(list(full(row(count, text, color)), MOST_PLAYERS), first),
    // Who, and how many seconds
    list: once(list(full(row(count, since)), MOST_CARS), first),
  },
  wish: {
    wish: oneOf('cops', 'race', 'paint', 'ball', 'tag', 'hide', 'derby', 'gang', 'drift', 'stop', 'yes', 'no'),
    course: text,
    rules: RULES,
    without: once(list(count, MOST_PLAYERS)),
    about: count,
  },
};

/**
 * What came over the network, or undefined when it is no message of this game. Nothing else of the game ever sees data from
 * outside: a broken or a nasty message must not put anything strange into the world, so only known fields with sensible values pass.
 */
export function readMessage(data: unknown): Message | undefined {
  if (typeof data !== 'object' || data === null) return undefined;
  const { kind } = data as { kind?: unknown };
  if (typeof kind !== 'string' || !Object.hasOwn(SHAPES, kind)) return undefined;
  const out: Record<string, unknown> = { kind };
  for (const [name, check] of Object.entries(SHAPES[kind as Message['kind']] as Record<string, Check>)) {
    const value = check((data as Record<string, unknown>)[name]);
    if (value === undefined) return undefined;
    out[name] = value;
  }
  // Whoever has left can still stand in the result. But no more people than a room has places have ever begun a game together.
  if (kind === 'match') {
    const { game, players, cars, list } = out as unknown as MatchState,
      all = new Set([...players, ...[...cars, ...list].map(([who]) => who)]);
    // In the derby the cars of the computer are in the list as well.
    if (all.size > (game === 'derby' ? MOST_PLAYERS + MOST_CARS : MOST_PLAYERS)) return undefined;
  }
  return out as unknown as Message;
}
/** How broken a car is. Never rounded up: 1 means that it does not drive any more, and that has to be true. */
export const shortDamage = (v: number) => Math.floor(Math.min(1, v) * 1000) / 1000;
/** Shorter on the way: nobody sees a tenth of a millimetre. */
export const short = (v: number, digits = 2) => Math.round(v * 10 ** digits) / 10 ** digits;
