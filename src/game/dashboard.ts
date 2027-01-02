import type { GameContext } from './context';
import type { PlayerCar } from './playerCar';
import type { StarHunt } from './starHunt';

/** Seconds until somebody who has forgotten the gear is told again. */
const REMIND = 5;

/** What the displays show of the car and of the purse. */
export class Dashboard {
  private pause = 0;

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
    private readonly stars: StarHunt,
  ) {}

  /** Also while the game waits: in the garage money is spent. */
  purse() {
    this.game.hud.purse(this.game.save.money, this.stars.found, this.stars.count);
  }
  /** Speed and gear of the car, or the power of what is driven instead. */
  draw() {
    const { ride } = this.player;
    // Straight up it is as fast as on the level: not what the shadow on the ground does.
    if (ride) this.game.hud.drawPower(Math.abs(ride.pose.speed) * 3.6, ride.power, ride.dial, ride.hurry);
    else this.gears();
  }
  gears() {
    const { wheels, gearbox } = this.player.physics,
      { gear, rev, mode } = gearbox,
      // Time for the next gear
      flash = mode !== 'auto' && gear > 0 && rev > 0.92 && Math.sin(this.game.time * 18) > 0;
    this.game.hud.drawDash(Math.abs(wheels) * 3.6, rev, gear < 0 ? 'R' : gear === 0 ? 'N' : String(gear), flash);
  }
  /** Somebody presses the gas, and nothing happens. */
  hintAtNeutral(gas: number, speed: number, dt: number) {
    const { gearbox } = this.player.physics,
      { hud, input } = this.game;
    this.pause -= dt;
    if (gearbox.mode === 'auto' || gearbox.gear !== 0 || gas <= 0.4 || speed >= 1 || this.pause >= 0) return;
    this.pause = REMIND;
    hud.toast(
      '🕹️ The car is in neutral',
      input.hasStick
        ? 'Put the stick in 1st gear.'
        : `Gear up: ${input.controllerButton('shiftUp') ?? `right paddle or the ${input.keyName('shiftUp')} key`}.`,
      false,
      3,
    );
  }
}
