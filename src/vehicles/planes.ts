import type { EngineVoice } from '../audio/engineModel';

export type PlaneId = 'stunt' | 'jet' | 'sea';
/** One kind of plane: how it flies. Speeds are in m/s, turns in radians a second. */
export interface PlaneSpec {
  id: PlaneId;
  name: string;
  /** For the one who chooses. */
  about: string;
  icon: string;
  /** Level, with the lever all the way back and all the way forward, and the fastest in a dive. */
  slow: number;
  fast: number;
  dive: number;
  /** It leaves the ground from here on. */
  takeOff: number;
  /** m/s² on the runway and in the air. */
  push: number;
  /** How quickly the nose comes up, how quickly it leans, and how quickly it goes around when it leans. */
  pitch: number;
  roll: number;
  turn: number;
  /** It has floats, and water is a runway. */
  floats: boolean;
  voice: EngineVoice;
}

const ROUND_ENGINE: EngineVoice = {
  cylinders: 9,
  idle: 700,
  redline: 2600,
  burble: 0.35,
  pipe: 0.8,
  open: 0.8,
  clatter: 0.15,
  pops: 0.2,
  volume: 0.8,
};

export const PLANES: readonly PlaneSpec[] = [
  {
    id: 'stunt',
    name: 'The Loopy Ladybird',
    about: 'Turns on a coin. Loops, rolls and silly ideas.',
    icon: '🛩️',
    slow: 30,
    fast: 78,
    dive: 105,
    takeOff: 26,
    push: 8,
    pitch: 1.35,
    roll: 3.8,
    turn: 0.85,
    floats: false,
    voice: ROUND_ENGINE,
  },
  {
    id: 'jet',
    name: 'The Screaming Kettle',
    about: 'Faster than everything else here. Needs a lot of sky to turn.',
    icon: '🚀',
    slow: 55,
    fast: 145,
    dive: 175,
    takeOff: 42,
    push: 16,
    pitch: 1,
    roll: 3.2,
    turn: 0.62,
    floats: false,
    // So many small bangs so quickly that they are one howl
    voice: {
      cylinders: 12,
      idle: 3200,
      redline: 9800,
      burble: 0.05,
      pipe: 0.5,
      open: 1,
      clatter: 0,
      pops: 0,
      volume: 0.75,
    },
  },
  {
    id: 'sea',
    name: 'The Puddle Hopper',
    about: 'Lands on water, on grass and on the runway. In no hurry at all.',
    icon: '🦆',
    slow: 24,
    fast: 58,
    dive: 80,
    takeOff: 20,
    push: 6.5,
    pitch: 1,
    roll: 2.2,
    turn: 0.8,
    floats: true,
    voice: { ...ROUND_ENGINE, cylinders: 7, idle: 560, redline: 2200, clatter: 0.3, pipe: 1.1 },
  },
];
/** The plane with this name, or the first one: another computer may know planes that this one does not. */
export const planeSpec = (id: string): PlaneSpec => PLANES.find((p) => p.id === id) ?? PLANES[0];
