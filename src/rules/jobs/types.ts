import type { Building, Layout, Spot } from '../../world/plan';
import type { Stats } from '../save';
import type { Course } from './courses';
import type { Job } from './job';

/**
 * What to do at a stop:
 * deliver, pickup and dropoff need the car to stand still for a moment, hose needs it to stand until the fire
 * is out, through means just driving through, and ram means bumping into a moving car.
 */
export type Task = 'deliver' | 'pickup' | 'dropoff' | 'hose' | 'through' | 'ram';
export interface Stop {
  spot: Spot;
  building?: Building;
  task: Task;
}

/** Helps a job to choose its stops. */
export interface JobPlanner {
  readonly layout: Layout;
  /** Rises with every round of this job, from 0. */
  readonly level: number;
  /** A house nobody has been to in this job. The way there is `min` to `max` metres along the roads. */
  addHouse(task: Task, min: number, max: number): void;
  /** One of these buildings anywhere on the island, `min` to `max` metres away. */
  addFar(task: Task, buildings: readonly Building[], min: number, max: number): void;
  addBuilding(building: Building): void;
  addSpot(task: Task, spot: Spot): void;
  /** So many different ones out of a list. */
  choose<T>(list: readonly T[], count: number): T[];
}

/** How a visit to a stop went. */
export interface Visit {
  job: Job;
  stop: Stop;
  inTime: boolean;
  /** Part of the time that is left, 0..1. */
  timeLeft: number;
  /** 1 is untouched, 0 is pizza soup or a very dizzy passenger. */
  care: number;
  /** Hardly a bump, or nothing on board that minds. */
  careful: boolean;
  /** Metres along the roads. */
  distance: number;
  last: boolean;
  /** The usual tip, for speed and for care. */
  tip(): number;
  /** One of the lines, depending on how the ride was. */
  comment(lines: RideLines): string;
  say(lines: readonly string[]): string;
}
export interface Reward {
  pay?: number;
  tip?: number;
  /** 1..5, worked out from the visit when it is left out. */
  stars?: number;
  say?: string;
}
export interface RideLines {
  good: string[];
  late: string[];
  shaken: string[];
}

/** Warning of jobs with people on board. */
export const DIZZY = '😵 Your passenger feels dizzy';

export interface MarkerLook {
  icon: string;
  size?: number;
  /** The column of light. */
  beam?: boolean;
}

/** Everything about one kind of job. A new job is one file like this and one line in the list. */
export interface JobDefinition {
  id: string;
  icon: string;
  name: string;
  about: string;
  color: number;
  /** The ring where it starts. */
  startsAt(layout: Layout): Spot;
  /** Makes the job harder with experience. */
  level?(stats: Stats): number;
  plan(planner: JobPlanner): void;
  /** Seconds for the whole job. Without it every stop has a clock of its own. */
  timeLimit?(job: Job): number;

  /** What must not be shaken: the icon next to the bar. `cargo` is on board all the time, `riders` only when somebody is. */
  fragile?: {
    icon: string;
    what: 'cargo' | 'riders';
    /** After a bump. */
    warning: string;
  };
  /** People who are in the car from the start. */
  ridersAtStart?(level: number): number;
  /** Children are smaller. */
  riderSize?: number;
  /** What passengers say on the way. */
  chat?: string[];
  /** The police do not mind fast driving. */
  mayDriveFast?: boolean;
  siren?: boolean;
  /** The stops move: the player follows the thief. */
  chasesThief?: boolean;
  /** Something stands at every stop. */
  shows?: 'duck';
  /** How close to drive to a `through` stop, in metres. */
  gateRadius?: number;
  course?: Course;
  /** Said for every payment, instead of the stars. */
  thanks?: string;
  /** Stays at the edge of the map when it is far away. */
  alwaysOnMap?: boolean;
  /** Needs the villages, farms or mountains of the big island, so it is not on other maps. */
  onlyInHonkCity?: boolean;

  /** Big message at the start. */
  announce(job: Job): { title: string; text: string };
  /** What to do now, in a few words. */
  title(job: Job): string;
  marker(stop: Stop): MarkerLook;
  arrive(visit: Visit): Reward;
  /** Counts for the goals. `riders` is how many got out here. */
  count?(stats: Stats, visit: { stop: Stop; perfect: boolean; riders: number }): void;
  countFinished?(stats: Stats): void;
  finished: string;
}
