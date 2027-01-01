import { type CarId, type CarSpec, carSpec } from './catalog';
import { itemsOf } from './looks';
import { type Setup, SHELVES, tuned } from './tuning';

type Shelf = (typeof SHELVES)[number];
type Item = ReturnType<typeof itemsOf>[number];
/** The part of a save that the shop has to know: coins, the car that is driven, what was bought for each car, and what is in it. */
export interface Customer {
  money: number;
  car: CarId;
  parts: Partial<Record<CarId, string[]>>;
  setups: Partial<Record<CarId, Setup>>;
}
/** What is in the car that is driven now. */
export const setupOf = (save: Customer): Setup => save.setups[save.car] ?? {};
/** The car that is driven now, with its parts, or with other ones to try. */
export const tunedCar = (save: Customer, setup = setupOf(save)): CarSpec => tuned(carSpec(save.car), setup);
const nameOf = (shelf: Shelf, item: Item) => `${shelf.id}:${item.id}`;
/** What came with the car is always there. Everything else belongs to one car: a wing of the one does not fit onto the other. */
export const ownsPart = (save: Customer, shelf: Shelf, item: Item): boolean =>
  item === itemsOf(shelf)[0] || !!save.parts[save.car]?.includes(nameOf(shelf, item));
export const isFitted = (save: Customer, shelf: Shelf, item: Item): boolean => {
  const all = itemsOf(shelf),
    chosen = all.find((i) => i.id === setupOf(save)[shelf.id]) ?? all[0];
  return chosen === item;
};
/** The parts of the car with this one instead of what is on that shelf now. */
export const withPart = (save: Customer, shelf: Shelf, item: Item): Setup => ({
  ...setupOf(save),
  [shelf.id]: item.id,
});
/** Puts a part into the car, and pays for it the first time. False when there is not enough money. */
export function fit(save: Customer, shelf: Shelf, item: Item): boolean {
  if (!ownsPart(save, shelf, item)) {
    if (save.money < item.price) return false;
    save.money -= item.price;
    save.parts[save.car] = [...(save.parts[save.car] ?? []), nameOf(shelf, item)];
  }
  save.setups[save.car] = withPart(save, shelf, item);
  return true;
}

/** What a test drive is about: the part that is not in the car otherwise. */
export function triedPart(save: Customer, trial: Setup) {
  const own = setupOf(save);
  for (const shelf of SHELVES) {
    const item = itemsOf(shelf).find((i) => i.id === trial[shelf.id]);
    if (item && item.id !== (own[shelf.id] ?? 'usual')) return { shelf, item };
  }
  return undefined;
}
/** For the display while one drives: one should feel for exactly that. */
export function trialText(save: Customer, trial: Setup): { title: string; text: string } {
  const tried = triedPart(save, trial);
  if (!tried) return { title: '🏁 Test drive', text: 'Race, turn, brake: how does it feel?' };
  const { shelf, item } = tried;
  return {
    title: `${shelf.icon} ${item.name}`,
    text: 'good' in item ? `👍 ${item.good} 👎 ${item.bad}` : 'It only looks good, and changes nothing else.',
  };
}
