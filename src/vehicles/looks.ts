import type { Group, Part } from './tuning';

/** Things that only look good. They change nothing about how a car drives, so they have no bad side. */
export type LookGroup = 'rims' | 'stripes' | 'neon' | 'roof';
export interface Look {
  id: string;
  name: string;
  price: number;
  /** Colour of whatever it is, if it has one. */
  color?: number;
}
export interface LookShelf {
  id: LookGroup;
  name: string;
  icon: string;
  looks: readonly [Look, ...Look[]];
}
const none = (name: string): Look => ({ id: 'usual', name, price: 0 });
export const LOOKS: readonly LookShelf[] = [
  {
    id: 'rims',
    name: 'Rims',
    icon: '✨',
    looks: [
      none('Usual rims'),
      { id: 'gold', name: 'Gold', price: 30, color: 0xffc23a },
      { id: 'black', name: 'Black', price: 15, color: 0x202228 },
      { id: 'pink', name: 'Bubblegum', price: 15, color: 0xff6fb5 },
      { id: 'green', name: 'Slime', price: 15, color: 0x7ed957 },
    ],
  },
  {
    id: 'stripes',
    name: 'Stripes',
    icon: '🦓',
    looks: [
      none('No stripes'),
      { id: 'white', name: 'White', price: 20, color: 0xf8f5ec },
      { id: 'black', name: 'Black', price: 20, color: 0x1d1f24 },
      { id: 'red', name: 'Red', price: 20, color: 0xe0352b },
      { id: 'gold', name: 'Gold', price: 35, color: 0xffc23a },
    ],
  },
  {
    id: 'neon',
    name: 'Light below',
    icon: '💡',
    looks: [
      none('No light'),
      { id: 'blue', name: 'Blue', price: 40, color: 0x3aa0ff },
      { id: 'pink', name: 'Pink', price: 40, color: 0xff4fb0 },
      { id: 'green', name: 'Green', price: 40, color: 0x5cff6a },
      { id: 'purple', name: 'Purple', price: 40, color: 0xa45cff },
    ],
  },
  {
    id: 'roof',
    name: 'On the roof',
    icon: '🎩',
    looks: [
      none('Nothing'),
      { id: 'hat', name: 'A top hat', price: 45 },
      { id: 'propeller', name: 'A propeller', price: 45 },
      { id: 'crown', name: 'A crown', price: 90 },
      { id: 'pizza', name: 'A pizza', price: 30 },
      { id: 'fin', name: 'A shark fin', price: 35 },
    ],
  },
];
/** What is chosen of everything that only looks good. */
export type Style = Partial<Record<LookGroup, string>>;
export const lookOf = (shelf: LookShelf, style: Style): Look =>
  shelf.looks.find((l) => l.id === style[shelf.id]) ?? shelf.looks[0];
/** Both kinds of things have a shelf in the shop. */
export const itemsOf = (shelf: Group | LookShelf): readonly (Part | Look)[] =>
  'parts' in shelf ? shelf.parts : shelf.looks;
