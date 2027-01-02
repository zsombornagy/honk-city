import type { HornId } from '../audio/sound';
import type { DayMode } from '../core/clock';
import { DAY_MODES } from '../core/clock';
import { PICTURE_MODES, type PictureMode } from '../core/quality';
import { type Bindings, STICK_GEARS } from '../input/bindings';
import { type ButtonChoices, isFreeButton } from '../input/controller';
import { isFree, type KeyChoices } from '../input/keys';
import type { CarId } from '../vehicles/catalog';
import type { GearMode } from '../vehicles/gearbox';
import type { Setup } from '../vehicles/tuning';
import { VERSION } from './releases';
import { HORNS } from './shop';

/** Everything that is counted, for the goals. */
export interface Stats {
  pizzas: number;
  perfectPizzas: number;
  pizzaRounds: number;
  taxi: number;
  happyTaxi: number;
  knocked: number;
  bestJump: number;
  topSpeed: number;
  splashes: number;
  honks: number;
  drift: number;
  hydrants: number;
  sixth: number;
  kids: number;
  patients: number;
  fires: number;
  ducks: number;
  races: number;
  thieves: number;
  escapes: number;
  caught: number;
  repairs: number;
  pins: number;
  strikes: number;
  parcels: number;
  eggs: number;
  hikers: number;
  tunnelHonks: number;
  /** Chases against the clock that were won, and the minutes of the longest one. */
  hunts: number;
  /** Take-offs, and rounds through all rings in the sky. */
  flights: number;
  /** Things and players that were hit with paint, and balloons. */
  painted: number;
  /** Goals in the stadium that this player has seen from the field. */
  goals: number;
  balloons: number;
  /** People who got out of the bus at another stop than where they got in. */
  riders: number;
  skyRounds: number;
  /** Stops at a railway station, and rounds around the island by train. */
  trainStops: number;
  trainRounds: number;
  /** Goods that have arrived with the train. */
  loads: number;
  longestHunt: number;
  /** Seconds of the longest chase without an end, and the most stars that the police have given. */
  longestRun: number;
  topLevel: number;
  /** Cars that were passed very closely and very fast, and the longest row of them. */
  nearMisses: number;
  missRow: number;
  /** Most points for one chain of drifts. */
  bestDrift: number;
}
/** What was found and won on one map. */
export interface Progress {
  /** Numbers of the stars. */
  stars: number[];
  /** Best medal and best time in seconds of each race course. */
  medals: Record<string, number>;
  times: Record<string, number>;
  /** Most drift points on each course that is made for it. */
  points: Record<string, number>;
  /** Places that the player has been to. */
  found: string[];
}
/** The progress in it is that of Honk City, because it was there first. */
export interface Save extends Progress {
  version: number;
  money: number;
  cars: CarId[];
  car: CarId;
  colors: Partial<Record<CarId, number>>;
  /** What was bought in the tuning shop for each car, such as "engine:big", and what is in it now: one thing from each shelf. */
  parts: Partial<Record<CarId, string[]>>;
  setups: Partial<Record<CarId, Setup>>;
  horns: HornId[];
  horn: HornId;
  stats: Stats;
  goals: string[];
  /** Progress on the maps of real places, by the id of the map. */
  elsewhere: Record<string, Progress>;
  /** What was found without anybody saying that it is there, and how many letters came. */
  surprises: string[];
  letters: number;
  gearMode: GearMode;
  steerRange: number;
  volume: number;
  /** Pictures per second on the screen. */
  showFrames: boolean;
  /** Red arrows on the road show the way. Without them there are still the map and its line. */
  roadArrows: boolean;
  /** A game controller shakes in a crash. */
  rumble: boolean;
  bindings?: Bindings;
  /** Only what the player has changed about the keys, and about the buttons of controllers. */
  keys: KeyChoices;
  buttons: ButtonChoices;
  view: View;
  /** The plane that was flown last, see `PLANES`. */
  plane: string;
  /** Time of day in the game, 0 to 24, and whether it passes. */
  hour: number;
  /** How many days have passed in this game. The weather follows from it, see `core/weather.ts`. */
  day: number;
  dayMode: DayMode;
  /** Beautiful or fast, and how many steps down from the most beautiful look the game has gone by itself, see `Quality`. */
  picture: PictureMode;
  pictureStep: number;
  /** The version whose news the player has seen. Empty in saves from before there was news. */
  seenVersion: string;
}
export type View = 'behind' | 'inside' | 'bonnet' | 'far';
export const VIEWS: Record<View, string> = {
  behind: 'Behind the car',
  inside: 'Driver’s seat',
  bonnet: 'On the bonnet',
  far: 'Further back',
};
const noProgress = (): Progress => ({ stars: [], medals: {}, times: {}, points: {}, found: [] });
export const newSave = (): Save => ({
  ...noProgress(),
  version: SAVE_VERSION,
  money: 0,
  cars: ['bean'],
  car: 'bean',
  colors: {},
  parts: {},
  setups: {},
  horns: ['beep'],
  horn: 'beep',
  stats: {
    pizzas: 0,
    perfectPizzas: 0,
    pizzaRounds: 0,
    taxi: 0,
    happyTaxi: 0,
    knocked: 0,
    bestJump: 0,
    topSpeed: 0,
    splashes: 0,
    honks: 0,
    drift: 0,
    hydrants: 0,
    sixth: 0,
    kids: 0,
    patients: 0,
    fires: 0,
    ducks: 0,
    races: 0,
    thieves: 0,
    escapes: 0,
    caught: 0,
    repairs: 0,
    pins: 0,
    strikes: 0,
    parcels: 0,
    eggs: 0,
    hikers: 0,
    tunnelHonks: 0,
    hunts: 0,
    flights: 0,
    painted: 0,
    goals: 0,
    balloons: 0,
    riders: 0,
    skyRounds: 0,
    trainStops: 0,
    trainRounds: 0,
    loads: 0,
    longestHunt: 0,
    longestRun: 0,
    topLevel: 0,
    nearMisses: 0,
    missRow: 0,
    bestDrift: 0,
  },
  goals: [],
  elsewhere: {},
  surprises: [],
  letters: 0,
  gearMode: 'auto',
  steerRange: 0.35,
  volume: 0.7,
  showFrames: false,
  roadArrows: false,
  rumble: true,
  keys: {},
  buttons: {},
  view: 'behind',
  plane: 'stunt',
  // Enough of the day left to learn how to drive
  hour: 9,
  day: 0,
  dayMode: 'passes',
  picture: 'auto',
  pictureStep: 0,
  seenVersion: VERSION,
});

