import type { EngineVoice } from '../audio/engineModel';
import type { CarSpec } from './catalog/types';
import { itemsOf, LOOKS, type LookShelf, lookOf, type Style } from './looks';

/** What parts change about how a car drives, beside the numbers that every car has. 1 is as usual, and 0 for what is usually not there. */
export interface Tune {
  /** The brake pedal. */
  brakes: number;
  /** Hold on grass, sand, snow and in the water, and how much those hold the car back. */
  softGrip: number;
  softDrag: number;
  /** Hold on a wet road and on ice. */
  wetGrip: number;
  iceGrip: number;
  /** More hold the faster it is: so much more at 40 m/s. */
  downforce: number;
  /** m/s² that the tyres bring onto the road from standing. What the engine gives beyond that only makes smoke. */
  traction: number;
  /** Out of breath: the part of its push that the engine has lost at top speed. Less than nothing is one that only wakes up there. */
  fade: number;
}
export const USUAL_TUNE: Tune = {
  ...{ brakes: 1, softGrip: 1, softDrag: 1, wetGrip: 1, iceGrip: 1 },
  ...{ downforce: 0, traction: Infinity, fade: 0 },
};

export type PartGroup = 'engine' | 'tyres' | 'spoiler' | 'springs' | 'gears' | 'body';
export interface Part {
  id: string;
  name: string;
  /** For whoever chooses: what is good about it, and what is bad. */
  good: string;
  bad: string;
  price: number;
  /** Changes a copy of the numbers. */
  fit(spec: CarSpec, tune: Tune): void;
}
export interface Group {
  id: PartGroup;
  name: string;
  icon: string;
  /** The first one is what the car comes with. */
  parts: readonly [Part, ...Part[]];
}
const usual = (name: string): Part => ({
  ...{ id: 'usual', name, good: 'Good at everything', bad: 'Best at nothing', price: 0 },
  fit: () => {},
});
const faster = (spec: CarSpec, by: number) => {
  spec.gears = spec.gears.map((v) => v * by);
};
const voice = (spec: CarSpec, change: Partial<EngineVoice>) => {
  spec.engine = { ...spec.engine, ...change };
};

