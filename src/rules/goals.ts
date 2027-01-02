import { RACES, SLIDES } from './jobs';
import { CAR_COUNT, type Save } from './save';

/** How much there is on the map of Honk City. Written down, because the goals are the same on every map. */
export const IN_HONK_CITY = { stars: 40, places: 18, races: 8 };

export interface Goal {
  id: string;
  icon: string;
  title: string;
  reward: number;
  /** Can only be reached on the map of Honk City. */
  onlyInHonkCity?: boolean;
  progress: (s: Save) => [number, number];
}

const goldIn = (s: Save, courses: readonly { id: string }[]) => courses.filter(({ id }) => s.medals[id] === 3).length;
const gold = (s: Save) => Object.values(s.medals).filter((m) => m === 3).length;
/** The things to do, from the first minute to the last star. */
export const GOALS: Goal[] = [
  { id: 'pizza1', icon: '🍕', title: 'Deliver your first pizza', reward: 10, progress: (s) => [s.stats.pizzas, 1] },
  { id: 'taxi1', icon: '🚕', title: 'Drive somebody in your taxi', reward: 10, progress: (s) => [s.stats.taxi, 1] },
  { id: 'fire1', icon: '🚒', title: 'Put out a fire', reward: 10, progress: (s) => [s.stats.fires, 1] },
  { id: 'ducks', icon: '🦆', title: 'Rescue 6 ducks', reward: 15, progress: (s) => [s.stats.ducks, 6] },
  { id: 'race1', icon: '🏁', title: 'Finish a race', reward: 15, progress: (s) => [s.stats.races, 1] },
  {
    id: 'place1',
    onlyInHonkCity: true,
    icon: '🌉',
    title: 'Cross a bridge and find a new place',
    reward: 15,
    progress: (s) => [s.found.length, 1],
  },
  { id: 'thief1', icon: '🚓', title: 'Catch the sock thief', reward: 20, progress: (s) => [s.stats.thieves, 1] },
  { id: 'honk', icon: '📯', title: 'Honk 50 times', reward: 10, progress: (s) => [s.stats.honks, 50] },
  {
    id: 'star5',
    onlyInHonkCity: true,
    icon: '⭐',
    title: 'Find 5 stars',
    reward: 25,
    progress: (s) => [s.stars.length, 5],
  },
  {
    id: 'hydrant',
    icon: '💦',
    title: 'Knock over 3 fire hydrants',
    reward: 15,
    progress: (s) => [s.stats.hydrants, 3],
  },
  {
    id: 'jump15',
    icon: '🛫',
    title: 'Jump 15 metres',
    reward: 20,
    progress: (s) => [Math.floor(s.stats.bestJump), 15],
  },
  { id: 'bus1', icon: '🎒', title: 'Bring the children to school', reward: 15, progress: (s) => [s.stats.kids, 4] },
  {
    id: 'patient',
    icon: '🚑',
    title: 'Bring 2 patients to the hospital',
    reward: 15,
    progress: (s) => [s.stats.patients, 2],
  },
  {
    id: 'post1',
    onlyInHonkCity: true,
    icon: '📮',
    title: 'Bring 3 parcels to the villages',
    reward: 20,
    progress: (s) => [s.stats.parcels, 3],
  },
  {
    id: 'tunnel',
    onlyInHonkCity: true,
    icon: '🕳️',
    title: 'Honk in the Mole Tunnel',
    reward: 10,
    progress: (s) => [s.stats.tunnelHonks, 1],
  },
  {
    id: 'escape',
    icon: '🚨',
    title: 'Police chase: shake them off',
    reward: 25,
    progress: (s) => [s.stats.escapes, 1],
  },
  {
    id: 'fly1',
    onlyInHonkCity: true,
    icon: '✈️',
    title: 'Fly the plane at the airport',
    reward: 20,
    progress: (s) => [s.stats.flights, 1],
  },
  {
    id: 'goals5',
    onlyInHonkCity: true,
    icon: '⚽',
    title: 'Push the big ball into a goal of the stadium five times',
    reward: 30,
    progress: (s) => [s.stats.goals, 5],
  },
  {
    id: 'riders25',
    onlyInHonkCity: true,
    icon: '🚏',
    title: 'Take 25 people along with the bus',
    reward: 60,
    progress: (s) => [s.stats.riders, 25],
  },
  {
    id: 'balloons10',
    onlyInHonkCity: true,
    icon: '🎈',
    title: 'Hit ten balloons with paint from a plane',
    reward: 30,
    progress: (s) => [s.stats.balloons, 10],
  },
  {
    id: 'painted25',
    onlyInHonkCity: true,
    icon: '🎨',
    title: 'Paint 25 blots on cars and planes from the air',
    reward: 30,
    progress: (s) => [s.stats.painted, 25],
  },
  {
    id: 'train1',
    onlyInHonkCity: true,
    icon: '🚂',
    title: 'Stop the train at a station',
    reward: 20,
    progress: (s) => [s.stats.trainStops, 1],
  },
  { id: 'fix', icon: '🔧', title: 'Crash your car and fix it', reward: 5, progress: (s) => [s.stats.repairs, 1] },
  {
    id: 'pins',
    onlyInHonkCity: true,
    icon: '🎳',
    title: 'Knock over 10 giant bowling pins',
    reward: 15,
    progress: (s) => [s.stats.pins, 10],
  },
  { id: 'splash', icon: '🏊', title: 'Take the car for a swim', reward: 5, progress: (s) => [s.stats.splashes, 1] },
  {
    id: 'sixth',
    icon: '🕹️',
    title: 'Change gears yourself, up to 6th',
    reward: 40,
    progress: (s) => [s.stats.sixth, 1],
  },
  {
    id: 'eggs',
    onlyInHonkCity: true,
    icon: '🥚',
    title: 'Deliver 6 boxes of eggs without a crack',
    reward: 40,
    progress: (s) => [s.stats.eggs, 6],
  },
  {
    id: 'hikers',
    onlyInHonkCity: true,
    icon: '🥾',
    title: 'Fetch 4 lost hikers',
    reward: 40,
    progress: (s) => [s.stats.hikers, 4],
  },
  {
    id: 'summit',
    onlyInHonkCity: true,
    icon: '🏔️',
    title: 'Drive up to Muffin Top',
    reward: 40,
    progress: (s) => [s.found.includes('summit') ? 1 : 0, 1],
  },
  {
    id: 'place7',
    onlyInHonkCity: true,
    icon: '🧭',
    title: 'Find 7 places on the island',
    reward: 40,
    progress: (s) => [s.found.length, 7],
  },
  { id: 'car', icon: '🚗', title: 'Buy a new car', reward: 25, progress: (s) => [s.cars.length - 1, 1] },
  { id: 'cars4', icon: '🔑', title: 'Own 4 cars', reward: 40, progress: (s) => [s.cars.length, 4] },
  {
    id: 'drift',
    icon: '💨',
    title: 'Drift for 20 seconds in all',
    reward: 25,
    progress: (s) => [Math.floor(s.stats.drift), 20],
  },
  {
    id: 'perfect',
    icon: '😇',
    title: 'Deliver 5 pizzas without a bump',
    reward: 30,
    progress: (s) => [s.stats.perfectPizzas, 5],
  },
  { id: 'taxi10', icon: '😎', title: 'Give 10 people a taxi ride', reward: 50, progress: (s) => [s.stats.taxi, 10] },
  {
    id: 'strike',
    onlyInHonkCity: true,
    icon: '🎳',
    title: 'Bowl a strike: all 10 pins at once',
    reward: 40,
    progress: (s) => [s.stats.strikes, 1],
  },
  { id: 'fires10', icon: '🧯', title: 'Put out 12 fires', reward: 50, progress: (s) => [s.stats.fires, 12] },
  {
    id: 'medal',
    onlyInHonkCity: true,
    icon: '🥇',
    title: 'Win a gold medal',
    reward: 40,
    progress: (s) => [gold(s) > 0 ? 1 : 0, 1],
  },
  {
    id: 'escape5',
    icon: '🕶️',
    title: 'Police chase: shake them off 5 times',
    reward: 50,
    progress: (s) => [s.stats.escapes, 5],
  },
  {
    id: 'hunt1',
    icon: '🚔',
    title: 'Win a police chase from the menu',
    reward: 30,
    progress: (s) => [s.stats.hunts, 1],
  },
  { id: 'thief5', icon: '🧦', title: 'Catch 5 thieves', reward: 60, progress: (s) => [s.stats.thieves, 5] },
  { id: 'knock', icon: '💥', title: 'Knock over 100 things', reward: 30, progress: (s) => [s.stats.knocked, 100] },
  {
    id: 'star12',
    onlyInHonkCity: true,
    icon: '🌟',
    title: 'Find 12 stars',
    reward: 50,
    progress: (s) => [s.stars.length, 12],
  },
  {
    id: 'speed',
    icon: '🚀',
    title: 'Drive 150 km/h',
    reward: 40,
    progress: (s) => [Math.floor(s.stats.topSpeed), 150],
  },
  {
    id: 'jump40',
    icon: '🦅',
    title: 'Jump 40 metres',
    reward: 60,
    progress: (s) => [Math.floor(s.stats.bestJump), 40],
  },
  {
    id: 'skyRound',
    onlyInHonkCity: true,
    icon: '💫',
    title: 'Fly through all rings in the sky',
    reward: 60,
    progress: (s) => [s.stats.skyRounds, 1],
  },
  {
    id: 'loads12',
    onlyInHonkCity: true,
    icon: '📦',
    title: 'Bring 12 loads to the right station by train',
    reward: 80,
    progress: (s) => [s.stats.loads, 12],
  },
  {
    id: 'trainRound',
    onlyInHonkCity: true,
    icon: '🛤️',
    title: 'Stop at every station in one round by train',
    reward: 60,
    progress: (s) => [s.stats.trainRounds, 1],
  },
  {
    id: 'golds',
    onlyInHonkCity: true,
    icon: '🏅',
    title: 'Win 3 gold medals',
    reward: 100,
    progress: (s) => [gold(s), 3],
  },
  {
    id: 'hunt5',
    icon: '⏱️',
    title: 'Win a police chase of 5 minutes',
    reward: 60,
    progress: (s) => [s.stats.longestHunt, 5],
  },
  { id: 'pizza25', icon: '👑', title: 'Deliver 25 pizzas', reward: 80, progress: (s) => [s.stats.pizzas, 25] },
  { id: 'cars10', icon: '🚘', title: 'Own 10 cars', reward: 100, progress: (s) => [s.cars.length, 10] },
  {
    id: 'star20',
    onlyInHonkCity: true,
    icon: '🏆',
    title: 'Find 20 stars',
    reward: 150,
    progress: (s) => [s.stars.length, 20],
  },
  {
    id: 'places',
    onlyInHonkCity: true,
    icon: '🗺️',
    title: `Find all ${IN_HONK_CITY.places} places on the island`,
    reward: 100,
    progress: (s) => [s.found.length, IN_HONK_CITY.places],
  },
  {
    id: 'miss1',
    icon: '😮',
    title: 'Have a near miss with another car',
    reward: 15,
    progress: (s) => [s.stats.nearMisses, 1],
  },
  {
    id: 'missRow5',
    icon: '🔥',
    title: '5 near misses in a row',
    reward: 80,
    progress: (s) => [s.stats.missRow, 5],
  },
  {
    id: 'drift1000',
    icon: '🌀',
    title: 'Get 1000 points for one chain of drifts',
    reward: 40,
    progress: (s) => [s.stats.bestDrift, 1000],
  },
  {
    id: 'slideGold',
    onlyInHonkCity: true,
    icon: '🥇',
    title: 'Win gold on a drift course',
    reward: 60,
    progress: (s) => [Math.min(1, goldIn(s, SLIDES)), 1],
  },
  {
    id: 'speed250',
    icon: '💨',
    title: 'Drive 250 km/h',
    reward: 120,
    progress: (s) => [Math.floor(s.stats.topSpeed), 250],
  },
  {
    id: 'speed300',
    icon: '☄️',
    title: 'Drive 300 km/h',
    reward: 250,
    progress: (s) => [Math.floor(s.stats.topSpeed), 300],
  },
  {
    id: 'golds7',
    onlyInHonkCity: true,
    icon: '🏆',
    title: `Win gold in all ${IN_HONK_CITY.races} races`,
    reward: 200,
    progress: (s) => [goldIn(s, RACES), IN_HONK_CITY.races],
  },
  {
    id: 'star40',
    onlyInHonkCity: true,
    icon: '🌠',
    title: `Find all ${IN_HONK_CITY.stars} stars`,
    reward: 250,
    progress: (s) => [s.stars.length, IN_HONK_CITY.stars],
  },
  {
    id: 'level3',
    icon: '🚧',
    title: 'Police chase: 3 stars',
    reward: 40,
    progress: (s) => [s.stats.topLevel, 3],
  },
  {
    id: 'level5',
    icon: '🚁',
    title: 'Police chase: 5 stars',
    reward: 120,
    progress: (s) => [s.stats.topLevel, 5],
  },
  {
    id: 'hunt15',
    icon: '🦊',
    title: 'Win a police chase of 15 minutes',
    reward: 150,
    progress: (s) => [s.stats.longestHunt, 15],
  },
  {
    id: 'carsAll',
    icon: '🏰',
    title: 'Own every car in the garage',
    reward: 300,
    progress: (s) => [s.cars.length, CAR_COUNT],
  },
];
export const isDone = (g: Goal, s: Save) => {
  const [n, max] = g.progress(s);
  return n >= max;
};

/** Goals reached since the last look; pays the rewards. */
export function claim(s: Save): Goal[] {
  const fresh = GOALS.filter((g) => !s.goals.includes(g.id) && isDone(g, s));
  for (const g of fresh) {
    s.goals.push(g.id);
    s.money += g.reward;
  }
  return fresh;
}
/** The next thing to try: the open goal that is closest to done. Somewhere else only what can be done there. */
export function suggestion(s: Save, inHonkCity = true): Goal | undefined {
  return GOALS.filter((g) => !s.goals.includes(g.id) && (inHonkCity || !g.onlyInHonkCity))
    .slice(0, 5)
    .sort((a, b) => {
      const r = (g: Goal) => {
        const [n, m] = g.progress(s);
        return n / m;
      };
      return r(b) - r(a);
    })[0];
}
