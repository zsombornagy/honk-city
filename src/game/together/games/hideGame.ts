import { clockText } from '../../../core/text';
import type { MatchState } from '../../../link/messages';
import { AREA, HONK_EVERY, hiding, SEEK, seeks } from '../../../rules/games/hide';
import { NETWORK, type Point } from '../../../world/plan';
import { behindTheOthers } from '../startPlaces';
import { GameView } from './game';

/** Everybody hides, and one looks for them. */
export class HideGame extends GameView {
  /** How many were found at the last look, seconds until a hidden car honks, and the last second that was counted aloud. */
  private found = 0;
  private honks = HONK_EVERY;
  private count = 0;

  place(state: MatchState) {
    return behindTheOthers(state, this.me);
  }
  override badge(state: MatchState, id: number) {
    return seeks(state, id) ? '👀' : '';
  }
  override holds(state: MatchState) {
    return state.robber === this.me && hiding(state);
  }
  override curtain(state: MatchState) {
    return state.robber === this.me && hiding(state) ? `🙈 ${Math.ceil(state.clock - SEEK)}` : '';
  }
  override hides(state: MatchState, id: number) {
    if (state.phase !== 'run' || !seeks(state, this.me)) return false;
    if (!state.players.includes(id) || seeks(state, id)) return false;
    const at = this.seat.world.stateOf(id);
    return !!at && !this.tooFar(state, at);
  }
  private tooFar({ place }: MatchState, { x, z }: Point): boolean {
    const edge = NETWORK.edges[place];
    if (!edge) return false;
    const middle = NETWORK.along(edge, edge.length / 2);
    return Math.hypot(x - middle.x, z - middle.z) > AREA;
  }
  /** Metres to the nearest of them. */
  private nearest(ids: readonly number[]) {
    const { x, z } = this.seat.player.physics;
    return Math.min(
      Infinity,
      ...ids
        .filter((id) => id !== this.me)
        .map((id) => {
          const at = this.seat.world.stateOf(id);
          return at ? Math.hypot(at.x - x, at.z - z) : Infinity;
        }),
    );
  }
  announce(state: MatchState) {
    const mine = state.robber === this.me;
    this.hud.toast(
      mine ? '👀 You seek!' : '🙈 Hide!',
      mine
        ? 'First everybody hides, and you see nothing.'
        : `The ${this.robber(state)} looks for you. Not too far away!`,
      true,
      4,
    );
  }
  override go() {
    this.found = 0;
    this.honks = HONK_EVERY;
  }
  show(state: MatchState, dt: number) {
    const { hud, sound, me } = this,
      early = hiding(state),
      left = clockText(Math.ceil(early ? state.clock - SEEK : state.clock)),
      time = early ? (state.clock - SEEK) / (state.total - SEEK) : state.clock / SEEK;
    this.tellWhoWasFound(state);
    if (early) {
      const seconds = Math.ceil(state.clock - SEEK);
      if (seconds !== this.count && seconds <= 5) sound.tick();
      this.count = seconds;
    }
    const seekers = state.players.filter((id) => seeks(state, id)),
      hidden = state.players.filter((id) => !seeks(state, id));
    if (seeks(state, me)) {
      const metres = this.nearest(hidden);
      hud.showJob(
        early ? `🙈 They hide … ${left}` : `👀 ${hidden.length} still hidden · ${left}`,
        early ? 'No peeking!' : metres < 35 ? '🔥 Very hot!' : metres < 90 ? '🌤️ Warm' : '❄️ Cold. Listen for a horn!',
        { time },
      );
      return;
    }
    hud.showJob(
      `${early ? '🙈 Hide!' : '🤫 Still hidden ·'} ${left}`,
      this.tooFar(state, this.seat.player.physics)
        ? '🗺️ Too far away! Everybody can see you on the map.'
        : !early && this.nearest(seekers) < 50
          ? 'Somebody is near …'
          : 'Off the road, behind a house, in the forest',
      { time },
    );
    if (early) return;
    this.honks -= dt;
    if (this.honks > 0) return;
    this.honks = HONK_EVERY;
    this.seat.world.honk();
  }
  private tellWhoWasFound({ found }: MatchState) {
    if (this.found < found.length) {
      const who = found[found.length - 1];
      this.sound.pop();
      this.hud.toast(
        who === this.me ? '👀 Found! Now you seek as well.' : `👀 ${this.nameOf(who)} was found!`,
        '',
        true,
        3,
      );
    }
    this.found = found.length;
  }
  tell(state: MatchState, more: string) {
    const away = state.result === 'away';
    this.hud.toast(
      away && !seeks(state, this.me)
        ? `🏆 Nobody has found you!${more}`
        : away
          ? '🙈 Not everybody was found!'
          : '👀 Everybody is found!',
      state.list.map(([who, seconds]) => `${this.nameOf(who)} ${clockText(seconds)}`).join(' · '),
      true,
      6,
    );
  }
}
