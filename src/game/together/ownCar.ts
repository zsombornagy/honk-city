import { type CarState, short, shortDamage } from '../../link/messages';
import { packSetup } from '../../vehicles/tuning';
import type { GameContext } from '../context';
import type { PlayerCar } from '../playerCar';

/** What others get to know about the car of this player. */
export class OwnCar {
  /** They count up, because a message that says "now" could get lost. */
  honks = 0;
  swims = 0;

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
  ) {}

  /** `resting`: a menu is open, and the car stands still wherever it is. */
  state(
    now: number,
    { resting, braking }: { resting: boolean; braking: boolean },
    train: number[],
    progress: Pick<CarState, 'gates' | 'ahead' | 'points' | 'stopped' | 'grabbed' | 'hits' | 'washes'>,
  ): CarState {
    const { player, honks, swims } = this,
      { save } = this.game,
      { physics: c, ride } = player,
      moving = resting ? 0 : 1,
      inTrain = ride?.name === 'train';
    return {
      kind: 'car',
      t: now,
      x: short(c.x, 3),
      y: short(c.y, 3),
      z: short(c.z, 3),
      vx: short(c.vx * moving),
      vy: short(c.airborne || ride?.axes ? c.vy * moving : 0),
      vz: short(c.vz * moving),
      yaw: short(c.yaw, 4),
      pitch: short(c.pitch, 3),
      roll: short(c.roll, 3),
      turn: short(ride ? 0 : c.yawRate * moving, 3),
      steer: short(c.steer),
      braking,
      car: save.car,
      paint: player.paint,
      parts: packSetup(player.setup),
      damage: shortDamage(player.damage),
      ride: inTrain ? 'train' : ride ? 'plane' : '',
      plane: ride?.axes ? save.plane : '',
      axes: ride?.axes
        ? [ride.axes.ahead, ride.axes.top].flatMap(({ x, y, z }) => [x, y, z].map((v) => short(v, 3)))
        : [],
      train: !inTrain ? [] : resting ? [train[0], 0, 0, train[3]] : train,
      paused: resting,
      honks,
      horn: save.horn,
      swims,
      ...progress,
    };
  }
}
