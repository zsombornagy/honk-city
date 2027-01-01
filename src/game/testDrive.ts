import type { Setup } from '../vehicles/tuning';
import { trialText } from '../vehicles/tuningShop';
import type { GameContext } from './context';
import type { PlayerCar } from './playerCar';

/** Seconds for a test drive with parts that are not paid. */
const TEST_DRIVE = 45;

/** A drive with parts that are not paid. Nothing of it is saved, and a part on trial goes into no race, no plane and no chase. */
export class TestDrive {
  /** Seconds that are left. */
  private left = 0;
  /** The time is up. */
  onEnd: () => void = () => {};

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
  ) {}
  start(setup: Setup) {
    this.player.trial = setup;
    this.player.change();
    this.left = TEST_DRIVE;
    const { title, text } = trialText(this.game.save, setup);
    this.game.hud.toast(`🏁 Test drive: ${title}`, text, true, 5);
  }
  /** Back to the parts that are paid. Also when the player does something else. */
  stop() {
    if (!this.player.trial) return;
    this.left = 0;
    this.player.trial = undefined;
    this.player.change();
  }
  /** Only while somebody drives: behind a menu it waits, also when the world goes on for friends. */
  update(dt: number) {
    if (!this.player.trial) return;
    const before = Math.ceil(this.left);
    this.left = Math.max(0, this.left - dt);
    const now = Math.ceil(this.left);
    if (now !== before && now > 0 && now <= 5) this.game.sound.tick();
    if (this.left) {
      const { title, text } = trialText(this.game.save, this.player.trial);
      this.game.hud.showJob(`${title} · ${now}`, text, { time: this.left / TEST_DRIVE });
      return;
    }
    this.stop();
    this.onEnd();
  }
}
