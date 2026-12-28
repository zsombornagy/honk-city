import { clockText } from '../../core/text';
import { roadAt } from '../../world/plan';
import { type Course, courseStart, medalFor, medalTime } from './courses';
import type { JobDefinition } from './types';

/** Coins for no medal, bronze, silver and gold. */
const PRIZES = [8, 20, 35, 60];

/** Every course is a job of its own: through all gates, with a medal at the end. */
export const race = (course: Course): JobDefinition => ({
  id: `race:${course.id}`,
  icon: '🏁',
  name: course.name,
  about: 'Through all the gates, as fast as you can. No police!',
  color: 0xffffff,
  course,
  mayDriveFast: true,
  gateRadius: 9,
  startsAt: () => courseStart(course),
  plan({ addSpot }) {
    for (const [i, j] of course.gates) addSpot('through', { x: roadAt(i), z: roadAt(j), label: course.name });
    if (course.lap) addSpot('through', courseStart(course));
  },
  timeLimit: (job) => medalTime(course, job.length, 1),
  announce: (job) => ({
    title: '🏁 Go go go!',
    text: `${course.name}: gold is under ${clockText(medalTime(course, job.length, 3))}`,
  }),
  title: (job) => `🏁 Gate ${job.index + 1} of ${job.stops.length}`,
  marker: () => ({ icon: '🏁', size: 1.9 }),
  arrive({ job, last }) {
    if (last) job.medal = medalFor(course, job.length, job.time);
    return { pay: last ? PRIZES[job.medal] : 0, stars: 2 + job.medal };
  },
  finished: 'Finished!',
});
