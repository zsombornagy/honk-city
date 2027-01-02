import { SUNSET } from './clock';
import { clamp, lerp, makeRng } from './math';

/** What the sky does at one moment. Every number goes from 0 to 1. */
export interface Weather {
  /** How much of the sky is covered, and how hard it rains. */
  readonly clouds: number;
  readonly rain: number;
  /** Water on the roads: it comes with the rain and stays for a while. */
  readonly wet: number;
  /** In the valleys and by the sea. Up in the mountains one stands above it. */
  readonly fog: number;
  /** Ice on the roads, down in the valleys and up in the mountains. */
  readonly ice: number;
  readonly iceUp: number;
  /** A rainbow. */
  readonly bow: number;
}
export const FINE: Weather = { clouds: 0, rain: 0, wet: 0, fog: 0, ice: 0, iceUp: 0, bow: 0 };

/** Hours of one day at which something happens. Nothing of it goes on past midnight, so each day can be worked out alone. */
interface Plan {
  rain?: { from: number; to: number; bow: boolean };
  fog: number;
  ice: number;
  iceUp: number;
}
/** How often it is like that, as parts of all days. The sun is what most people want to see. */
const OFTEN = { rain: 0.45, bow: 0.7, fog: 0.35, ice: 0.25, iceUp: 0.6 };
/** When rain may begin, and for how long it lasts, in hours. An hour of the day is about 50 seconds. */
const BEGINS = [9, 16],
  LASTS = [2.5, 4.5];

function planOf(day: number): Plan {
  // The first day is for learning how to drive.
  if (day < 1) return { fog: 0, ice: 0, iceUp: 0 };
  // Neighbours as seeds give nearly the same first number, so they are thrown far apart.
  const rng = makeRng((Math.imul(day, 2654435761) >>> 0) % 2147483647 || 1);
  rng();
  const luck = Array.from({ length: 8 }, rng),
    // On the second day everybody gets to see it.
    rains = day === 1 || luck[0] < OFTEN.rain,
    from = lerp(BEGINS[0], BEGINS[1], luck[1]),
    ice = luck[4] < OFTEN.ice;
  return {
    rain: rains ? { from, to: from + lerp(LASTS[0], LASTS[1], luck[2]), bow: luck[3] < OFTEN.bow } : undefined,
    // Nobody needs both on the same morning.
    fog: !ice && luck[5] < OFTEN.fog ? lerp(0.75, 1, luck[6]) : 0,
    ice: ice ? 1 : 0,
    iceUp: ice || luck[7] < OFTEN.iceUp ? 1 : 0,
  };
}
let known: { day: number; plan: Plan } | undefined;

/** From 0 to 1 between two hours, and from 1 to 0 between two later ones. Softly, so that one sees it coming. */
function swell(hour: number, comes: number, there: number, goes: number, gone: number): number {
  const t = hour < there ? clamp((hour - comes) / (there - comes), 0, 1) : clamp((gone - hour) / (gone - goes), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * The weather at an hour of a day. Nobody chooses it and nobody has to send it: whoever knows which day it is can work it out, and all who play together see the same.
 * It has a pattern that one can learn: clouds come before the rain, the road dries slowly after it, fog lies in the valleys in the morning until the sun is higher, and ice
 * is there in cold nights, more often in the mountains, until the sun has melted it.
 */
export function weatherAt(day: number, hour: number): Weather {
  if (known?.day !== day) known = { day, plan: planOf(day) };
  const { rain, fog, ice, iceUp } = known.plan,
    cold = swell(hour, 0.4, 1.6, 6.6, 8.3);
  if (!rain && !fog && !iceUp) return FINE;
  const { from, to } = rain ?? { from: 99, to: 99 };
  return {
    clouds: rain ? swell(hour, from - 1.3, from - 0.1, to - 0.4, to + 0.9) : 0,
    rain: rain ? swell(hour, from, from + 0.7, to - 0.8, to) : 0,
    wet: rain ? swell(hour, from + 0.05, from + 1, to - 0.1, to + 1.9) : 0,
    fog: fog * swell(hour, 4, 5.6, 7.4, 9),
    ice: ice * cold,
    iceUp: iceUp * cold,
    // Without the sun there is none.
    bow: rain?.bow ? swell(hour, to - 0.5, to, to + 0.5, to + 1.5) * clamp(SUNSET - 0.4 - hour, 0, 1) : 0,
  };
}

/** From here to there, in metres over the sea, the valley ends and the mountains begin. */
export const MOUNTAINS = [55, 80] as const;
/** What lies on a road at this height. */
export const iceAt = ({ ice, iceUp }: Weather, y: number): number =>
  lerp(ice, Math.max(ice, iceUp), clamp((y - MOUNTAINS[0]) / (MOUNTAINS[1] - MOUNTAINS[0]), 0, 1));

/** Fog lies in the valleys: so thick it is at this height, and from a mountain or a plane one looks down on it. */
export const fogAt = ({ fog }: Weather, y: number): number => fog * (1 - clamp((y - 45) / 60, 0, 1));

const WET_COSTS = 0.18,
  ICE_COSTS = 0.95;
/**
 * So much longer a careful driver needs on such a road, as a factor from 1 on. Nobody should lose a medal to the rain, so the clock of a job gives that time back.
 * Not guessed: in `tests/weather.test.ts` a robot drives the same bends on dry, wet and frozen roads.
 */
export const slowerBy = (wet: number, ice: number) => 1 + Math.max(wet * WET_COSTS, ice * ICE_COSTS);

/** For the display. Nothing when the sky looks as it does at this hour anyway. */
export function weatherIcon({ rain, fog, clouds, bow, iceUp, ice }: Weather): string | undefined {
  if (rain > 0.1) return '🌧️';
  if (bow > 0.3) return '🌈';
  if (fog > 0.3) return '🌫️';
  if (clouds > 0.4) return '☁️';
  return Math.max(ice, iceUp) > 0.5 ? '❄️' : undefined;
}
