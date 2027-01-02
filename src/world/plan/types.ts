import type { Facing, Point, Spot } from './grid';

export type BlockKind =
  | 'houses'
  | 'shops'
  | 'towers'
  | 'park'
  | 'lake'
  | 'stuntYard'
  | 'fountainSquare'
  | 'pizzeria'
  | 'garage'
  | 'hospital'
  | 'school'
  | 'fireStation'
  | 'policeStation';
export type BuildingKind =
  | 'house'
  | 'shop'
  | 'tower'
  | 'pizzeria'
  | 'garage'
  | 'hospital'
  | 'school'
  | 'fireStation'
  | 'policeStation'
  // Only on the big island
  | 'station'
  | 'bar'
  | 'timber'
  | 'church'
  | 'townHall'
  | 'barn'
  | 'windmill'
  | 'chalet'
  | 'diner'
  | 'fuel'
  | 'skyscraper'
  | 'statue'
  // Only on maps of real places
  | 'shed';
export type PropKind =
  | 'cone'
  | 'bin'
  | 'hydrant'
  | 'lamp'
  | 'mailbox'
  | 'bench'
  // Where the bus stops
  | 'shelter'
  | 'crate'
  | 'duck'
  | 'pin'
  // At the water
  | 'parasol'
  | 'chair'
  | 'table'
  | 'bucket'
  | 'angler';

/** x and z are the middle; column and row count blocks from the north-west corner. */
export interface Block {
  kind: BlockKind;
  x: number;
  z: number;
  column: number;
  row: number;
}
export interface Building {
  kind: BuildingKind;
  x: number;
  z: number;
  /** Width along the street and depth away from it. */
  w: number;
  d: number;
  h: number;
  facing: Facing;
  /** Outside of Honk City houses stand at any angle and height. `yaw` is added to `facing`. */
  yaw?: number;
  y?: number;
  /** On a slope: so many metres of wall are under the house. */
  foot?: number;
  color: number;
  accent: number;
  sign?: string;
  /** Stands at a corner: this side looks at a street as well, counted like the sides of `Architect.side`. */
  corner?: 1 | 3;
  /** Where a car stops for this building. */
  stop: Spot;
}
export interface Ramp {
  x: number;
  z: number;
  facing: Facing;
  w: number;
  l: number;
  h: number;
}
export interface Prop {
  kind: PropKind;
  x: number;
  z: number;
  yaw: number;
  /** Height of the ground, where it is not that of the city. */
  y?: number;
}
export interface Tree {
  x: number;
  z: number;
  size: number;
  pine: boolean;
}
export interface Star {
  x: number;
  y: number;
  z: number;
  /** How the save calls it. Without one it is the number in the list, as in Honk City. */
  id?: number;
}

/** Places that jobs need. Every one of them belongs to a block in the map. */
export interface Landmarks {
  pizzeria: Building;
  garage: Building;
  hospital: Building;
  school: Building;
  fireStation: Building;
  policeStation: Building;
  taxiStand: Spot;
  duckPark: Spot;
}
/** The whole city as plain data. */
export interface Layout extends Landmarks {
  blocks: Block[];
  buildings: Building[];
  ramps: Ramp[];
  props: Prop[];
  trees: Tree[];
  stars: Star[];
  /** The middle of each set of ten pins. */
  bowlingAlleys: Point[];
  /** Where people live and work: pizza, passengers and fires are there. */
  homes: Building[];
  /** Where the first drive begins. */
  start: { x: number; y: number; z: number; yaw: number };
}
