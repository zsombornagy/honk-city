import type { GameContext } from './context';

const STRIKE_REWARD = 20;
/** Seconds that pins may take to fall. */
const ROLL_SECONDS = 3.2;

/** Counts the giant pins that fall together. */
export class Bowling {
  private pins = 0;
  private time = 0;
  constructor(private readonly game: GameContext) {}

  pinFell() {
    if (this.pins++ === 0) this.time = ROLL_SECONDS;
  }

  update(dt: number) {
    if (!this.pins) return;
    this.time -= dt;
    if (this.time > 0) return;
    const { save, sound, hud } = this.game,
      n = this.pins;
    this.pins = 0;
    if (n >= 10) {
      save.stats.strikes++;
      save.money += STRIKE_REWARD;
      sound.fanfare();
      sound.cheer();
      hud.toast('🎳 STRIKE! All ten!', `+${STRIKE_REWARD} coins`, true, 4);
    } else hud.toast(`🎳 ${n} ${n === 1 ? 'pin' : 'pins'}!`, 'They stand up again when you drive away.');
    this.game.store();
  }
}
