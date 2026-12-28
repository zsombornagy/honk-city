export type BodyKind = 'bean' | 'pickup' | 'icecream' | 'rocket' | 'monster';

export interface CarSpec {
  id: BodyKind;
  name: string;
  blurb: string;
  price: number;
  /** Top speed of each gear in m/s. */
  gears: number[];
  reverse: number;
  /** Strongest acceleration in first gear, m/s². */
  power: number;
  grip: number;
  length: number;
  width: number;
  wheelRadius: number;
  /** Heavier cars push traffic further. */
  mass: number;
}

export const CARS: CarSpec[] = [
  { id: 'bean', name: 'The Bean', blurb: 'Small, round and always hungry.', price: 0,
    gears: [9, 15, 21, 27, 33, 38], reverse: 8, power: 7, grip: 12, length: 3.5, width: 1.8, wheelRadius: 0.34, mass: 1 },
  { id: 'pickup', name: 'Muddy Buddy', blurb: 'Does not care about grass.', price: 120,
    gears: [9, 15, 22, 28, 34, 40], reverse: 9, power: 7.5, grip: 12, length: 4.7, width: 2.05, wheelRadius: 0.45, mass: 1.7 },
  { id: 'icecream', name: 'Sir Scoops', blurb: 'An ice cream van with big dreams.', price: 200,
    gears: [8, 14, 20, 26, 32, 37], reverse: 8, power: 6.8, grip: 10.5, length: 4.6, width: 2.05, wheelRadius: 0.38, mass: 1.6 },
  { id: 'rocket', name: 'Red Rocket', blurb: 'Very low. Very fast. Very loud.', price: 400,
    gears: [13, 22, 31, 40, 49, 58], reverse: 10, power: 11, grip: 15, length: 4.3, width: 2, wheelRadius: 0.35, mass: 1.2 },
  { id: 'monster', name: 'Big Stomper', blurb: 'What was that bump?', price: 600,
    gears: [10, 17, 25, 32, 39, 45], reverse: 10, power: 10, grip: 12, length: 4.6, width: 2.6, wheelRadius: 0.85, mass: 3 },
];
export const carById = (id: string) => CARS.find((c) => c.id === id) ?? CARS[0];
