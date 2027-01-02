import { HONK_CITY } from '../../world/plan';
import { ambulance } from './ambulance';
import { catchThief } from './catchThief';
import { COURSES } from './courses';
import { duckRescue } from './duckRescue';
import { eggs } from './eggs';
import { fireBrigade } from './fireBrigade';
import { hikers } from './hikers';
import { pizza } from './pizza';
import { post } from './post';
import { race } from './race';
import { schoolBus } from './schoolBus';
import { slides } from './slides';
import { taxi } from './taxi';
import type { JobDefinition } from './types';

/** Every job on this map, in the order of the list of things to do. */
export const JOBS: JobDefinition[] = [
  pizza,
  taxi,
  fireBrigade,
  catchThief,
  schoolBus,
  ambulance,
  duckRescue,
  post,
  eggs,
  hikers,
  ...COURSES.map((course) => (course.points ? slides(course) : race(course))),
].filter((job) => HONK_CITY || !job.onlyInHonkCity);
export const jobById = (id: string): JobDefinition => {
  const job = JOBS.find((j) => j.id === id);
  if (!job) throw new Error(`There is no job "${id}"`);
  return job;
};

export {
  COURSES,
  type Course,
  MEDAL_ICONS,
  type Medal,
  medalFor,
  medalTime,
  RACES,
  SLIDES,
  slideMedal,
} from './courses';
export { keepRace, raceText } from './finish';
export { type Arrival, Job } from './job';
export { keepSlides } from './slides';
export type { JobDefinition, MarkerLook, Stop, Task, Visit } from './types';
