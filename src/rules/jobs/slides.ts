import type { Stats } from '../save';
import { type Course, slideMedal } from './courses';
import type { Job } from './job';
import { PRIZES, race } from './race';
import type { JobDefinition } from './types';

/** All gates are done: the chain that still goes on is safe as well, and may be the best one ever. Returns all points. */
export function keepSlides(job: Pick<Job, 'points' | 'sliding'>, stats: Stats): number {
  stats.bestDrift = Math.max(stats.bestDrift, job.sliding);
  job.points += job.sliding;
  job.sliding = 0;
  return job.points;
}

/** A course where nobody looks at the clock: the medals are for drift points. */
export const slides = (course: Course): JobDefinition => ({
  ...race(course),
  icon: '🌀',
  color: 0xc08bff,
  announce: () => ({
    title: '🌀 Go sideways!',
    text: `${course.name}: gold is for ${course.points?.[0]} points. Steer into a bend and pull the handbrake!`,
  }),
  title: (job) => `🌀 Gate ${job.index + 1} of ${job.stops.length}`,
  marker: () => ({ icon: '🌀', size: 1.9 }),
  arrive({ job, last }) {
    // Whoever still slides through the last gate keeps all of it.
    if (last) job.medal = slideMedal(course, job.points + job.sliding);
    return { pay: last ? PRIZES[job.medal] : 0, stars: 2 + job.medal };
  },
  finished: 'Finished!',
});
