import type { Save } from './save';

export interface Goal { id: string; icon: string; title: string; reward: number; progress: (s: Save) => [number, number] }

/** The things to do, from the first minute to the last star. */
export const GOALS: Goal[] = [
  { id: 'pizza1', icon: '🍕', title: 'Deliver your first pizza', reward: 10, progress: (s) => [s.stats.pizzas, 1] },
  { id: 'taxi1', icon: '🚕', title: 'Drive somebody in your taxi', reward: 10, progress: (s) => [s.stats.taxi, 1] },
  { id: 'honk', icon: '📯', title: 'Honk 50 times', reward: 10, progress: (s) => [s.stats.honks, 50] },
  { id: 'star5', icon: '⭐', title: 'Find 5 stars', reward: 25, progress: (s) => [s.stars.length, 5] },
  { id: 'hydrant', icon: '💦', title: 'Knock over 3 fire hydrants', reward: 15, progress: (s) => [s.stats.hydrants, 3] },
  { id: 'jump15', icon: '🛫', title: 'Jump 15 metres', reward: 20, progress: (s) => [Math.floor(s.stats.bestJump), 15] },
  { id: 'splash', icon: '🏊', title: 'Take the car for a swim', reward: 5, progress: (s) => [s.stats.splashes, 1] },
  { id: 'sixth', icon: '🕹️', title: 'Change gears yourself, up to 6th', reward: 40, progress: (s) => [s.stats.sixth, 1] },
  { id: 'car', icon: '🚗', title: 'Buy a new car', reward: 25, progress: (s) => [s.cars.length - 1, 1] },
  { id: 'drift', icon: '💨', title: 'Drift for 20 seconds in all', reward: 25, progress: (s) => [Math.floor(s.stats.drift), 20] },
  { id: 'perfect', icon: '😇', title: 'Deliver 5 pizzas without a bump', reward: 30, progress: (s) => [s.stats.perfectPizzas, 5] },
  { id: 'taxi10', icon: '😎', title: 'Give 10 people a taxi ride', reward: 50, progress: (s) => [s.stats.taxi, 10] },
  { id: 'knock', icon: '💥', title: 'Knock over 100 things', reward: 30, progress: (s) => [s.stats.knocked, 100] },
  { id: 'star12', icon: '🌟', title: 'Find 12 stars', reward: 50, progress: (s) => [s.stars.length, 12] },
  { id: 'speed', icon: '🚀', title: 'Drive 150 km/h', reward: 40, progress: (s) => [Math.floor(s.stats.topSpeed), 150] },
  { id: 'jump40', icon: '🦅', title: 'Jump 40 metres', reward: 60, progress: (s) => [Math.floor(s.stats.bestJump), 40] },
  { id: 'pizza25', icon: '👑', title: 'Deliver 25 pizzas', reward: 80, progress: (s) => [s.stats.pizzas, 25] },
  { id: 'star20', icon: '🏆', title: 'Find all 20 stars', reward: 150, progress: (s) => [s.stars.length, 20] },
];
export const isDone = (g: Goal, s: Save) => { const [n, max] = g.progress(s); return n >= max; };

/** Goals reached since the last look; pays the rewards. */
export function claim(s: Save): Goal[] {
  const fresh = GOALS.filter((g) => !s.goals.includes(g.id) && isDone(g, s));
  for (const g of fresh) { s.goals.push(g.id); s.money += g.reward; }
  return fresh;
}
/** The next thing to try: the open goal that is closest to done. */
export function suggestion(s: Save): Goal | undefined {
  return GOALS.filter((g) => !s.goals.includes(g.id))
    .slice(0, 5)
    .sort((a, b) => { const r = (g: Goal) => { const [n, m] = g.progress(s); return n / m; }; return r(b) - r(a); })[0];
}