/** Every part is good for something and bad for something else. `tests/tuning.test.ts` drives all of them and would notice one that is simply better. */
export const TUNING: readonly Group[] = [
  {
    id: 'engine',
    name: 'Engine',
    icon: '⚙️',
    parts: [
      usual('The usual engine'),
      {
        ...{ id: 'big', name: 'Big Bertha', price: 120 },
        good: 'Very fast on long roads',
        bad: 'Heavy nose, wheels that spin',
        fit(spec, tune) {
          spec.power *= 1.2;
          faster(spec, 1.12);
          spec.mass *= 1.25;
          spec.grip *= 0.93;
          tune.traction = Math.min(tune.traction, spec.grip * 0.5);
          tune.fade -= 0.12;
          voice(spec, {
            cylinders: 8,
            idle: 650,
            redline: 5400,
            burble: 0.9,
            pipe: 2.3,
            open: 0.75,
            pops: 0.6,
            volume: 1,
          });
          // The camera on the bonnet looks over it.
          spec.bonnetView = { ...spec.bonnetView, height: spec.bonnetView.height + 0.16 };
        },
      },
      {
        ...{ id: 'electric', name: 'Lightning Box', price: 120 },
        good: 'Starts like a rocket',
        bad: 'Low top speed, and a heavy battery',
        fit(spec, tune) {
          spec.power *= 1.4;
          faster(spec, 0.84);
          tune.fade += 0.6;
          spec.mass *= 1.2;
          voice(spec, {
            cylinders: 12,
            idle: 500,
            redline: 15000,
            burble: 0,
            pipe: 0.25,
            open: 0.05,
            clatter: 0,
            pops: 0,
            volume: 0.45,
          });
        },
      },
      {
        ...{ id: 'small', name: 'Sewing Machine', price: 60 },
        good: 'Light, so the car loves bends',
        bad: 'Not much power',
        fit(spec) {
          spec.power *= 0.84;
          faster(spec, 0.96);
          spec.mass *= 0.8;
          spec.grip *= 1.08;
          voice(spec, {
            cylinders: 2,
            idle: 1300,
            redline: 9800,
            burble: 0.3,
            pipe: 0.6,
            open: 0.5,
            clatter: 0.8,
            volume: 0.7,
          });
        },
      },
    ],
  },
  {
    id: 'tyres',
    name: 'Tyres',
    icon: '🛞',
    parts: [
      usual('Usual tyres'),
      {
        ...{ id: 'race', name: 'Racing tyres', price: 70 },
        good: 'Stick to the road like glue',
        bad: 'Helpless on grass, snow and in the rain',
        fit(spec, tune) {
          spec.grip *= 1.17;
          tune.brakes *= 1.15;
          tune.softGrip *= 0.6;
          tune.softDrag *= 1.7;
          tune.wetGrip *= 0.68;
          tune.iceGrip *= 0.85;
        },
      },
      {
        ...{ id: 'rough', name: 'Monster tyres', price: 70 },
        good: 'Grass, sand, snow and ice do not bother them',
        bad: 'Slow in bends, long way to stop',
        fit(spec, tune) {
          spec.grip *= 0.87;
          tune.brakes *= 0.88;
          tune.softGrip *= 1.45;
          tune.softDrag *= 0.3;
          tune.wetGrip *= 1.15;
          tune.iceGrip *= 1.5;
          faster(spec, 0.97);
          spec.wheelRadius *= 1.12;
        },
      },
      {
        ...{ id: 'hard', name: 'Bath soap', price: 40 },
        good: 'Slide beautifully and roll for ever',
        bad: 'Slide also when you do not want to',
        fit(spec, tune) {
          spec.grip *= 0.76;
          tune.brakes *= 0.72;
          tune.iceGrip *= 0.75;
          faster(spec, 1.07);
          spec.air = (spec.air ?? 1) * 0.85;
        },
      },
    ],
  },
  {
    id: 'spoiler',
    name: 'Spoiler',
    icon: '🪽',
    parts: [
      usual('No spoiler'),
      {
        ...{ id: 'lip', name: 'A little lip', price: 30 },
        good: 'A bit more hold in fast bends',
        bad: 'A bit less top speed',
        fit(spec, tune) {
          spec.wing = 'lip';
          tune.downforce += 0.25;
          spec.air = (spec.air ?? 1) * 1.12;
          faster(spec, 0.985);
        },
      },
      {
        ...{ id: 'wing', name: 'Racing wing', price: 80 },
        good: 'Fast bends, as if on rails',
        bad: 'The wind holds it back',
        fit(spec, tune) {
          spec.wing = 'wing';
          tune.downforce += 0.42;
          spec.air = (spec.air ?? 1) * 1.3;
          faster(spec, 0.955);
        },
      },
      {
        ...{ id: 'barn', name: 'Barn door', price: 110 },
        good: 'The most hold there is at speed',
        bad: 'As fast as a barn door',
        fit(spec, tune) {
          spec.wing = 'barn';
          tune.downforce += 0.75;
          spec.air = (spec.air ?? 1) * 1.4;
          faster(spec, 0.93);
          spec.mass *= 1.05;
        },
      },
    ],
  },
  {
    id: 'springs',
    name: 'Springs',
    icon: '🌀',
    parts: [
      usual('Usual springs'),
      {
        ...{ id: 'low', name: 'Down to the road', price: 50 },
        good: 'Calm and quick in bends',
        bad: 'Gets stuck in every meadow',
        fit(spec, tune) {
          spec.lift = -0.07;
          spec.grip *= 1.07;
          tune.softGrip *= 0.85;
          tune.softDrag *= 1.6;
        },
      },
      {
        ...{ id: 'high', name: 'On stilts', price: 50 },
        good: 'Drives over everything',
        bad: 'Leans like a ship in bends',
        fit(spec, tune) {
          spec.lift = 0.2;
          spec.bonnetView = { ...spec.bonnetView, height: spec.bonnetView.height + 0.2 };
          spec.grip *= 0.9;
          tune.softGrip *= 1.3;
          tune.softDrag *= 0.45;
        },
      },
    ],
  },
  {
    id: 'gears',
    name: 'Gears',
    icon: '🔩',
    parts: [
      usual('Usual gears'),
      {
        ...{ id: 'short', name: 'Short gears', price: 40 },
        good: 'Away from the traffic light first',
        bad: 'At the end too early',
        fit(spec, tune) {
          spec.power *= 1.14;
          faster(spec, 0.89);
          tune.fade += 0.35;
        },
      },
      {
        ...{ id: 'long', name: 'Long gears', price: 40 },
        good: 'Goes on and on',
        bad: 'Sets off like a cow',
        fit(spec, tune) {
          spec.power *= 0.87;
          faster(spec, 1.12);
          tune.fade -= 0.35;
        },
      },
    ],
  },
  {
    id: 'body',
    name: 'Body',
    icon: '🚘',
    parts: [
      usual('The usual body'),
      {
        ...{ id: 'light', name: 'Made of paper', price: 60 },
        good: 'Light and lively',
        bad: 'Breaks when you look at it',
        fit(spec, tune) {
          spec.power *= 1.07;
          spec.mass *= 0.72;
          tune.brakes *= 1.08;
          spec.crash = { ...spec.crash, damage: spec.crash.damage * 1.7 };
        },
      },
      {
        ...{ id: 'armour', name: 'Made of iron', price: 90 },
        good: 'Hardly breaks, and pushes everybody',
        bad: 'Heavy: slow to start and to stop',
        fit(spec, tune) {
          spec.power *= 0.85;
          spec.mass *= 1.7;
          tune.brakes *= 0.85;
          spec.crash = { ...spec.crash, damage: spec.crash.damage * 0.45 };
        },
      },
      {
        ...{ id: 'limo', name: 'Limousine', price: 150 },
        good: 'Hard to break, and everybody looks',
        bad: 'No bend is wide enough',
        fit(spec, tune) {
          spec.stretch = spec.length * 0.45;
          spec.length += spec.stretch;
          spec.bonnetView = { ...spec.bonnetView, forward: spec.bonnetView.forward + spec.stretch / 2 };
          spec.mass *= 1.3;
          spec.power *= 0.95;
          tune.downforce += 0.14;
          tune.brakes *= 1.05;
          spec.crash = { ...spec.crash, damage: spec.crash.damage * 0.8 };
          spec.chaseDistance *= 1.2;
        },
      },
    ],
  },
];
/** Which part of each group is in a car. What is not there is as usual. */
export type Setup = Partial<Record<PartGroup, string>> & Style;
export const partOf = (group: Group, setup: Setup): Part =>
  group.parts.find((p) => p.id === setup[group.id]) ?? group.parts[0];
