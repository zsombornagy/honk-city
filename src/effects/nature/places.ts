/** The player, as far as animals care. */
export interface Mover {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
}
/** What animals know about the land. */
export interface Meadows {
  /** Height of the ground where grass grows and nothing stands, or undefined. */
  grass(x: number, z: number): number | undefined;
  /** The same for every dry place where a bird can sit, also on a road. */
  dry(x: number, z: number): number | undefined;
  /** Height of whatever is below. */
  height(x: number, z: number): number;
}
