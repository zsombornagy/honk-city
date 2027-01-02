import type { MatchState } from '../../link/messages';
import type { Move } from '../../rules/ballPlayer';
import { GAMES } from '../../rules/games';
import { prize } from '../../rules/together';
import { HONK_CITY } from '../../world/plan';
import type { GameContext } from '../context';
import type { JobDirector } from '../jobDirector';
import type { PlayerCar } from '../playerCar';
import type { BotAt, BotSeat } from './botCars';
import { type BotScene, type GameView, type MatchWorld, type Progress, STANDS, VIEWS } from './games';

export type { MatchWorld, Question } from './games';

/**
 * A game of several players, as it is seen by one of them: everything that is the same in every game. What is special about one is in `games/`, and the rules are with the
 * referee, see `rules/together.ts`.
 */
export class MatchPlay {
  state?: MatchState;
  private view?: GameView;
  /** The round that this player has been brought to, the one that has begun, and the one whose result was told. */
  private gathered = '';
  private running = '';
  private told = '';
  /** The last second that was counted aloud. */
  private count = 0;
  /** The game about which this player is asked now. */
  private asked = 0;
  private helped = false;

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
    private readonly jobs: JobDirector,
    private readonly world: MatchWorld,
    private readonly answer: (plays: boolean, about: number) => void = () => {},
  ) {}

  /** It is decided who plays, and it is not over yet. */
  private get going(): boolean {
    const phase = this.state?.phase;
    return !!phase && phase !== 'ended' && phase !== 'ask';
  }
  /** This player takes part. */
  get playing(): boolean {
    return this.going && this.state!.players.includes(this.world.me);
  }
  /** Nobody drives off before the start, and in some games one of them has to wait longer. */
  get holds(): boolean {
    const { state, view } = this;
    if (!state || !view || !this.playing) return false;
    return state.phase === 'ready' || (state.phase === 'run' && view.holds(state));
  }
  /** This player may not see on the map or over the roofs where that one is. */
  hides(id: number): boolean {
    const { state, view } = this;
    return !!state && !!view && this.playing && view.hides(state, id);
  }
  /** Somebody has a hand on the car already. */
  get held(): boolean {
    const { state, view } = this;
    return !!state && !!view && this.playing && view.held(state);
  }
  /** A hit with paint on this player counts. */
  paintCounts(id: number): boolean {
    const { state, view } = this;
    return !state || !view || !this.going || view.paintCounts(state, id);
  }
  /** This player is the robber, and that one is the police: who may have a road block put in the way. */
  hunts(id: number): boolean {
    const { state } = this;
    return (
      state?.game === 'cops' && state.phase === 'run' && state.robber === this.world.me && state.players.includes(id)
    );
  }
  /** Cars of the computer, for everybody in the room: also for those who only look on. */
  get bots(): BotSeat[] {
    const { state, view } = this;
    return state && view && this.going ? view.bots(state) : [];
  }
  drive(bot: BotAt, scene: BotScene): Move {
    return this.view!.drive(this.state!, bot, scene);
  }
  /** Hits break cars now. */
  get fights(): boolean {
    return !!this.view?.fights && this.state?.phase === 'run';
  }
  /** This one is still in it. Whoever is out, or only looks on, can neither break a car nor help anybody. */
  fighting(id: number): boolean {
    const { state } = this;
    return !!state && this.fights && state.players.includes(id) && !state.list.some(([who]) => who === id);
  }
  /** The stadium is an arena now, for everybody in the room. There is no place for a ball in it. */
  get arena(): boolean {
    return this.going && !!this.view?.fights;
  }
  /** This player is in a game that is played in planes. */
  get inTheSky(): boolean {
    return this.playing && !!this.view?.flies;
  }
  badgeOf(id: number): string {
    const { state, view } = this;
    return state && view && this.going && state.players.includes(id) ? view.badge(state, id) : '';
  }
  get progress(): Progress {
    return this.view?.progress ?? STANDS;
  }

  receive(state: MatchState) {
    const before = this.state,
      round = `${state.id}:${state.round}`;
    if (GAMES[state.game].courses?.every((c) => c.id !== state.course)) return;
    // There is no airport on maps of real places.
    if (GAMES[state.game].onlyHonkCity && !HONK_CITY) return;
    // Somebody comes in when a game is over already.
    if (state.phase === 'ended' && !before) return;
    if (!this.view || before?.id !== state.id) {
      this.view?.end();
      this.view = new VIEWS[state.game]({
        game: this.game,
        player: this.player,
        jobs: this.jobs,
        world: this.world,
      });
    }
    this.state = state;
    this.askWhether(state);
    this.callHelpers(state, this.view);
    if (state.phase === 'ended') {
      this.finish(before?.id === state.id ? before : undefined);
      return;
    }
    if (!this.playing) return;
    if (state.phase === 'ready' && this.gathered !== round) {
      this.gathered = round;
      this.gather(state, this.view);
    } else if (state.phase === 'run' && this.running !== round) {
      this.running = round;
      this.game.sound.fanfare();
      this.view.go(state);
    } else if (state.phase === 'over' && this.told !== round) {
      this.told = round;
      this.pay(state, this.view);
    }
  }
  /** Somebody would like to play. The question goes away with its answer, or when it is decided without this player. */
  private askWhether(state: MatchState) {
    const { id, phase, asker, yes, players, game } = state,
      { me } = this.world,
      open = phase === 'ask' && players.includes(me) && !yes.includes(me);
    if (!open) {
      if (this.asked) this.world.ask();
      this.asked = 0;
      return;
    }
    if (this.asked === id) return;
    this.asked = id;
    this.game.sound.pop();
    this.world.ask({
      title: `${asker === me ? 'You' : `The ${this.world.nameOf(asker)}`} asks: do you play ${GAMES[game].asks}?`,
      text: GAMES[game].about(state),
      answer: (plays) => this.answer(plays, id),
    });
  }
  private callHelpers(state: MatchState, view: GameView) {
    const wanted = this.playing && state.phase === 'run' ? view.helpers(state) : undefined;
    if (!!wanted === this.helped) return;
    this.helped = !!wanted;
    this.world.help(wanted);
  }
  private gather(state: MatchState, view: GameView) {
    this.undress(view.plain(state));
    this.count = 0;
    const place = view.place(state);
    if (place) this.world.gather(place, view.flies);
    view.announce(state);
  }
  private pay(state: MatchState, view: GameView) {
    const { sound, save } = this.game,
      coins = prize(state, this.world.me);
    save.money += coins;
    this.game.store();
    if (coins) {
      sound.fanfare();
      sound.cheer();
    } else sound.pop();
    view.tell(state, coins ? ` +${coins} coins` : '');
  }
  /** The room is closed. */
  clear() {
    const before = this.state;
    if (this.asked) this.world.ask();
    if (this.helped) this.world.help();
    this.asked = 0;
    this.helped = false;
    // The next room counts its games from the beginning again.
    this.gathered = this.told = this.running = '';
    this.state = undefined;
    if (before) this.finish();
  }
  /** `before` is how it stood, unless nobody has to hear about it. */
  private finish(before?: MatchState) {
    const { hud } = this.game;
    hud.curtain('');
    this.undress(false);
    if (before?.phase === 'ask' && before.asker === this.world.me && this.state?.result === 'nobody')
      hud.toast('🙈 Nobody wants to play right now', '', true, 4);
    this.view?.end(before);
    this.view = this.state = undefined;
  }
  /** Out with all parts for a fair race, and back in afterwards. */
  private undress(plain: boolean) {
    if (!!this.player.plain === plain) return;
    this.player.plain = plain;
    this.player.change();
  }

  /** In every frame, after the jobs have written what they have to say. */
  update(dt = 0) {
    const { state, view } = this,
      { hud, sound } = this.game;
    hud.curtain(state && view && this.playing && state.phase === 'run' ? view.curtain(state) : '');
    if (!state || !view) return;
    if (state.phase === 'ask' && state.asker === this.world.me)
      hud.showJob(
        '🙋 You have asked the others',
        `${state.yes.length - 1} of ${state.players.length - 1} said yes · ${Math.ceil(state.clock)}`,
      );
    if (!this.playing) return;
    if (state.phase === 'ready') {
      const left = Math.ceil(state.clock);
      if (left !== this.count && left <= 3 && left > 0) sound.tick();
      this.count = left;
      hud.showJob(`${view.icon(state) ?? GAMES[state.game].icon} Start in ${left}`, view.ready(state));
    } else if (state.phase === 'over') {
      view.rest();
      hud.showJob(GAMES[state.game].over, 'Wait a moment …');
    } else view.show(state, dt);
  }
}
