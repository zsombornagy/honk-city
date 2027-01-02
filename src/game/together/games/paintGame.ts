import type { MatchState } from '../../../link/messages';
import { goalOf, paintWinner } from '../../../rules/games/paint';
import { placeByMost } from '../../../rules/games/places';
import { inTheSky } from '../startPlaces';
import { GameView } from './game';

/** Everybody in a plane, and who hits the others most often has won. */
export class PaintGame extends GameView {
  /** Everybody has heard that somebody needs only one more hit. */
  private warned = false;

  /** "You 7 · The Red Bean 4" */
  private score({ list }: MatchState) {
    return list.map(([who, hits]) => `${this.nameOf(who)} ${hits}`).join(' · ');
  }
  place(state: MatchState) {
    return inTheSky(state, this.me);
  }
  override get flies() {
    return true;
  }
  /** Otherwise nobody finds a small plane in a large sky. */
  override badge() {
    return '🎯';
  }
  /** Only between those who play: whoever said no is no easy point. */
  override paintCounts({ phase, players }: MatchState, id: number) {
    return phase === 'run' && players.includes(this.me) && players.includes(id);
  }
  announce({ rules }: MatchState) {
    this.hud.toast('🎨 Make them painty!', `The first one with ${goalOf(rules)} hits wins.`, true, 4);
  }
  override go() {
    this.warned = false;
  }
  show(state: MatchState) {
    const goal = goalOf(state.rules),
      [[first, most] = [-1, 0]] = state.list,
      mine = state.list.find(([who]) => who === this.me)?.[1] ?? 0;
    this.hud.showJob(`🎨 ${mine} of ${goal} hits`, this.score(state) || 'Shoot the others!', { time: mine / goal });
    if (most !== goal - 1 || this.warned) return;
    this.warned = true;
    this.sound.tick();
    this.hud.toast(
      `🎯 One more, and ${first === this.me ? 'you have' : `${this.nameOf(first)} has`} won!`,
      '',
      true,
      3,
    );
  }
  tell(state: MatchState, more: string) {
    const winner = paintWinner(state);
    this.hud.toast(
      winner === undefined
        ? '🎨 Nobody has hit anybody!'
        : placeByMost(state, this.me) === 1
          ? `🏆 You have won!${more}`
          : `🎨 ${this.nameOf(winner)} has won!`,
      this.score(state),
      true,
      8,
    );
  }
}
