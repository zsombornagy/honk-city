import type { HornId } from '../audio/sound';

/** Paint is free. */
export const PAINTS = [
  { name: 'Yellow', color: 0xffc93c },
  { name: 'Red', color: 0xf2553d },
  { name: 'Blue', color: 0x2f8fd0 },
  { name: 'Green', color: 0x37b36b },
  { name: 'Pink', color: 0xff8fc4 },
  { name: 'Purple', color: 0x8d5bd6 },
  { name: 'White', color: 0xffffff },
  { name: 'Black', color: 0x2b2f3a },
  { name: 'Orange', color: 0xff8a2b },
  { name: 'Turquoise', color: 0x3fd0c9 },
];

/** What the garage sells besides cars. */
export const HORNS: { id: HornId; name: string; price: number }[] = [
  { id: 'beep', name: '🚗 Beep', price: 0 },
  { id: 'duck', name: '🦆 Duck', price: 15 },
  { id: 'cow', name: '🐄 Cow', price: 25 },
  { id: 'ooga', name: '🤡 Ooga', price: 30 },
  { id: 'truck', name: '🚛 Truck', price: 40 },
  { id: 'trumpet', name: '🎺 Trumpet', price: 60 },
];
