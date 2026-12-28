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
  'house' | 'shop' | 'tower' | 'pizzeria' | 'garage' | 'hospital' | 'school' | 'fireStation' | 'policeStation';
export type PropKind = 'cone' | 'bin' | 'hydrant' | 'lamp' | 'mailbox' | 'bench' | 'crate' | 'duck' | 'pin';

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
  color: number;
  accent: number;
  sign?: string;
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
}
