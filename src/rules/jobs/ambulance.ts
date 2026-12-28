import { DIZZY, type JobDefinition, type RideLines } from './types';

const LINES: RideLines = {
  good: ['The doctor says: plop! Fixed.', 'I feel better already!', 'You drive like an angel.'],
  late: ['It got better on the way here.', 'I read the whole newspaper.'],
  shaken: ['Now my other foot is stuck too!', 'I see little birds.'],
};
const HELLO = [
  'My head is stuck in a bucket!',
  'I sneezed my socks off!',
  'I swallowed a whistle! Tweeet!',
  'I glued my hand to a cheese!',
  'My hiccups are backwards!',
];

export const ambulance: JobDefinition = {
  id: 'ambulance',
  icon: '🚑',
  name: 'Ambulance',
  about: 'Fetch people with very silly problems.',
  color: 0xff6b6b,
  fragile: { icon: '🤕', what: 'riders', warning: DIZZY },
  chat: [
    'Is it far? Asking for my foot.',
    'Tweeet! Sorry.',
    'Do hospitals have pudding?',
    'Turn on the siren! Please!',
  ],
  mayDriveFast: true,
  siren: true,
  startsAt: (layout) => layout.hospital.stop,
  plan({ layout, addHouse, addBuilding }) {
    for (let i = 0; i < 2; i++) {
      addHouse('pickup', 320, 750);
      addBuilding(layout.hospital);
    }
  },
  announce: () => ({ title: '🚑 Two people need the hospital!', text: 'Fetch them one by one. You may drive fast.' }),
  title: (job) => (job.stop.task === 'pickup' ? '🚑 Fetch the patient' : '🏥 Quick, to the hospital!'),
  marker: (stop) => ({ icon: stop.task === 'pickup' ? '👋' : '🏥' }),
  arrive(visit) {
    if (visit.stop.task === 'pickup') {
      visit.job.riders++;
      return { say: visit.say(HELLO) };
    }
    visit.job.riders = 0;
    return { pay: Math.round(8 + visit.distance / 28), tip: visit.tip(), say: visit.comment(LINES) };
  },
  count(stats, { riders }) {
    stats.patients += riders;
  },
  finished: 'Everybody is at the hospital!',
};
