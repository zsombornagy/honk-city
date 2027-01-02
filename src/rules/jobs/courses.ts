import { type Crossing, HONK_CITY, LANE, onWay, PITCH, roadAt, type Spot, wayByName } from '../../world/plan';
import { placeCourses } from './placeCourses';

export type Medal = 1 | 2 | 3;
/** Icons for no medal, bronze, silver and gold. */
export const MEDAL_ICONS = ['', '🥉', '🥈', '🥇'];

/** Gates to pass. Medal times come from an average speed in m/s: gold, silver, bronze. */
export interface Course {
  id: string;
  name: string;
  about: string;
  start: Spot;
  gates: Spot[];
  /** Ends where it starts. */
  lap: boolean;
  speeds: [number, number, number];
  /**
   * Here the medals are for drift points and not for the time: gold, silver, bronze. Bronze is for one short pull at the handbrake in each bend, and gold for whoever swings from side to side
   * on the way between them as well. A robot in `tests/drift.test.ts` has tried it.
   */
  points?: [number, number, number];
  /** Metres from the middle of a gate to its edge, if not as usual. */
  gateRadius?: number;
}

/** Metres between two gates on the island. */
const GATE_EVERY = 210;
const CITY = 'Through all the gates, as fast as you can. No police!';
/** A course on the crossings of Honk City. It starts beside one of them. */
function inCity(id: string, name: string, start: Crossing, gates: Crossing[], lap: boolean, speeds: Course['speeds']) {
  return {
    id,
    name,
    about: CITY,
    start: { x: roadAt(start[0]) - LANE, z: roadAt(start[1]) + PITCH / 2, label: name },
    gates: gates.map(([i, j]) => ({ x: roadAt(i), z: roadAt(j), label: name })),
    lap,
    speeds,
  } satisfies Course;
}
/** A course on roads of the island, one after the other. A minus before the name drives a road from its end. */
function onIsland(
  id: string,
  name: string,
  about: string,
  roads: string[],
  speeds: Course['speeds'],
  rounds = 1,
  every = GATE_EVERY,
) {
  const gates: Spot[] = [];
  let start: Spot | undefined;
  for (const way of Array.from({ length: rounds }, () => roads).flat()) {
    const back = way.startsWith('-'),
      road = back ? way.slice(1) : way,
      count = Math.max(2, Math.round(wayByName(road).length / every)),
      at = (part: number, aside?: number) => ({
        ...onWay(road, back ? 1 - part : part, { back, aside }),
        label: name,
      });
    start ??= at(0.35 / count);
    // In the middle of a piece, so that no gate stands where roads meet
    for (let i = 1; i <= count; i++) gates.push(at((i - 0.12) / count, 0));
  }
  return { id, name, about, start: start!, gates, lap: false, speeds } satisfies Course;
}
const ofHonkCity = (): Course[] => [
  inCity(
    'block',
    'Fountain Dash',
    [1, 0],
    [
      [1, 2],
      [3, 2],
      [3, 0],
      [1, 0],
    ],
    true,
    [14, 11, 8],
  ),
  inCity(
    'zigzag',
    'Zigzag Zoom',
    [5, 4],
    [
      [5, 5],
      [4, 5],
      [4, 4],
      [3, 4],
      [3, 3],
      [2, 3],
      [2, 2],
      [1, 2],
      [1, 1],
      [0, 1],
      [0, 0],
    ],
    false,
    [11, 9, 7],
  ),
  inCity(
    'tour',
    'Grand Tour',
    [6, 2],
    [
      [6, 4],
      [6, 6],
      [3, 6],
      [0, 6],
      [0, 3],
      [0, 0],
      [3, 0],
      [6, 0],
    ],
    true,
    [19, 15, 11],
  ),
  onIsland(
    'climb',
    'Yodel Hill Climb',
    'Up all the bends to the Yodel Hut. The sheep are watching.',
    ['Yodel Climb'],
    [15, 12, 9],
  ),
  onIsland('rally', 'Lizard Rally', 'Sand, stones and jumps on the floor of the canyon.', ['Canyon Run'], [16, 13, 9]),
  onIsland(
    'speedway',
    'Hot Tyre Two Laps',
    'Twice around the speedway. Find out how fast your car really is!',
    ['Hot Tyre Speedway'],
    [30, 23, 15],
    2,
  ),
  onIsland(
    'island',
    'Around the Island',
    'Desert, tunnel, lake and villages: one very long race.',
    [
      'Coast Road',
      'Cactus Road',
      '-Mesa Road',
      '-Lizard Road',
      '-Mole Tunnel',
      '-Sheep Road',
      '-Cabbage Road',
      'Duck Road',
      'River Road',
      'Tower Road',
    ],
    [21, 17, 12],
  ),
  {
    ...onIsland(
      'whoosh',
      'Whoosh!',
      'Once around the whole island on the highway. Bring the fastest car that you have.',
      ['South Bridge', 'Whoosh Ring Bay', 'Whoosh Ring North', 'Whoosh Ring East', 'Whoosh Ring South'],
      // Gold is for a car that was built for the highway.
      [55, 42, 29],
      1,
      470,
    ),
    // From one beach to the other: nobody can turn around for a gate there, and the next time it comes after ten kilometres.
    gateRadius: 16,
  },
  {
    ...onIsland(
      'slide-speedway',
      'Hot Tyre Slides',
      'Once around the speedway the wrong way, with room for everybody who wants to learn drifting.',
      ['-Hot Tyre Speedway'],
      [12, 10, 8],
    ),
    points: [6000, 2000, 400],
  },
  {
    ...onIsland(
      'slide-climb',
      'Yodel Downhill',
      'Down all the bends of the mountain, sideways. The sheep look the other way.',
      ['-Yodel Climb'],
      [12, 10, 8],
    ),
    points: [4000, 1500, 400],
  },
  {
    ...onIsland(
      'slide-pass',
      'Muffin Slides',
      'Over the pass and down to the desert. Two hairpins, and long bends to dance through.',
      ['Muffin Pass'],
      [12, 10, 8],
    ),
    points: [4000, 1200, 180],
  },
];
/** The races on this map. Their ids are in the saves. */
export const COURSES: Course[] = HONK_CITY ? ofHonkCity() : placeCourses();

/** Those where the time counts, and those where drifting does. */
export const RACES = COURSES.filter((c) => !c.points);
export const SLIDES = COURSES.filter((c) => c.points);

/** Slowest time in seconds for a medal on a course of this many metres. */
export const medalTime = (course: Course, metres: number, medal: Medal) =>
  Math.round(metres / course.speeds[3 - medal]) + 3;
/** The best medal for a time. */
export const medalFor = (course: Course, metres: number, seconds: number): 0 | Medal =>
  ([3, 2, 1] as const).find((m) => seconds <= medalTime(course, metres, m)) ?? 0;
/** The best medal for drift points on a course where they count. */
export const slideMedal = ({ points = [Infinity, Infinity, Infinity] }: Course, got: number): 0 | Medal =>
  ([3, 2, 1] as const).find((m) => got >= points[3 - m]) ?? 0;