/** Nothing was changed. */
export const isUsual = (setup: Setup): boolean => TUNING.every((g) => partOf(g, setup) === g.parts[0]);

/** Only what is really chosen: an empty style is none. */
const chosenLooks = (style: Style): Style | undefined => {
  const chosen = LOOKS.filter((shelf) => lookOf(shelf, style) !== shelf.looks[0]).map((shelf) => [
    shelf.id,
    style[shelf.id],
  ]);
  return chosen.length ? Object.fromEntries(chosen) : undefined;
};
/** The car with these parts. Without any it is the very same object, so nothing at all is different. */
export function tuned(spec: CarSpec, setup: Setup = {}): CarSpec {
  const style = chosenLooks(setup);
  if (isUsual(setup)) return style ? { ...spec, style } : spec;
  const car: CarSpec = { ...spec, style },
    tune = { ...USUAL_TUNE };
  for (const group of TUNING) partOf(group, setup).fit(car, tune);
  // Only what the physics has to ask about.
  car.tune = tune;
  car.shows = { engine: setup.engine, tyres: setup.tyres, body: setup.body };
  return car;
}
/** All shelves of the shop, in their order. The order counts: `packSetup` writes places in it. */
export const SHELVES: readonly (Group | LookShelf)[] = [...TUNING, ...LOOKS];
/** What is in a car as a few digits, for other computers: one for each shelf. */
export const packSetup = (setup: Setup): string => {
  const places = SHELVES.map((shelf) =>
    Math.max(
      0,
      itemsOf(shelf).findIndex((i) => i.id === setup[shelf.id]),
    ),
  );
  return places.some(Boolean) ? places.join('') : '';
};
export const readSetup = (text: string): Setup =>
  Object.fromEntries(
    SHELVES.flatMap((shelf, i) => {
      const item = itemsOf(shelf)[Number(text[i] ?? 0)];
      return item && item !== itemsOf(shelf)[0] ? [[shelf.id, item.id]] : [];
    }),
  );

/** What a car is good at, for the bars in the shop. */
export type Skill = 'start' | 'speed' | 'bends' | 'fastBends' | 'meadow' | 'brakes' | 'strength' | 'weight';
export const SKILLS: Record<Skill, string> = {
  start: 'Setting off',
  speed: 'Top speed',
  bends: 'Tight bends',
  fastBends: 'Fast bends',
  meadow: 'Off the road',
  brakes: 'Brakes',
  strength: 'Hard to break',
  weight: 'Weight',
};
/** A quick guess for each of them. `tests/tuning.test.ts` compares it with what happens when somebody drives. */
export function skillsOf(spec: CarSpec): Record<Skill, number> {
  const { power, grip, air = 1, length, mass, crash, offroad, tune = USUAL_TUNE } = spec,
    nimble = Math.min(1, (3.9 / length) ** 0.4);
  return {
    start: Math.min(power, tune.traction * 1.15),
    speed: (spec.gears[spec.gears.length - 1] * (1 - tune.fade * 0.28)) / air ** 0.22,
    bends: Math.sqrt(grip) * nimble,
    fastBends: Math.sqrt(grip * (1 + tune.downforce * 0.42)) * nimble,
    meadow:
      (Math.sqrt(grip * tune.softGrip) * nimble) /
      (1 + Math.max(0, tune.softDrag - 1) * 0.2 + (offroad ? 0 : tune.softDrag * 0.1)),
    brakes: tune.brakes,
    strength: 1 / crash.damage,
    weight: mass,
  };
}
/** How much better or worse a car is than another one, for each skill: 0.1 is ten percent more. */
export function compare(now: CarSpec, before: CarSpec): Record<Skill, number> {
  const [a, b] = [skillsOf(now), skillsOf(before)];
  return Object.fromEntries((Object.keys(SKILLS) as Skill[]).map((k) => [k, a[k] / b[k] - 1])) as Record<Skill, number>;
}
