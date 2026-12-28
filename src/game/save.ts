import type { HornId } from '../core/audio';
import type { Bindings } from '../input/bindings';
import type { GearMode } from '../vehicle/gearbox';
import type { BodyKind } from '../vehicle/specs';

export interface Stats {
  pizzas: number; perfectPizzas: number; pizzaRounds: number; taxi: number; happyTaxi: number;
  knocked: number; bestJump: number; topSpeed: number; splashes: number; honks: number; drift: number; hydrants: number; sixth: number;
}
export interface Save {
  money: number;
  stars: number[];
  cars: BodyKind[]; car: BodyKind;
  colors: Partial<Record<BodyKind, number>>;
  horns: HornId[]; horn: HornId;
  stats: Stats;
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
  stats: { pizzas: 0, perfectPizzas: 0, pizzaRounds: 0, taxi: 0, happyTaxi: 0, knocked: 0, bestJump: 0, topSpeed: 0, splashes: 0, honks: 0, drift: 0, hydrants: 0, sixth: 0 },
  goals: [], gearMode: 'auto', steerRange: 0.35, volume: 0.7, view: 'behind',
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