const KEY = 'honk-city';
/** Rises when old saves have to be changed to fit. New fields do not need that: they start as in a new game. */
export const SAVE_VERSION = 2;
type AnySave = Record<string, unknown>;
/** Step n turns a save of version n into one of version n + 1. Never change a step that players already have. */
const MIGRATIONS: ((save: AnySave) => AnySave)[] = [
  // Saves from before there were versions already look like version 1.
  (save) => save,
  // Without this the news would count as seen, as in a new game.
  (save) => ({ ...save, seenVersion: '' }),
];
export function migrate(save: AnySave): AnySave {
  // A number that never was a version is damage. From the first step on nothing is lost, because every step keeps what it does not know.
  let version = Number.isSafeInteger(save.version) && Number(save.version) >= 0 ? Number(save.version) : 0;
  for (; version < SAVE_VERSION; version++) save = MIGRATIONS[version](save);
  // A save from a newer game stays what it is.
  return { ...save, version };
}

type Table = Record<string, unknown>;
const isTable = (v: unknown): v is Table => typeof v === 'object' && v !== null && !Array.isArray(v);
/** Each check returns what is good about a value, or undefined when nothing is. */
type Check<T> = (v: unknown) => T | undefined;
const number =
  (low = 0, high = Number.MAX_VALUE): Check<number> =>
  (v) =>
    typeof v === 'number' && v >= low && v <= high ? v : undefined;
const yesOrNo: Check<boolean> = (v) => (typeof v === 'boolean' ? v : undefined);
const text: Check<string> = (v) => (typeof v === 'string' ? v : undefined);
const oneOf =
  <T extends string>(all: readonly T[]): Check<T> =>
  (v) =>
    all.find((a) => a === v);
const list =
  <T>(check: Check<T>): Check<T[]> =>
  (v) =>
    Array.isArray(v) ? v.map(check).filter((x) => x !== undefined) : undefined;
const table =
  <T>(check: Check<T>): Check<Record<string, T>> =>
  (v) => {
    if (!isTable(v)) return undefined;
    const good: Record<string, T> = {};
    for (const [key, value] of Object.entries(v)) {
      const kept = check(value);
      if (kept !== undefined) good[key] = kept;
    }
    return good;
  };
