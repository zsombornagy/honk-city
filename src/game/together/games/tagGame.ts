import { clockText } from '../../../core/text';
import type { MatchState } from '../../../link/messages';
import { placeOf } from '../../../rules/games/places';
import { HEAD_START } from '../../../rules/games/tag';
import { behindTheOthers } from '../startPlaces';
import { GameView } from './game';
import { ranking } from './ranking';

/** One is "it", and wants to get rid of that. */
export class TagGame extends GameView {
  /** Who was "it" at the last look. */
  private was = -1;
  private isIt({ robber }: MatchState) {
    return robber === this.me;
  }
  place(state: MatchState) {
    return behindTheOthers(state, this.me);
  }
  override badge({ robber }: MatchState, id: number) {
    return id === robber ? '😈' : '🙂';
  }
  override holds(state: MatchState) {
    return this.isIt(state) && state.total - state.clock < HEAD_START;
  }
  announce(state: MatchState) {
    const mine = this.isIt(state);
    this.hud.toast(
      mine ? '😈 You are "it"!' : `😈 The ${this.robber(state)} is "it"!`,
      mine ? 'Touch somebody, and then they are.' : 'Do not let them touch you.',
      true,
      4,
    );
  }
  override go(state: MatchState) {
    this.was = state.robber;
  }
  show(state: MatchState) {
    const mine = this.isIt(state),
      seconds = state.list.find(([who]) => who === this.me)?.[1] ?? 0;
    if (this.was !== state.robber) {
      this.was = state.robber;
      this.sound.boing();
      this.hud.toast(mine ? '😈 Now you are "it"!' : `😈 Now the ${this.robber(state)} is "it"!`, '', mine, 2);
    }
    this.hud.showJob(
      `${mine ? '😈 You are "it"!' : `🏃 Run from the ${this.robber(state)}!`} ${clockText(Math.ceil(state.clock))}`,
      mine && state.held > 0
        ? 'You may touch somebody in a moment.'
        : `You were "it" for ${clockText(Math.round(seconds))}`,
      { time: state.clock / state.total },
    );
  }
  tell(state: MatchState, more: string) {
    const first = state.list[0]?.[0] ?? -1;
    this.hud.toast(
      placeOf(state, this.me) === 1 ? `🏆 You have won!${more}` : `😈 ${this.nameOf(first)} has won!`,
      ranking(state, (id) => this.nameOf(id)),
      true,
      8,
    );
  }
}
