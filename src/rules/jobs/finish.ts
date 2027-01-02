import { clockText } from '../../core/text';
import type { Progress, Save } from '../save';
import { type Course, MEDAL_ICONS, type Medal, medalFor, medalTime, slideMedal } from './courses';
import type { Job } from './job';
import { keepSlides } from './slides';

/** The best medal counts, also when this round was worse. */
function keepMedal(medals: Progress['medals'], { id }: Course, medal: number) {
  medals[id] = Math.max(medals[id] ?? 0, medal);
}
/** Keeps what was reached in a race or on a course for slides, and says it. */
export function keepRace(job: Job, course: Course, save: Save, progress: Progress): { title: string; text: string } {
  save.money += job.earned;
  const { medal, time } = job;
  if (course.points) {
    const got = keepSlides(job, save.stats),
      best = progress.points[course.id] ?? 0;
    keepMedal(progress.medals, course, job.medal);
    progress.points[course.id] = Math.max(best, got);
    return {
      title: `${MEDAL_ICONS[medal] || '🌀'} ${got} points${best && got > best ? ' Your best!' : ''}`,
      text: medal === 3 ? 'Gold!' : `${medal ? 'The next medal is' : 'Bronze is'} for ${course.points[2 - medal]}`,
    };
  }
  const best = progress.times[course.id],
    record = !best || time < best;
  save.stats.races++;
  keepMedal(progress.medals, course, medal);
  if (record) progress.times[course.id] = time;
  const next =
    medal < 3 &&
    `${medal ? 'The next medal is' : 'Bronze is'} under ${clockText(medalTime(course, job.length, (medal + 1) as Medal) + job.extra)}`;
  return {
    title: `${MEDAL_ICONS[medal] || '🏁'} ${clockText(time)}${record && best ? ' Your best time!' : ''}`,
    text: next || 'Gold!',
  };
}
/** On the way: the time or the points so far, and which medal that would be. */
export function raceText(job: Job, course: Course): string {
  if (course.points) {
    const got = job.points + job.sliding,
      next = slideMedal(course, got) + 1;
    return `${Math.round(got / 10) * 10} points${next > 3 ? ` · ${MEDAL_ICONS[3]}` : ` · ${MEDAL_ICONS[next]} for ${course.points[3 - next]}`}`;
  }
  const medal = medalFor(course, job.length, job.time - job.extra);
  return `${clockText(job.time)} · ${medal ? `${MEDAL_ICONS[medal]} until ${clockText(medalTime(course, job.length, medal) + job.extra)}` : 'keep going!'}`;
}
