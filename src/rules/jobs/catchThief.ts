import type { JobDefinition } from './types';

const OUCH = ['Hey! Mind my car!', 'My socks! I mean... your socks!', 'You will never catch me!'];

export const catchThief: JobDefinition = {
  id: 'thief',
  icon: '🚓',
  name: 'Catch the thief',
  about: 'Somebody stole all the socks! Bump the car three times.',
  color: 0x3d7bff,
  mayDriveFast: true,
  siren: true,
  chasesThief: true,
  startsAt: (layout) => layout.policeStation.stop,
  plan({ layout, addSpot }) {
    // One spot for all three stops: the game moves it along with the thief.
    const { x, z } = layout.policeStation.stop,
      spot = { x, z, label: 'the thief' };
    for (let i = 0; i < 3; i++) addSpot('ram', spot);
  },
  timeLimit: () => 150,
  announce: () => ({ title: '🚓 There is the sock thief!', text: 'Bump the black car three times.' }),
  title: (job) => `🚓 Bump the thief: ${job.index} of ${job.stops.length}`,
  marker: () => ({ icon: '🧦', size: 0.75, beam: false }),
  arrive: (visit) =>
    visit.last
      ? { pay: 40, tip: Math.round(visit.timeLeft * 25), say: 'OK, OK! Here are the socks!' }
      : { say: visit.say(OUCH) },
  countFinished(stats) {
    stats.thieves++;
  },
  finished: 'You caught the thief!',
};
