import type { HornId } from '../core/audio';
import type { Bindings } from '../input/bindings';
import type { GearMode } from '../vehicle/gearbox';
import type { BodyKind } from '../vehicle/specs';

export interface Stats {
  pizzas: number; perfectPizzas: number; pizzaRounds: number; taxi: number; happyTaxi: number;
  knocked: number; bestJump: number; topSpeed: number; splashes: number; honks: number; drift: number; hydrants: number; sixth: number;
  kids: number; patients: number; fires: number; ducks: number; races: number; thieves: number; escapes: number; caught: number; repairs: number; pins: number; strikes: number;
}
export interface Save {
  money: number;
  stars: number[];
  cars: BodyKind[]; car: BodyKind;
  colors: Partial<Record<BodyKind, number>>;
  horns: HornId[]; horn: HornId;
  stats: Stats;
  /** Best medal and best time of each race. */
  medals: Record<string, number>;
  times: Record<string, number>;
  goals: string[];
  gearMode: GearMode;
  steerRange: number;
  volume: number;
  bindings?: Bindings;
  view: View;
}
export type View = 'behind' | 'inside' | 'bonnet' | 'far';
export const VIEWS: Record<View, string> = { behind: 'Behind the car', inside: 'Inside the car', bonnet: 'On the bonnet', far: 'From far away' };
export const newSave = (): Save => ({
  money: 0, stars: [], cars: ['bean'], car: 'bean', colors: {}, horns: ['beep'], horn: 'beep',
  stats: { pizzas: 0, perfectPizzas: 0, pizzaRounds: 0, taxi: 0, happyTaxi: 0, knocked: 0, bestJump: 0, topSpeed: 0, splashes: 0, honks: 0, drift: 0, hydrants: 0, sixth: 0,
    kids: 0, patients: 0, fires: 0, ducks: 0, races: 0, thieves: 0, escapes: 0, caught: 0, repairs: 0, pins: 0, strikes: 0 },
  medals: {}, times: {}, goals: [], gearMode: 'auto', steerRange: 0.35, volume: 0.7, view: 'behind',
});

const KEY = 'honk-city';
export function load(): Save {
  const fresh = newSave();
  try {
    const old = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Save>;
    return { ...fresh, ...old, stats: { ...fresh.stats, ...old.stats } };
  } catch {
    return fresh;
  }
}
export function store(s: Save) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private window: play without saving */ }
}
