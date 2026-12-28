import type { HornId } from '../audio/sound';

/** Paint is free. */
export const PAINTS = [
  0xffc93c, 0xf2553d, 0x2f8fd0, 0x37b36b, 0xff8fc4, 0x8d5bd6, 0xffffff, 0x2b2f3a, 0xff8a2b, 0x3fd0c9,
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