/** Which device, and which axis or button of it. */
const place = (v: unknown): v is Table =>
  isTable(v) && typeof v.id === 'string' && [v.n, v.index].every((x) => Number.isSafeInteger(x) && Number(x) >= 0);
const real = (x: unknown) => number(-1e6, 1e6)(x) !== undefined;
/** The two ends of a way. If they are the same, nobody can say how far something is pressed. */
const ends = (a: unknown, b: unknown) => real(a) && real(b) && a !== b;
/** Each kind of control needs other numbers. One that lacks some would drive the car to "not a number", so only that one is forgotten. */
const steering: Check<Table> = (v) => (place(v) && ends(v.left, v.right) ? v : undefined);
const pedal: Check<Table> = (v) =>
  place(v) && (v.kind === 'button' || (v.kind === 'axis' && ends(v.rest, v.full))) ? v : undefined;
const press: Check<Table> = (v) =>
  place(v) && (v.kind === 'button' || (v.kind === 'hat' && real(v.value))) ? v : undefined;
/** Only gears that a stick has. "1.5" would drive the car to "not a number" as well. */
const gears: Check<Table> = (v) => {
  const good = table(press)(v);
  return good && Object.fromEntries(Object.entries(good).filter(([name]) => STICK_GEARS.some((g) => g === name)));
};
const bindings: Check<Bindings> = (v) => {
  if (!isTable(v)) return undefined;
  const good: Table = {};
  for (const [key, value] of Object.entries(v)) {
    const kept =
      key === 'gears'
        ? gears(value)
        : key === 'actions'
          ? table(press)(value)
          : key === 'steer'
            ? steering(value)
            : pedal(value);
    if (kept) good[key] = kept;
  }
  good.gears ??= {};
  good.actions ??= {};
  return good as unknown as Bindings;
};
const names = <T extends string>(all: Record<T, unknown>) => Object.keys(all) as T[];
/** The rules know nothing of car models. With a new car or gear mode, TypeScript asks for it here. */
const CARS: Record<CarId, true> = {
  bean: true,
  wagon: true,
  taxi: true,
  pickup: true,
  goat: true,
  icecream: true,
  camper: true,
  hotdog: true,
  bus: true,
  rocket: true,
  muscle: true,
  fireengine: true,
  monster: true,
  hotrod: true,
  limo: true,
  duck: true,
  comet: true,
  estate: true,
  boxy: true,
  baron: true,
  coupe: true,
  wedge: true,
  streak: true,
  booster: true,
  needle: true,
};
export const CAR_COUNT = Object.keys(CARS).length;
const GEARS: Record<GearMode, true> = { auto: true, stick: true, clutch: true };
const count = number(),
  horn = oneOf(HORNS.map((o) => o.id)),
  car = oneOf(names(CARS));
