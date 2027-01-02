import { clockText } from '../../../core/text';
import type { MatchState } from '../../../link/messages';
import { readRules } from '../../../rules/games/cops';
import { starsOf } from '../../../rules/hunt';
import { warn } from '../../danger';
import type { Destination } from '../../jobDirector';
import { BY_LEVEL } from '../../pursuit/police';
import { behindTheRobber } from '../startPlaces';
import { GameView } from './game';

/** One gets away, and all others are the police. Everybody is the robber once. */
export class CopsGame extends GameView {
  /** The robber, for the arrows of the police. */
  private readonly target: Destination = { x: 0, z: 0, icon: '🦝', name: 'The robber' };
  private isRobber({ robber }: MatchState) {
    return robber === this.me;
  }
  place(state: MatchState) {
    return behindTheRobber(state, this.me);
  }
  override badge({ robber }: MatchState, id: number) {
    return id === robber ? '🦝' : '🚓';
  }
  override icon(state: MatchState) {
    return this.isRobber(state) ? '🦝' : undefined;
  }
  /** The police let the robber go first. */
  override holds(state: MatchState) {
    return !this.isRobber(state) && state.total - state.clock < readRules(state.rules).headStart;
  }
  override held(state: MatchState) {
    return this.isRobber(state) && state.held > 0.15;
  }
  /** The robber brings the police of the computer along: they need to know every moment where that car is. */
  override helpers(state: MatchState) {
    const { helpers: cars, headStart } = readRules(state.rules);
    return this.isRobber(state) && cars > 0 ? { cars, headStart } : undefined;
  }
  announce(state: MatchState) {
    if (this.isRobber(state)) this.hud.toast('🦝 You are the robber!', 'Get away until the clock runs out.', true, 4);
    else
      this.hud.toast('🚓 You are the police!', `Stay close to the ${this.robber(state)} until you have it.`, true, 4);
  }
  override go(state: MatchState) {
    if (this.isRobber(state)) this.hud.toast('🦝 Go!', 'They come after you in a moment.', false, 2);
  }
  show(state: MatchState) {
    if (this.isRobber(state)) this.getAway(state);
    else this.chase(state);
  }
  private getAway({ clock, total, held, rules }: MatchState) {
    const { game, player, world } = this.seat;
    this.hud.showJob(
      `🦝 ${readRules(rules).helpers === BY_LEVEL ? starsOf(world.chase.level) : 'Get away!'} ${clockText(Math.ceil(clock))}`,
      held > 0.1 ? 'They have you! Drive!' : 'Stay away from everybody with a blue light.',
      { time: clock / total },
    );
    warn(game, player.physics, held, world.police());
  }
  private chase(state: MatchState) {
    const { clock, total, held, robber } = state,
      { game, jobs, player, world } = this.seat,
      { target } = this,
      at = world.stateOf(robber);
    if (!at) return;
    if (jobs.destination !== target) jobs.destination = target;
    target.x = at.x;
    target.z = at.z;
    const metres = Math.round(Math.hypot(at.x - player.physics.x, at.z - player.physics.z) / 5) * 5;
    this.hud.showJob(
      `🚓 Catch the ${this.robber(state)}! ${clockText(Math.ceil(clock))}`,
      at.paused
        ? 'It has a break. Wait for it.'
        : held > 0.1
          ? 'Stay close!'
          : `${metres} m away. Honk for a road block!`,
      { time: clock / total },
    );
    // The police see on the road how nearly they have it.
    game.effects.chase.show(at, held, [], game.time);
  }
  tell(state: MatchState, more: string) {
    const mine = this.isRobber(state);
    if (state.result === 'away')
      this.hud.toast(
        mine ? `🏆 You got away!${more}` : `💨 The ${this.robber(state)} got away!`,
        `${clockText(state.total)} and nobody could stop ${mine ? 'you' : 'it'}.`,
        true,
        6,
      );
    else
      this.hud.toast(
        mine ? '👮 Got you!' : `🚓 You have the ${this.robber(state)}!${more}`,
        `After ${clockText(state.list.find(([who]) => who === state.robber)?.[1] ?? 0)}.`,
        true,
        6,
      );
  }
  override rest() {
    const { jobs } = this.seat;
    if (jobs.destination === this.target) jobs.destination = undefined;
  }
  override end(before?: MatchState) {
    this.rest();
    const [best] = before?.list ?? [];
    if (before && best && before.list.length > 1)
      this.hud.toast(`🏆 ${this.nameOf(best[0])} got away the longest: ${clockText(best[1])}`, '', true, 6);
  }
}
