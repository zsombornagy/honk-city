import { describe, expect, it } from 'vitest';
import { clockText } from '../src/core/text';
import { type Course, JOBS, Job, keepRace, medalTime, RACES, raceText, SLIDES } from '../src/rules/jobs';
import { newSave, progressOn } from '../src/rules/save';
import { MAP_ID, makeLayout } from '../src/world/plan';

const layout = makeLayout();
/** The end of a course, with this medal, after so many seconds or for so many points. */
function finish(course: Course, save = newSave(), { medal = 0, time = 0, points = 0, extra = 0 } = {}) {
  const job = new Job(JOBS.find((j) => j.course === course)!, { layout, from: layout.garage.stop });
  Object.assign(job, { medal, time, points, extra, earned: 20 });
  const progress = progressOn(save, MAP_ID);
  return { said: keepRace(job, course, save, progress), save, progress, job };
}

describe('the end of a race', () => {
  const [course] = RACES,
    { length } = finish(course).job,
    gold = medalTime(course, length, 3);

  it('keeps the best time and the best medal, not the last ones', () => {
    const { save, progress, said } = finish(course, undefined, { medal: 3, time: 60 });
    expect(said).toEqual({ title: `🥇 ${clockText(60)}`, text: 'Gold!' });
    expect(finish(course, save, { medal: 1, time: 90 }).said.title).toBe(`🥉 ${clockText(90)}`);
    expect([progress.medals[course.id], progress.times[course.id]]).toEqual([3, 60]);
    expect(finish(course, save, { medal: 3, time: 50 }).said.title).toContain('Your best time!');
    expect(progress.times[course.id]).toBe(50);
    expect([save.stats.races, save.money - newSave().money]).toEqual([3, 60]);
  });
  it('says what the next medal needs, with the seconds that slippery roads have cost', () => {
    expect(finish(course, undefined, { medal: 2, time: 99 }).said.text).toBe(
      `The next medal is under ${clockText(gold)}`,
    );
    expect(finish(course, undefined, { medal: 2, time: 99, extra: 10 }).said.text).toBe(
      `The next medal is under ${clockText(gold + 10)}`,
    );
    expect(finish(course, undefined, { time: 999 }).said.text).toMatch(/^Bronze is under/);
  });
  it('shows on the way which medal it would be now', () => {
    const { job } = finish(course, undefined, { time: gold - 1 });
    expect(raceText(job, course)).toBe(`${clockText(gold - 1)} · 🥇 until ${clockText(gold)}`);
    job.time = 9999;
    expect(raceText(job, course)).toContain('keep going!');
  });
});

describe('the end of a course for slides', () => {
  const [course] = SLIDES,
    [most, , least] = course.points!;

  it('keeps the most points, and says how many the next medal needs', () => {
    const { save, progress, said } = finish(course, undefined, { medal: 1, points: least });
    expect(said).toEqual({ title: `🥉 ${least} points`, text: `The next medal is for ${course.points![1]}` });
    finish(course, save, { points: 10 });
    expect([progress.medals[course.id], progress.points[course.id]]).toEqual([1, least]);
    expect(finish(course, save, { medal: 3, points: most }).said).toEqual({
      title: `🥇 ${most} points Your best!`,
      text: 'Gold!',
    });
    // A race is something else, and there is a goal for those.
    expect(save.stats.races).toBe(0);
  });
  it('counts the slide that goes on as well', () => {
    const { job } = finish(course, undefined, { points: 0 });
    Object.assign(job, { points: least - 100, sliding: 100 });
    expect(raceText(job, course)).toBe(`${least} points · 🥈 for ${course.points![1]}`);
  });
});
