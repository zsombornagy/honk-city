import { onWay, planCountry } from '../../world/plan';
import { DIZZY, type JobDefinition, type RideLines } from './types';

const LINES: RideLines = {
  good: ['Hot chocolate! We are saved!', 'My feet want to thank you.', 'Next year we go to the beach.'],
  late: ['The cows were faster.', 'I have a beard now. I am eight.'],
  shaken: ['I liked the cliff better.', 'My sandwich is wearing my hat.'],
};
const HELLO = [
  'We followed a goat. It was a mistake.',
  'The map was a napkin!',
  'I sat on my compass.',
  'Is this the way to the beach?',
  'We only wanted to see one more flower!',
];
/** Where people get lost, as parts of the mountain roads. */
const LOST: [road: string, part: number][] = [
  ['Yodel Climb', 0.3],
  ['Yodel Climb', 0.55],
  ['Yodel Climb', 0.78],
  ['Muffin Pass', 0.22],
  ['Muffin Pass', 0.45],
  ['Muffin Pass', 0.72],
  ['Summit Track', 0.45],
  ['Summit Track', 0.8],
];
const hut = () => planCountry().buildings.find((b) => b.sign === 'YODEL HUT')!;

/** Up and down the mountain roads. */
export const hikers: JobDefinition = {
  id: 'hikers',
  icon: '🥾',
  name: 'Lost Hikers',
  about: 'Somebody up there took the wrong path. Bring them to the Yodel Hut.',
  onlyInHonkCity: true,
  color: 0x7ac07a,
  fragile: { icon: '🥾', what: 'riders', warning: DIZZY },
  chat: ['Yodeli... no, too tired.', 'Do you have a biscuit?', 'I can see my house from here!', 'My rope is a scarf.'],
  startsAt: () => hut().stop,
  level: (stats) => stats.hikers,
  plan({ level, addSpot, addBuilding, choose }) {
    for (const [road, part] of choose(LOST, 2)) {
      addSpot('pickup', { ...onWay(road, part), label: road });
      addBuilding(hut());
      if (level < 1) return;
    }
  },
  announce: (job) => ({
    title: '🥾 Somebody is lost in the mountains!',
    text: `They were last seen on ${job.stop.spot.label}.`,
  }),
  title: (job) => (job.stop.task === 'pickup' ? '🥾 Find the hiker' : '☕ Hot chocolate at the Yodel Hut!'),
  marker: (stop) => ({ icon: stop.task === 'pickup' ? '👋' : '☕' }),
  arrive(visit) {
    if (visit.stop.task === 'pickup') {
      visit.job.riders++;
      return { say: visit.say(HELLO) };
    }
    visit.job.riders = 0;
    return { pay: Math.round(12 + visit.distance / 25), tip: visit.tip(), say: visit.comment(LINES) };
  },
  count(stats, { riders }) {
    stats.hikers += riders;
  },
  finished: 'Everybody is safe and has a biscuit!',
};
