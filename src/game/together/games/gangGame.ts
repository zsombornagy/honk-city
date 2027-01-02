import { clockText } from '../../../core/text';
import type { MatchState } from '../../../link/messages';
import { LEVEL } from '../../../rules/games/game';
import { RESCUE } from '../../../rules/games/gang';
import { huntReward, starsOf } from '../../../rules/hunt';
import { gapBetween, type MovingBody } from '../../../world/motion';
import { warn } from '../../danger';
import { BY_LEVEL } from '../../pursuit/police';
import { inRows } from '../startPlaces';
import { GameView } from './game';

/** Seconds until the police are there, at the start and after a friend has come. */
const HEAD_START = 6;
/** Seconds beside a friend without any effect until somebody is told what to do. Longer than the police talk (6 s) and the rescue takes: a hint before that would send helpers away. */
const PUZZLED = 8;

/** Everybody flees from police of their own, and frees whoever was stopped. */
export class GangGame extends GameView {
  /** The police have this one, until a friend comes. */
  private stopped = false;
  /** Seconds for which a friend has been near. */
  private helped = 0;
  /** Where the friends were at that moment, and who of them has driven since then. */
  private readonly stood = new Map<number, { x: number; z: number }>();
  private readonly came = new Set<number>();
  /** Seconds for which this player stands beside somebody who is not freed by that. */
  private idle = 0;
  /** Who was stopped at the last look. */
  private were: number[] = [];

  place(state: MatchState) {
    return inRows(state, this.me);
  }
  override badge({ found }: MatchState, id: number) {
    return found.includes(id) ? '🆘' : '🦝';
  }
  override holds() {
    return this.stopped;
  }
  override held() {
    return this.stopped || this.seat.world.chase.caught > 0.15;
  }
  override get progress() {
    return { gates: 0, ahead: 0, stopped: this.stopped };
  }
  override helpers({ clock }: MatchState) {
    // They stay until they have said what they had to say.
    if (this.stopped && !this.seat.world.chase.arrest) return undefined;
    return { cars: BY_LEVEL, headStart: HEAD_START, stops: true, since: clock };
  }
  announce() {
    this.hud.toast('🦝 You are a gang!', 'Get away, and free whoever they stop: drive up close.', true, 4);
  }
  override go() {
    this.hud.toast('🦝 Go!', 'They are on their way.', false, 2);
  }
  show(state: MatchState, dt: number) {
    const { world, game, player } = this.seat,
      { chase } = world;
    if (chase.arrest && !this.stopped) {
      this.stopped = true;
      this.helped = 0;
      this.stood.clear();
      this.came.clear();
      this.sound.pop();
      this.hud.toast('👮 They have you!', 'Wait until a friend drives up to you.', true, 4);
    }
    if (this.stopped) this.wait(dt, !chase.arrest);
    for (const id of state.found)
      if (id !== this.me && !this.were.includes(id))
        this.hud.toast(`🆘 They have the ${world.nameOf(id)}!`, 'Drive up close, and they are free again.', true, 3);
    this.were = state.found;
    const here = !this.stopped && this.standsBeside();
    this.idle = here ? this.idle + dt : 0;
    // A wall is no protection: whoever stays in one place is found.
    const found = chase.found > 0.4 && chase.found > chase.caught,
      left = clockText(Math.max(0, Math.ceil(state.total - state.clock)));
    this.hud.showJob(
      `🦝 ${starsOf(chase.level)} ${left}`,
      this.stopped
        ? 'They have you. A friend can free you.'
        : found
          ? 'Drive on! They know where you are.'
          : this.idle > PUZZLED
            ? '🆘 Back off a little, and come again!'
            : state.found.length
              ? '🆘 Somebody needs you!'
              : `+${huntReward(state.total / 60)} coins if you hold out until the end`,
      { time: 1 - state.clock / state.total },
    );
    if (!this.stopped) warn(game, player.physics, Math.max(chase.caught, chase.found), world.police());
  }
  /** At the bumper of this one, and not on the bridge above. */
  private touches(a: MovingBody, b: MovingBody) {
    return gapBetween(a, b) < RESCUE.metres && Math.abs(a.y - b.y) < LEVEL;
  }
  /** Close to somebody who waits for help. */
  private standsBeside(): boolean {
    const { contenders } = this.seat.world,
      own = contenders.find((c) => c.id === this.me);
    return !!own && contenders.some((c) => c !== own && c.stopped && this.touches(c.body, own.body));
  }
  /** `may`: the police have said what they had to say. */
  private wait(dt: number, may: boolean) {
    const { contenders } = this.seat.world,
      own = contenders.find((c) => c.id === this.me);
    if (!own) return;
    let friend = false;
    for (const c of contenders) {
      if (c === own || c.stopped || c.paused) continue;
      const { x, z } = c.body,
        from = this.stood.get(c.id);
      if (!from) this.stood.set(c.id, { x, z });
      else if (Math.hypot(x - from.x, z - from.z) > RESCUE.moves) this.came.add(c.id);
      if (this.came.has(c.id) && this.touches(c.body, own.body)) friend = true;
    }
    this.helped = friend && may ? this.helped + dt : 0;
    if (this.helped < RESCUE.seconds) return;
    this.stopped = false;
    this.sound.fanfare();
    this.hud.toast('🙌 Free again!', 'Go! They are coming back.', true, 3);
  }
  tell(state: MatchState, more: string) {
    const seconds = state.list[0]?.[1] ?? 0;
    if (state.result === 'away')
      this.hud.toast(`🏆 The gang got away!${more}`, `${clockText(seconds)} and they could not stop you.`, true, 8);
    else this.hud.toast(`👮 They have all of you!${more}`, `You held out for ${clockText(seconds)}.`, true, 8);
  }
  override rest() {
    this.stopped = false;
  }
}
