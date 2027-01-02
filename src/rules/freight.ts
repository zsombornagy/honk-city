import { clamp, damp } from '../core/math';

/** What is special about some goods. */
export type Care = 'fragile' | 'melts' | 'heavy';
export interface Goods {
  icon: string;
  name: string;
  care?: Care;
}
/**
 * One for each station, in the order of the line. All of them go three stations further: so the three places on the waggon are always enough, and at every
 * station there is something to unload and something to load.
 */
export const GOODS: readonly Goods[] = [
  { icon: '🥚', name: 'giant eggs', care: 'fragile' },
  { icon: '🛟', name: 'rubber rings' },
  { icon: '🪨', name: 'castle stones', care: 'heavy' },
  { icon: '🌵', name: 'cactuses' },
  { icon: '🧊', name: 'lake ice', care: 'melts' },
  { icon: '🥬', name: 'cabbages' },
];
export const FURTHER = 3;
/** The place on the waggon: 0 is in front. */
export const placeOf = (goods: number) => goods % FURTHER;
export const goalOf = (goods: number) => (goods + FURTHER) % GOODS.length;
/** The goods that somebody waits for at this station. */
export const wantedAt = (station: number) => (station - FURTHER + GOODS.length) % GOODS.length;

/** Coins for a load that arrives as it should, and the part of them that even broken eggs bring. */
export const FREIGHT_COINS = 15;
const LEAST = 0.3;
/** Whoever brakes harder than this, in m/s², breaks eggs: so many of them for each m/s² and second. The brake of the train can do 4.2. */
const SOFT = 2.9,
  BREAKS = 1.1;
export const EGGS = 12;
/** Seconds of braking that the straw evens out. */
const STRAW = 0.6;
/** Seconds after which the ice would be a puddle. */
const MELTS = 420;
/** The engine has so much less strength with stones on the waggon. */
const HEAVY = 0.68;

interface Load {
  /** From 0, as new, to 1, when nothing is left. */
  harm: number;
}
export interface Delivery {
  goods: Goods;
  coins: number;
  /** What the person at the crane says about it. */
  word: string;
}

/** What lies on the goods waggon, and how it is doing. Goods are counted from 0, like the stations where they come from. */
export class Freight {
  private readonly loads = new Map<number, Load>();
  /** How hard the train has braked in the last moment, in m/s². */
  private felt = 0;

  has(goods: number) {
    return this.loads.has(goods);
  }
  get aboard(): number[] {
    return [...this.loads.keys()].sort((a, b) => a - b);
  }
  /** As one number, for the others in a room: each kind of goods is worth twice the one before. */
  get code() {
    return this.aboard.reduce((sum, goods) => sum + 2 ** goods, 0);
  }
  set code(code: number) {
    GOODS.forEach((_, goods) => {
      const on = Math.floor(code / 2 ** goods) % 2 === 1;
      if (on === this.has(goods)) return;
      if (on) this.loads.set(goods, { harm: 0 });
      else this.loads.delete(goods);
    });
  }
  /** The part of its strength that the engine has left. */
  get strength() {
    return this.aboard.some((goods) => GOODS[goods].care === 'heavy') ? HEAVY : 1;
  }

  clear() {
    this.felt = 0;
    this.loads.clear();
  }
  load(station: number): Goods {
    this.loads.set(station, { harm: 0 });
    return GOODS[station];
  }
  /** What is wanted here comes off, if it is there. */
  unload(station: number): Delivery | undefined {
    const number = wantedAt(station),
      load = this.loads.get(number);
    if (!load) return undefined;
    this.loads.delete(number);
    const goods = GOODS[number];
    return { goods, coins: Math.round(FREIGHT_COINS * Math.max(LEAST, 1 - load.harm)), word: wordFor(goods, load) };
  }

  /** `braking` is how fast the train gets slower, in m/s². */
  ride(dt: number, braking: number) {
    // Eggs in straw do not mind a short push. So the number of frames makes no difference, and a brake that is only on or off can be tapped.
    this.felt = damp(this.felt, braking, 1 / STRAW, dt);
    for (const [number, load] of this.loads) {
      const { care } = GOODS[number];
      if (care === 'fragile') load.harm = clamp(load.harm + (Math.max(0, this.felt - SOFT) * BREAKS * dt) / EGGS, 0, 1);
      if (care === 'melts') load.harm = clamp(load.harm + dt / MELTS, 0, 1);
    }
  }
  /** In a few signs, for the line at the top: 🥚 10/12 */
  get text(): string {
    return this.aboard
      .map((number) => {
        const { icon, care } = GOODS[number],
          { harm } = this.loads.get(number)!;
        return care === 'fragile'
          ? `${icon} ${whole(harm)}/${EGGS}`
          : care === 'melts'
            ? `${icon} ${percent(harm)} %`
            : icon;
      })
      .join(' · ');
  }
}
const whole = (harm: number) => EGGS - Math.floor(harm * EGGS + 1e-6),
  percent = (harm: number) => Math.round((1 - harm) * 100);
function wordFor({ care, name }: Goods, { harm }: Load) {
  if (care === 'fragile')
    return whole(harm) === EGGS ? 'Not one egg is broken!' : `${whole(harm)} of ${EGGS} eggs are whole.`;
  if (care === 'melts') return `${percent(harm)} % of the ice is left.`;
  return `The ${name} have arrived.`;
}
