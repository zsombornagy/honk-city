import { DIZZY, type JobDefinition, type RideLines } from './types';

const LINES: RideLines = {
  good: ['Again! Again!', 'Best school bus ever!', 'We are early? Oh no!'],
  late: ['We missed maths! Thank you!', 'The bell rang without us.'],
  shaken: ['My sandwich is in my hair!', 'That was a rollercoaster!'],
};
const HELLO = ['Good morning, bus!', 'I forgot my homework!', 'Can I sit in front?', 'My sandwich is a dinosaur!'];
const CHILDREN = 4;

export const schoolBus: JobDefinition = {
  id: 'bus',
  icon: '🎒',
  name: 'School bus',
  about: 'Fetch the children and bring them to school.',
  color: 0xff9f1c,
  fragile: { icon: '😀', what: 'riders', warning: DIZZY },
  riderSize: 0.72,
  chat: ['Are we there yet?', 'She started it!', 'Can we go to the beach?', 'I can see my house!', 'La la la la la!'],
  startsAt: (layout) => layout.school.stop,
  plan({ layout, addHouse, addBuilding }) {
    for (let i = 0; i < CHILDREN; i++) addHouse('pickup', 190, 480);
    addBuilding(layout.school);
  },
  announce: () => ({ title: '🎒 Four children are waiting!', text: 'Fetch them one by one, then drive to school.' }),
  title: (job) => (job.stop.task === 'pickup' ? `🎒 Fetch child ${job.index + 1} of ${CHILDREN}` : '🏫 Now to school!'),
  marker: (stop) => ({ icon: stop.task === 'pickup' ? '👋' : '🏫' }),
  arrive(visit) {
    if (visit.stop.task === 'pickup') {
      visit.job.riders++;
      return { say: visit.say(HELLO) };
    }
    visit.job.riders = 0;
    return { pay: 36, tip: visit.tip(), say: visit.comment(LINES) };
  },
  count(stats, { riders }) {
    stats.kids += riders;
  },
  finished: 'Everybody is at school!',
};
