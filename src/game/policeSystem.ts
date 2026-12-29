import { clamp } from '../core/math';
import type { JobDefinition } from '../rules/jobs';
import { inTownTraffic } from '../world/plan';
import type { GameContext } from './context';
import type { PlayerCar } from './playerCar';
import { Police, SPEED_LIMIT } from './pursuit/police';

const FINE = 10,
  ESCAPE_REWARD = 15;

/** Brings the police into the game: signs, messages, the siren, fines and rewards. */
export class PoliceSystem {
  readonly police = new Police();
  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
  ) {
    game.stage.scene.add(this.police.group);
  }

  update(dt: number, speed: number, job?: JobDefinition) {
    const { police, player } = this,
      { hud, sound, obstacles, time } = this.game,
      body = player.chaseBody;
    // Fire engines, ambulances and police may be fast, and the roads are closed for a race.
    const limitApplies = !job?.mayDriveFast;
    if (!limitApplies && police.active) police.stop();
    switch (police.update(dt, time, body, obstacles, limitApplies)) {
      case 'start':
        hud.toast('🚨 Too fast! The police!', 'Get out of their sight, or stop and say sorry.', true, 4);
        sound.horn('beep', 0.4);
        break;
      case 'escaped':
        this.reward('They cannot see you any more.');
        break;
      case 'bored':
        this.reward('They went to buy doughnuts.');
        break;
      case 'caught':
        this.fine();
    }
    hud.showChase(police.active ? police.escaped : undefined);
    const near = limitApplies && !police.active && inTownTraffic(body.x, body.z) && speed >= SPEED_LIMIT * 0.86;
    hud.showLimit(!near ? 'off' : speed > SPEED_LIMIT ? 'over' : 'near');
    if (police.active) for (const car of police.cars) if (car.visible) player.hitChaser(car.touch(body), 0.35);
  }
  soundSiren(dt: number, job?: JobDefinition) {
    const { police } = this;
    this.game.sound.level(
      'siren',
      police.active ? 0.3 * clamp(1.15 - police.nearest / 130, 0.1, 1) : job?.siren ? 0.05 : 0,
      dt,
    );
  }
  /** Nobody finds a car in a garage. */
  hide() {
    if (!this.police.active) return;
    this.police.stop();
    this.reward('They drove past the garage.');
  }

  private reward(why: string) {
    const { save, sound, hud } = this.game;
    save.stats.escapes++;
    save.money += ESCAPE_REWARD;
    sound.fanfare();
    hud.toast(`🕶️ You got away! +${ESCAPE_REWARD} coins`, why, true, 4);
    this.game.store();
  }
  private fine() {
    const { save, sound, hud } = this.game,
      coins = Math.min(FINE, save.money);
    save.stats.caught++;
    save.money -= coins;
    this.player.stop();
    hud.toast(
      '👮 Got you!',
      coins ? `That costs ${coins} coins. Drive slower, please!` : 'No coins? Then a handshake. Drive slower, please!',
      true,
      4.5,
    );
    sound.pop();
    this.game.store();
  }
}
