import { clamp } from '../core/math';
import { clockText } from '../core/text';
import { comfort, huntReward, winHunt } from '../rules/hunt';
import type { JobDefinition } from '../rules/jobs';
import type { MovingBody } from '../world/motion';
import { inTownTraffic } from '../world/plan';
import type { GameContext } from './context';
import type { PlayerCar } from './playerCar';
import { type Hunt, Police, SPEED_LIMIT } from './pursuit/police';

const FINE = 10,
  ESCAPE_REWARD = 15;
/** The siren next to the car. */
const SIREN = 0.13;
/** How strongly the police slow the car down, as a share of its speed in a second: at the bumper, for
 * each one more than one, and when it is caught. */
const HELD = 0.22,
  SURROUNDED = 0.5,
  STOPPED = 2.4;

/** Brings the police into the game: signs, messages, the siren, fines and rewards. */
export class PoliceSystem {
  readonly police = new Police();
  /** Seconds of siren without a break. */
  private heard = 0;
  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
  ) {
    game.stage.scene.add(this.police.group);
  }

  /** `free` is somebody whom the law of the road does not touch: a pilot. */
  update(dt: number, speed: number, job?: JobDefinition, free = false) {
    const { police, player } = this,
      { hud, sound, time } = this.game,
      body = player.chaseBody;
    // Fire engines, ambulances and police may be fast, and the roads are closed for a race.
    const limitApplies = !job?.mayDriveFast && !free;
    if (!limitApplies && police.active) police.stop();
    // It is gone when the police say how it ended.
    const { hunt } = police;
    switch (police.update(dt, time, body, this.game, limitApplies)) {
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
        if (hunt) this.lose(hunt);
        else this.fine();
        break;
      case 'found':
        this.lose(hunt!, '👮 Found you! No hiding in one place.');
        break;
      case 'lost':
        hud.toast('🕶️ They have lost you!', 'Catch your breath. They will be back.', true, 3);
        sound.coin(2);
        break;
      case 'back':
        hud.toast('🚨 Here they come!', '', true, 2);
        sound.horn('beep', 0.4);
        break;
      case 'won':
        this.win(hunt!);
    }
    if (police.hunt) this.showHunt(police.hunt);
    hud.showChase(police.active && !police.hunt && !police.arrest ? police : undefined);
    // One feels it when they have a hold of the car, and the end is no wall.
    if (police.arrest) player.holdBack(STOPPED, dt);
    else player.holdBack(HELD * police.caught + SURROUNDED * Math.max(0, police.holding - 1), dt);
    const near = limitApplies && !police.active && inTownTraffic(body.x, body.z) && speed >= SPEED_LIMIT * 0.86;
    hud.showLimit(!near ? 'off' : speed > SPEED_LIMIT ? 'over' : 'near');
    for (const car of police.cars) if (car.visible) player.hitChaser(car.touch(body), 0.35, false);
  }
  /** Those that chase this player do not drive through the others. */
  giveWay(others: readonly MovingBody[]) {
    for (const car of this.police.cars) if (car.visible) car.giveWay(others);
  }
  /** `others` is how far away the next siren is that howls for somebody else. Loud when they come. After some seconds everybody has heard it, and it goes to the back of the music. */
  soundSiren(dt: number, job?: JobDefinition, others = Infinity) {
    const { police } = this,
      howls = police.active && !police.arrest && police.nearest < 900;
    this.heard = howls ? this.heard + dt : 0;
    const near = clamp(1.05 - police.nearest / 140, 0.06, 1),
      used = 1 - 0.6 * clamp((this.heard - 3) / 5, 0, 1);
    const own = howls ? SIREN * near ** 1.5 * used : job?.siren ? 0.05 : 0,
      theirs = SIREN * 0.6 * clamp(1 - others / 140, 0, 1) ** 1.5;
    this.game.sound.level('siren', Math.max(own, theirs), dt);
  }
  /** The car is in the water. That is no way out: the police have a boat. */
  swim() {
    const { active, arrest } = this.police;
    if (!active) return;
    const hunt = this.police.fishOut();
    if (arrest) return;
    const title = '🚤 The police boat has you!';
    if (hunt) this.lose(hunt, title);
    else this.fine(title);
  }
  /** Nobody finds a car in a garage. */
  hide(where = 'They drove past the garage.') {
    const { active, arrest } = this.police;
    if (!active) return;
    this.police.stop();
    if (arrest) return;
    this.reward(where);
  }

  // ---- The chase against the clock --------------------------------------------------------------

  startHunt(minutes: number) {
    const { hud, sound } = this.game;
    // Nobody starts with a wreck.
    this.player.repairAtOnce();
    this.police.startHunt(minutes * 60);
    sound.fanfare();
    hud.toast(`🚨 Get away for ${clockText(minutes * 60)}!`, 'Go! They are on their way.', true, 4);
  }
  giveUp() {
    this.police.stop();
    this.game.hud.toast('🏳️ The chase is over', 'The police wave goodbye.');
  }
  /** In the place where a job tells how it goes: the time, and how nearly they have the player. */
  private showHunt({ left, total }: Hunt) {
    const { caught, found, nearest } = this.police;
    this.game.hud.showJob(
      `🚨 Get away! ${clockText(Math.ceil(left))}`,
      caught > 0.15
        ? 'They have you! Drive!'
        : found > 0.4
          ? 'Drive on! They know where you are.'
          : nearest > 500
            ? 'Nobody to be seen …'
            : `+${huntReward(total / 60)} coins if they do not stop you`,
      { time: left / total, care: 1 - Math.max(caught, found), icon: '👮' },
    );
  }
  private win({ total }: Hunt) {
    const { save, sound, hud } = this.game,
      coins = winHunt(save.stats, total / 60);
    save.money += coins;
    sound.fanfare();
    sound.cheer();
    hud.toast(`🏆 You won! +${coins} coins`, `${clockText(total)} and they never got you.`, true, 6);
    this.game.store();
  }
  private lose({ left, total }: Hunt, title = '👮 Got you!') {
    const { save, sound, hud } = this.game,
      coins = comfort(total - left);
    save.money += coins;
    hud.toast(
      title,
      `You kept going for ${clockText(total - left)}.${coins ? ` +${coins} coins.` : ''} Try again in the menu!`,
      true,
      6,
    );
    sound.pop();
    this.game.store();
  }

  private reward(why: string) {
    const { save, sound, hud } = this.game;
    save.stats.escapes++;
    save.money += ESCAPE_REWARD;
    sound.fanfare();
    hud.toast(`🕶️ You got away! +${ESCAPE_REWARD} coins`, why, true, 4);
    this.game.store();
  }
  private fine(title = '👮 Got you!') {
    const { save, sound, hud } = this.game,
      coins = Math.min(FINE, save.money);
    save.stats.caught++;
    save.money -= coins;
    hud.toast(
      title,
      coins ? `That costs ${coins} coins. Drive slower, please!` : 'No coins? Then a handshake. Drive slower, please!',
      true,
      4.5,
    );
    sound.pop();
    this.game.store();
  }
}
