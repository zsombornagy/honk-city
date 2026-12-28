import { type Crossing, LANE, PITCH, roadAt, type Spot } from '../../world/plan';

export type Medal = 1 | 2 | 3;
/** Icons for no medal, bronze, silver and gold. */
export const MEDAL_ICONS = ['', '🥉', '🥈', '🥇'];

/** Crossings to pass. Medal times come from an average speed in m/s: gold, silver, bronze. */
export interface Course {
  id: string;
  name: string;
  start: Crossing;
  gates: Crossing[];
  /** Ends where it starts. */
  lap: boolean;
  speeds: [number, number, number];
}

export const COURSES: Course[] = [
  {
    id: 'block',
    name: 'Fountain Dash',
    start: [1, 0],
    gates: [
      [1, 2],
      [3, 2],
      [3, 0],
      [1, 0],
    ],
    lap: true,
    speeds: [14, 11, 8],
  },
  {
    id: 'zigzag',
    name: 'Zigzag Zoom',
    start: [5, 4],
    gates: [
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
    lap: false,
    speeds: [11, 9, 7],
  },
  {
    id: 'tour',
    name: 'Grand Tour',
    start: [6, 2],
    gates: [
      [6, 4],
      [6, 6],
      [3, 6],
      [0, 6],
      [0, 3],
      [0, 0],
      [3, 0],
      [6, 0],
    ],
    lap: true,
    speeds: [19, 15, 11],
  },
];
export const courseStart = (c: Course): Spot => ({
  x: roadAt(c.start[0]) - LANE,
  z: roadAt(c.start[1]) + PITCH / 2,
  label: c.name,
});
/** Slowest time in seconds for a medal on a course of this many metres. */
export const medalTime = (course: Course, metres: number, medal: Medal) =>
  Math.round(metres / course.speeds[3 - medal]) + 3;
/** The best medal for a time. */
export const medalFor = (course: Course, metres: number, seconds: number): 0 | Medal =>
  ([3, 2, 1] as const).find((m) => seconds <= medalTime(course, metres, m)) ?? 0;
