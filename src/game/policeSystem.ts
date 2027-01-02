import { clamp } from '../core/math';
import { clockText } from '../core/text';
import { comfort, huntReward, LEVELS, runReward, starsOf, winHunt } from '../rules/hunt';
import type { JobDefinition } from '../rules/jobs';
import type { Driver } from '../world/driver';
import type { MovingBody } from '../world/motion';
import type { GameContext } from './context';
import { warn } from './danger';
import type { PlayerCar } from './playerCar';
import type { Helicopter } from './pursuit/helicopter';
import { type Hunt, Police } from './pursuit/police';
import type { Around } from './pursuit/roadCar';

/** The siren next to the car. */
const SIREN = 0.13;
/** How strongly the police slow the car down, as a share of its speed in a second: at the bumper, for
 * each one more than one, and when it is caught. */
const HELD = 0.22,
  SURROUNDED = 0.5,
  STOPPED = 2.4;

/** Brings the police into the game: messages, the siren and rewards. They only come when somebody starts a chase in the menu. */
export class PoliceSystem {
  readonly police = new Police();
  /** Seconds of siren without a break. */
  private heard = 0;
  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
    /** Calm people on the roads, whom the police drive around. */
    private readonly traffic: () => readonly Driver[],
    /** A roof over the car, where the helicopter sees nothing. */
    private readonly roofed: Around['roofed'],
  ) {
    game.stage.scene.add(this.police.group);
  }

  update(dt: number) {
    const { police, player } = this,
      { hud, sound, save, time } = this.game,
      body = player.chaseBody;
    // It is gone when the police say how it ended.
    const { hunt, helpers } = police,
      { obstacles, ground, loose } = this.game,
      event = police.update(dt, time, body, { obstacles, ground, loose, traffic: this.traffic(), roofed: this.roofed });
    this.tell();
    // In a game with others the referee has the word.
    switch (helpers ? undefined : event) {
      case 'caught':
        this.lose(hunt!);
        break;
      case 'found':
        this.lose(hunt!, '👮 Found you! No hiding in one place.');
        break;
      case 'lost':
        save.stats.escapes++;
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
    if (police.hunt && !police.helpers) this.showHunt(police.hunt);

    // One feels it when they have a hold of the car, and the end is no wall.
    if (police.arrest) player.holdBack(STOPPED, dt);
    else player.holdBack(HELD * police.caught + SURROUNDED * Math.max(0, police.holding - 1), dt);
    for (const car of police.cars) if (car.visible) player.hitChaser(car.touch(body), 0.35, false);
  }
  /** What happens on the way: another star, something on the road ahead, flat tyres. */
  private tell() {
    const { police, player } = this,
      { hud, sound, save } = this.game;
    for (const news of police.news.splice(0))
      switch (news) {
        case 'level':
          sound.horn('beep', 0.4);
          hud.toast(`🚨 ${starsOf(police.level)}`, LEVELS[police.level - 1].says, true, 3);
          break;
        case 'cars':
          hud.toast('🚧 Road block ahead!', 'There is a gap on one side.', false, 3);
          break;
        case 'spikes':
          hud.toast('📌 Spikes ahead!', 'They lie in your lane. Take the other one.', false, 3);
          break;
        case 'flat':
          if (player.puncture()) hud.toast('💨 Flat tyres!', 'They pump themselves up again in a moment.', true, 3);
      }
    // In a game with others the stars belong to the game.
    if (police.hunt && !police.helpers) save.stats.topLevel = Math.max(save.stats.topLevel, police.level);
  }
  /** Louder when it is near, also one that is after somebody else. */
  private hearRotor(dt: number, others: readonly Helicopter[]) {
    const { x, y, z } = this.player.physics,
      far = Math.min(
        ...[this.police.helicopter, ...others].map((h) =>
          h.visible ? Math.hypot(h.x - x, h.y - y, h.z - z) : Infinity,
        ),
      );
    this.game.sound.level('rotor', 0.3 * clamp(1 - far / 170, 0, 1) ** 1.5, dt);
  }
  /** Those that chase this player do not drive through the others. */
  giveWay(others: readonly MovingBody[]) {
    for (const car of this.police.cars) if (car.visible) car.giveWay(others);
  }
  /** `others` is how far away the next siren is that howls for somebody else. Loud when they come. After some seconds everybody has heard it, and it goes to the back of the music. */
  soundSiren(dt: number, job?: JobDefinition, others = Infinity, flyers: readonly Helicopter[] = []) {
    this.hearRotor(dt, flyers);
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
    const { helpers } = this.police,
      hunt = this.police.fishOut();
    if (hunt && !helpers) this.lose(hunt, '🚤 The police boat has you!');
  }
  /** Everybody is gone at once: something else begins. */
  leave() {
    const coins = this.stop();
    if (coins) this.game.hud.toast('🏳️ The chase is over', `+${coins} coins.`);
  }

  /** Without `minutes` it goes on until they have the player. */
  startHunt(minutes?: number) {
    const { hud, sound } = this.game;
    // Nobody starts with a wreck.
    this.player.repairAtOnce();
    this.police.startHunt(minutes ? minutes * 60 : Number.POSITIVE_INFINITY);
    sound.fanfare();
    hud.toast(
      minutes ? `🚨 Get away for ${clockText(minutes * 60)}!` : '🚨 Get away for as long as you can!',
      'Go! They are on their way.',
      true,
      4,
    );
  }
  /** Players who are the police have asked for a road block. */
  callBlock() {
    if (this.police.callBlock(this.player.chaseBody)) this.police.news.push('cars');
  }
  giveUp() {
    const coins = this.stop();
    this.game.hud.toast('🏳️ The chase is over', `The police wave goodbye.${coins ? ` +${coins} coins.` : ''}`);
  }
  /** Returns the coins of a chase without an end: there is no other way to stop than being caught, and nobody should have to do that before lunch. */
  private stop(): number {
    const { hunt, helpers } = this.police;
    this.police.stop();
    return hunt?.total === Infinity && !helpers ? this.payRun(hunt.since) : 0;
  }
  /** What a chase without an end has brought, and how long the longest one was. */
  private payRun(since: number) {
    const { save } = this.game,
      coins = runReward(since);
    save.money += coins;
    save.stats.longestRun = Math.max(save.stats.longestRun, Math.floor(since));
    this.game.store();
    return coins;
  }
  /** In the place where a job tells how it goes: the time, and how nearly they have the player. */
  private showHunt({ left, total, since }: Hunt) {
    const { caught, found, nearest, level } = this.police,
      endless = total === Infinity;
    this.game.hud.showJob(
      `🚨 ${starsOf(level)} ${clockText(endless ? since : Math.ceil(left))}`,
      caught > 0.15
        ? 'They have you! Drive!'
        : found > 0.4
          ? 'Drive on! They know where you are.'
          : nearest > 500
            ? 'Nobody to be seen …'
            : endless
              ? `+${runReward(since)} coins so far`
              : `+${huntReward(total / 60)} coins if they do not stop you`,
      endless ? undefined : { time: left / total },
    );
    warn(
      this.game,
      this.player.physics,
      Math.max(caught, found),
      this.police.cars.filter((c) => c.visible),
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
  private lose({ total, since }: Hunt, title = '👮 Got you!') {
    const { save, sound, hud } = this.game,
      { stats } = save,
      endless = total === Infinity,
      record = endless && since > stats.longestRun && stats.longestRun > 0,
      coins = endless ? this.payRun(since) : comfort(since);
    if (!endless) save.money += coins;
    stats.caught++;
    // It would go on saying "Drive!" beside the news that it is over.
    hud.hideJob();
    hud.toast(
      title,
      `You kept going for ${clockText(since)}.${record ? ' That is your record!' : ''}${coins ? ` +${coins} coins.` : ''} Try again in the menu!`,
      true,
      6,
    );
    sound.pop();
    this.game.store();
  }
}
