import type { EngineVoice } from '../../audio/engineModel';
import type { Batch } from '../../graphics/batch';
import type { BodyShape, CabinShape } from '../loft';
import type { Style } from '../looks';
import type { Tune } from '../tuning';

export type CarId =
  | 'bean'
  | 'wagon'
  | 'taxi'
  | 'pickup'
  | 'goat'
  | 'icecream'
  | 'camper'
  | 'hotdog'
  | 'bus'
  | 'rocket'
  | 'muscle'
  | 'fireengine'
  | 'monster'
  | 'hotrod'
  | 'limo'
  | 'duck'
  | 'comet'
  | 'estate'
  | 'boxy'
  | 'baron'
  | 'coupe'
  | 'wedge'
  | 'streak'
  | 'booster'
  | 'needle';

/** How a car drives and behaves in the game: plain numbers, no geometry. */
export interface CarSpec {
  id: CarId;
  name: string;
  blurb: string;
  price: number;
  /** Top speed of each gear in m/s. */
  gears: number[];
  reverse: number;
  /** Strongest acceleration in first gear, m/s². */
  power: number;
  grip: number;
  /** How much the air holds it back: 1 is like any car, half of it is a shape that slips through. Only matters when it is really fast. */
  air?: number;
  length: number;
  width: number;
  wheelRadius: number;
  /** Heavier cars push traffic further. */
  mass: number;
  /** What the parts of the tuning shop change. A car as it comes has none. */
  tune?: Tune;
  /** So many metres of the length were put in between, for a limousine. */
  stretch?: number;
  /** Which spoiler, and how much higher the springs hold the body, in metres. */
  wing?: string;
  lift?: number;
  /** Parts that one can see: which engine, which tyres, and what the body is made of. */
  shows?: { engine?: string; tyres?: string; body?: string };
  /** What only looks good. */
  style?: Style;
  /** Grass and sand do not slow it down. */
  offroad: boolean;
  engine: EngineVoice;
  /** Where the water of the fire hose comes out, in metres above the road. */
  hoseHeight: number;
  /** Where a damaged engine smokes. */
  smokeHeight: number;
  /** Height of the dents, and how much of the car breaks for each m/s of a crash. */
  crash: { height: number; damage: number };
  /** Camera on the bonnet: above the road and in front of the middle of the car. */
  bonnetView: { height: number; forward: number };
  /** The camera behind the car stands this much further away than usual. */
  chaseDistance: number;
  defaultPaint: number;
}

/** Where the driver sits and what is around: used for the view from inside. */
export interface Seat {
  eye: [number, number, number];
  /** Where the windscreen meets the bonnet: how far in front, and how high the dashboard is there. */
  cowl: number;
  cowlY: number;
  /** Half of the width inside. */
  half: number;
  roof: number;
  /** Where the windscreen meets the roof. */
  header: number;
  /** Lower edge of the windows. */
  belt: number;
}

export interface WheelStyle {
  width: number;
  /** Size of the rim as a part of the wheel. */
  rim: number;
  spokes: number;
  spokeWidth: number;
  spokeColor: number;
  /** How far the middle of the wheel is inside the widest point of the car. */
  inset: number;
  /** Big blocks of rubber. */
  tread?: boolean;
}

/** What a car draws its details with. All parts of one batch share a material and are drawn in one go. */
export interface DetailKit {
  plain: Batch;
  metal: Batch;
  /** In the colour the player chose. */
  painted: Batch;
  lamps: Batch;
  brakes: Batch;
  /** Panes that would block the view from inside, where they are hidden. */
  windows: Batch;
  /** Ends of the body along z. */
  front: number;
  back: number;
  noseHeight: number;
  sill: number;
  /** Where the axles are along z. */
  axles: number[];
  /** Top of the body at a point along the car. */
  heightAt(z: number): number;
  widthAt(z: number): number;
  /** Rounding of the shoulder. */
  radius: number;
  /** Height of the paint at a point on the top, and how far out it is at a height on the side. */
  onTop(x: number, z: number): number;
  onSide(y: number, z: number): number;
  /** Calls `draw` with 1 for the left side and -1 for the right side. */
  bothSides(draw: (side: 1 | -1) => void): void;
  numberPlate(y: number, z: number, turn: number): void;
}

/** The pieces that come loose in a crash: from and to along the car. */
export interface Panels {
  door: [number, number];
  bonnet: [number, number];
  /** What the back has: a hatch that opens upwards, a tailgate that falls down, or a wing on the body. */
  boot: 'hatch' | 'tailgate' | 'wing';
}

/** Everything about one car. A new car is one file like this and one line in the catalog. */
export interface CarDefinition {
  spec: CarSpec;
  /** The wheels are filled in from the numbers above. */
  body: Omit<BodyShape, 'wheels' | 'wheelY' | 'arch'>;
  cabin?: Omit<CabinShape, 'low'> & { low: { back: number; front: number; w: number } };
  panels: Panels;
  /** Air between the tyre and the body. */
  archGap: number;
  /** Eyes of the driver, from the bottom (0) to the top (1) of the windows. */
  eyeLevel: number;
  /** `at` is the height and the place along the car. Only for a car without a cabin of its own. */
  mirrors: { height: number; painted: boolean; at?: [y: number, z: number] };
  /** `y` is their height, if they are not just below the edge of the body. */
  doorHandles: { count: number; color: number; y?: number };
  wheels: WheelStyle;
  /** Only for a car without a cabin of its own; otherwise it is worked out from the cabin. */
  seat?: Seat;
  /** What the driver wears. */
  shirt: number;
  /** Foot of a springy antenna. */
  antenna?: [number, number, number];
  addDetails(kit: DetailKit): void;
}
