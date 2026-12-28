/** What a driver does, no matter with which device. Read by the input, used by the cars. */
export interface DriveInput {
  gas: number;
  brake: number;
  clutch: number;
  /** Position of an H-pattern stick: -1 reverse, 0 neutral; undefined without one. */
  stick?: number;
  shiftUp: boolean;
  shiftDown: boolean;
}

export interface CarInput extends DriveInput {
  /** -1 left .. 1 right */
  steer: number;
  handbrake: boolean;
}
