import type { Together } from '../game/together/together';
import type { CarState, GameMessage } from '../link/messages';
import { GuestRoom, type Wire } from '../link/room';
import { VERSION } from '../rules/releases';

/** Two ends of a wire that never leaves this computer. */
function wire(): [Wire, Wire] {
  const end = (): Wire => ({ send() {}, close() {}, onData() {}, onClose() {} }),
    [a, b] = [end(), end()];
  a.send = (data) => b.onData(data);
  b.send = (data) => a.onData(data);
  return [a, b];
}

const now = () => performance.now() / 1000;
const STANDING: CarState = {
  kind: 'car',
  t: 0,
  x: 0,
  y: 0,
  z: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  yaw: 0,
  pitch: 0,
  roll: 0,
  turn: 0,
  steer: 0,
  braking: false,
  car: 'bean',
  paint: 0xffc93c,
  parts: '',
  damage: 0,
  ride: '',
  plane: '',
  axes: [],
  hits: 0,
  washes: 0,
  train: [],
  paused: false,
  honks: 0,
  horn: 'beep',
  swims: 0,
  gates: 0,
  ahead: 0,
  points: 0,
  grabbed: 0,
  stopped: false,
};

/** Somebody who only pretends to sit at another computer: for photos, and to measure how much work the others are. */
export class Friend {
  private readonly room: GuestRoom;

  constructor(together: Together) {
    const [there, here] = wire();
    together.host()(there);
    this.room = new GuestRoom(VERSION, now, here);
    this.room.knock();
  }
  /** Anything that a computer could say, also at a moment when a real one hardly would. */
  say(message: GameMessage) {
    this.room.send(message);
  }
  leave() {
    this.room.leave();
  }
  /** Where it is, and everything else about it. */
  show(state: Partial<CarState>) {
    this.room.send({ ...STANDING, ...state, t: now() });
  }
}
