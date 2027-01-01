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
  /** Only for a pilot: the nose up (1) or down (-1). Without it gas is up and brake is down. */
  lift?: number;
  /** Only for a pilot: more (1) or less (-1) power than the lever says, for as long as it is held. */
  boost?: number;
  /** The button of the horn is held. In a plane that is paint. */
  fire?: boolean;
}
