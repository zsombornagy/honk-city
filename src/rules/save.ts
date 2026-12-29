import type { HornId } from '../audio/sound';
import type { DayMode } from '../core/clock';
import type { Bindings } from '../input/bindings';
import type { CarId } from '../vehicles/catalog';
import type { GearMode } from '../vehicles/gearbox';
import { VERSION } from './releases';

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
}
export interface Save {
  version: number;
  money: number;
  stars: number[];
  cars: CarId[];
  car: CarId;
  colors: Partial<Record<CarId, number>>;
  horns: HornId[];
  horn: HornId;
  stats: Stats;
  /** Best medal and best time in seconds of each race course. */
  medals: Record<string, number>;
  times: Record<string, number>;
  goals: string[];
  /** Places of the big island that the player has been to. */
  found: string[];
  gearMode: GearMode;
  steerRange: number;
  volume: number;
  bindings?: Bindings;
  view: View;
  /** Time of day in the game, 0 to 24, and whether it passes. */
  hour: number;
  dayMode: DayMode;
  /** The version whose news the player has seen. Empty in saves from before there was news. */
  seenVersion: string;
}
export type View = 'behind' | 'inside' | 'bonnet' | 'far';
export const VIEWS: Record<View, string> = {
  behind: 'Behind the car',
  inside: 'Inside the car',
  bonnet: 'On the bonnet',
  far: 'From far away',
};
export const newSave = (): Save => ({
  version: SAVE_VERSION,
  money: 0,
  stars: [],
  cars: ['bean'],
  car: 'bean',
  colors: {},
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
  },
  medals: {},
  times: {},
  goals: [],
  found: [],
  gearMode: 'auto',
  steerRange: 0.35,
  volume: 0.7,
  view: 'behind',
  // Enough of the day left to learn how to drive
  hour: 9,
  dayMode: 'passes',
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
  let version = typeof save.version === 'number' ? save.version : 0;
  for (; version < SAVE_VERSION; version++) save = MIGRATIONS[version](save);
  // A save from a newer game stays what it is.
  return { ...save, version };
}

export function load(): Save {
  const fresh = newSave();
  try {
    const text = localStorage.getItem(KEY);
    if (!text) return fresh;
    const old = migrate(JSON.parse(text)) as Partial<Save>;
    return { ...fresh, ...old, stats: { ...fresh.stats, ...old.stats } };
  } catch {
    return fresh;
  }
}
/** Another tab of the game has saved something: what this one knows is out of date. */
export function onSavedElsewhere(tell: () => void) {
  addEventListener('storage', (e) => {
    if (e.key === KEY) tell();
  });
}
export function store(s: Save) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private window: play without saving */
  }
}