/** Also ids that this game does not know: an old tab must not throw away what was bought in a newer game. */
const owned = <T extends string>() => list(text) as Check<T[]>;
const CHECKS: { [K in keyof Required<Save>]: Check<Required<Save>[K]> } = {
  version: count,
  money: count,
  stars: list(count),
  cars: owned(),
  car,
  colors: table(number(0, 0xffffff)),
  // Also parts that this version does not know. Such a shelf is as usual until the newer game is back.
  parts: table(list(text)),
  setups: table((v) => (isTable(v) ? table(text)(v) : undefined)) as Check<Save['setups']>,
  horns: owned(),
  horn,
  stats: (v) => ({ ...newSave().stats, ...table(count)(v) }),
  medals: table(count),
  times: table(count),
  points: table(count),
  goals: list(text),
  found: list(text),
  elsewhere: table((v) =>
    isTable(v)
      ? {
          // A newer game may know more about it.
          ...v,
          stars: list(count)(v.stars) ?? [],
          medals: table(count)(v.medals) ?? {},
          times: table(count)(v.times) ?? {},
          points: table(count)(v.points) ?? {},
          found: list(text)(v.found) ?? [],
        }
      : undefined,
  ),
  surprises: list(text),
  letters: count,
  gearMode: oneOf(names(GEARS)),
  steerRange: number(0.01, 1),
  volume: number(0, 1),
  showFrames: yesOrNo,
  roadArrows: yesOrNo,
  rumble: yesOrNo,
  bindings,
  keys: table((v) => (typeof v === 'string' && isFree(v) ? v : undefined)),
  buttons: table((v) => (Number.isInteger(v) && Number(v) >= 0 && isFreeButton(Number(v)) ? Number(v) : undefined)),
  view: oneOf(names(VIEWS)),
  // A plane that this version does not know becomes the first one where it is used.
  plane: text,
  hour: number(0, 24),
  day: number(0, 1e6),
  dayMode: oneOf(names(DAY_MODES)),
  picture: oneOf(names(PICTURE_MODES)),
  pictureStep: number(0, 20),
  seenVersion: text,
};
/** Takes everything that is good from a save that may be damaged. The rest starts as in a new game. */
export function mend(old: AnySave): Save {
  const save: AnySave = { ...old };
  for (const [key, check] of Object.entries(CHECKS)) {
    if (!(key in save)) continue;
    const good = check(save[key]);
    if (good === undefined) delete save[key];
    else save[key] = good;
  }
  const whole: Save = { ...newSave(), ...save };
  // Nobody is without a car and a horn.
  if (!whole.cars.some(car)) whole.cars.unshift('bean');
  if (!whole.cars.includes(whole.car)) whole.car = whole.cars.find(car) ?? 'bean';
  if (!whole.horns.some(horn)) whole.horns.unshift('beep');
  if (!whole.horns.includes(whole.horn)) whole.horn = whole.horns.find(horn) ?? 'beep';
  return whole;
}
/** The progress on a map. Money, cars and goals are the same everywhere. */
export function progressOn(save: Save, map: string): Progress {
  if (map === 'honkCity') return save;
  if (!Object.hasOwn(save.elsewhere, map)) save.elsewhere[map] = noProgress();
  return save.elsewhere[map];
}
/** Whether something of `old` was lost: new fields do not count. */
const lost = (old: AnySave, save: Save) =>
  Object.entries(old).some(([key, value]) =>
    key === 'stats' && isTable(value)
      ? Object.entries(value).some(([k, n]) => (save.stats as unknown as Table)[k] !== n)
      : JSON.stringify(value) !== JSON.stringify((save as unknown as Table)[key]),
  );

/** The progress as this tab has read or written it last. */
let known: string | null = null;
/**
 * Somebody else has written since. The browser tells that too, but a moment later, and not at all to a page that it had put aside and brings back with the "back" button. So
 * whoever wants to write asks first. Nothing at all is no progress of somebody else: then the browser was emptied.
 */
export function savedElsewhere(): boolean {
  try {
    const now = localStorage.getItem(KEY);
    return now !== null && now !== known;
  } catch {
    return false;
  }
}

export function load(): Save {
  let kept: string | null = null;
  try {
    kept = known = localStorage.getItem(KEY);
    if (!kept) return newSave();
    const old = migrate(JSON.parse(kept)),
      save = mend(old);
    if (lost(old, save)) keepDamaged(kept);
    return save;
  } catch {
    if (kept) keepDamaged(kept);
    return newSave();
  }
}
/** The game writes over a damaged save soon. Somebody who looks for it later finds it here. */
function keepDamaged(text: string) {
  try {
    localStorage.setItem(`${KEY}-damaged`, text);
  } catch {
    /* no room for it */
  }
}
/** Another tab of the game has saved something: what this one knows is out of date. */
export function onSavedElsewhere(tell: () => void) {
  addEventListener('storage', (e) => {
    if (e.key === KEY) tell();
  });
}
/** So many older ones are kept. */
const KEPT = 5;
/**
 * Puts other progress in the place of what is here. That is kept beside it, with the time in its name: somebody may have picked the wrong file, and then a second one.
 * False when there is no room for that. Then nothing has changed.
 */
export function exchange(other: Save, now = Date.now()): boolean {
  const before = `${KEY}-before-`,
    copy = `${before}${now}`;
  try {
    const here = localStorage.getItem(KEY);
    if (here) localStorage.setItem(copy, here);
    if (!store(other)) {
      localStorage.removeItem(copy);
      return false;
    }
  } catch {
    return false;
  }
  // Only now: as long as it could still go wrong, every older one may be needed.
  const old = Object.keys(localStorage)
    .filter((key) => key.startsWith(before))
    .sort((a, b) => Number(a.slice(before.length)) - Number(b.slice(before.length)));
  for (const key of old.slice(0, -KEPT)) localStorage.removeItem(key);
  return true;
}
/** False when the browser keeps nothing, as in some private windows. One can play all the same. */
export function store(s: Save): boolean {
  try {
    const text = JSON.stringify(s);
    localStorage.setItem(KEY, text);
    known = text;
    return true;
  } catch {
    return false;
  }
}
