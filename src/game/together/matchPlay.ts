import { clockText } from '../../core/text';
import type { CarState, MatchState } from '../../link/messages';
import type { Job } from '../../rules/jobs';
import { COURSES, jobById } from '../../rules/jobs';
import { type Contender, FINISHED, placeText, prize, standings } from '../../rules/together';
import type { Edge, Point, Stand } from '../../world/plan';
import { NETWORK, route } from '../../world/plan';
import type { GameContext } from '../context';
import type { Destination, JobDirector } from '../jobDirector';
import type { PlayerCar } from '../playerCar';

/** The robber is so many metres in front of the first police cars, and those drive off so many seconds later. */
const LEAD = 34,
  HEAD_START = 3;
/** Metres between two rows of cars at a start. */
const ROW = 9;
/** Streets that are long enough for everybody. */
const LONG_ENOUGH = 60;

/** Where cops and robbers can begin: the number of a street. */
export function pickStreet(chance: () => number = Math.random): number {
  const good = NETWORK.edges.filter(
    ({ length, road }) =>
      length > LONG_ENOUGH && (!road || (!road.oneWay && (road.kind === 'street' || road.kind === 'village'))),
  );
  return good[Math.floor(chance() * good.length)].id;
}
/** `s` metres along the edge, in the right or in the left lane, looking the way it is driven. */
function standOn(edge: Edge, s: number, way: number, side: number): Stand {
  const { x, y, z, dx, dz } = NETWORK.along(edge, Math.min(edge.length - 4, Math.max(4, s)));
  return {
    x: x - dz * way * edge.lane * side,
    y,
    z: z + dx * way * edge.lane * side,
    yaw: Math.atan2(dx * way, dz * way),
  };
}
const rowOf = (slot: number) => Math.floor(slot / 2) * ROW,
  sideOf = (slot: number) => (slot % 2 ? -1 : 1);

/** Everybody has a place of their own at the start: in cops and robbers one looks at the back of the robber. */
export function startPlace(match: MatchState, me: number): Stand | undefined {
  if (match.game === 'cops') {
    const edge = NETWORK.edges[match.place];
    if (!edge) return undefined;
    if (me === match.robber) return standOn(edge, ROW * 1.5 + LEAD, 1, 1);
    const slot = match.players.filter((id) => id !== match.robber).indexOf(me);
    return standOn(edge, ROW * 1.5 - rowOf(slot), 1, sideOf(slot));
  }
  const course = COURSES.find((c) => c.id === match.course);
  if (!course) return undefined;
  const { edge, s } = NETWORK.nearest(course.start),
    { x, z, dx, dz } = NETWORK.along(edge, s),
    to = route(course.start, course.gates[0])[1] ?? course.gates[0],
    way = (to.x - x) * dx + (to.z - z) * dz < 0 ? -1 : 1,
    slot = match.players.indexOf(me);
  return standOn(edge, s - way * rowOf(slot), way, sideOf(slot));
}

/** What the games need from everything around them. */
export interface MatchWorld {
  readonly me: number;
  /** Everybody, also this player. */
  readonly contenders: Contender[];
  nameOf(id: number): string;
  stateOf(id: number): (Point & Pick<CarState, 'paused'>) | undefined;
  /** Out of every menu, job, plane and chase, and to this place. */
  gather(place: Stand): void;
}

/** A game of several players, as it is seen by one of them. The rules are with the referee, see `rules/together.ts`. */
export class MatchPlay {
  state?: MatchState;
  /** The round that this player has been brought to, and the one whose result was told. */
  private gathered = '';
  private told = '';
  private running = '';
  private job?: Job;
  /** The robber, for the arrows of the police. */
  private readonly target: Destination = { x: 0, z: 0, icon: '🦝', name: 'The robber' };
  private count = 0;

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
    private readonly jobs: JobDirector,
    private readonly world: MatchWorld,
  ) {}

  /** This player takes part. */
  get playing(): boolean {
    const { state } = this;
    return !!state && state.phase !== 'ended' && state.players.includes(this.world.me);
  }
  private get isRobber() {
    return this.state?.game === 'cops' && this.state.robber === this.world.me;
  }
  /** Nobody drives off before the start, and the police let the robber go first. */
  get holds(): boolean {
    const { state } = this;
    if (!state || !this.playing) return false;
    if (state.phase === 'ready') return true;
    return state.phase === 'run' && state.game === 'cops' && !this.isRobber && state.total - state.clock < HEAD_START;
  }
  /** The police have a hand on the car already. */
  get held(): boolean {
    return this.playing && this.isRobber && this.state!.held > 0.15;
  }
  badgeOf(id: number): string {
    const { state } = this;
    if (state?.game !== 'cops' || state.phase === 'ended' || !state.players.includes(id)) return '';
    return id === state.robber ? '🦝' : '🚓';
  }
  /** How far this player is in the race. */
  get progress(): { gates: number; ahead: number } {
    const { job } = this;
    if (!job) return { gates: 0, ahead: 0 };
    return job.done
      ? { gates: FINISHED, ahead: 0 }
      : { gates: job.index, ahead: Math.min(1e5, Math.round(this.jobs.distance())) };
  }

  receive(state: MatchState) {
    const before = this.state,
      round = `${state.id}:${state.round}`;
    // Somebody comes in when a game is over already.
    if (state.phase === 'ended' && !before) return;
    this.state = state;
    if (state.phase === 'ended') {
      this.finish(before);
      return;
    }
    if (!this.playing) return;
    if (state.phase === 'ready' && this.gathered !== round) {
      this.gathered = round;
      this.endJob();
      this.count = 0;
      const place = startPlace(state, this.world.me);
      if (place) this.world.gather(place);
      this.announce(state);
    } else if (state.phase === 'run' && this.running !== round) {
      this.running = round;
      this.go(state);
    } else if (state.phase === 'over' && this.told !== round) {
      this.told = round;
      this.tell(state);
    }
  }
  /** The room is closed. */
  clear() {
    const before = this.state;
    this.state = undefined;
    // The next room counts its games from the beginning again.
    this.gathered = this.told = this.running = '';
    if (before) this.finish();
  }
  private finish(before?: MatchState) {
    this.endJob();
    if (this.jobs.destination === this.target) this.jobs.destination = undefined;
    const [best] = before?.game === 'cops' ? before.list : [];
    if (before && best && before.list.length > 1)
      this.game.hud.toast(`🏆 ${this.nameOf(best[0])} got away the longest: ${clockText(best[1])}`, '', true, 6);
    this.state = undefined;
  }
  private endJob() {
    if (this.job && this.jobs.current === this.job) this.jobs.end('🏁 The race is over');
    this.job = undefined;
  }
  private nameOf(id: number) {
    return id === this.world.me ? 'You' : `The ${this.world.nameOf(id)}`;
  }

  private announce({ game, course }: MatchState) {
    const { hud } = this.game;
    if (game === 'race')
      hud.toast(`🏁 ${COURSES.find((c) => c.id === course)?.name ?? 'A race'}`, 'Everybody at once. Ready …', true, 4);
    else if (this.isRobber) hud.toast('🦝 You are the robber!', 'Get away until the clock runs out.', true, 4);
    else hud.toast('🚓 You are the police!', `Stay close to the ${this.robberName} until you have it.`, true, 4);
  }
  private get robberName() {
    return this.state ? this.world.nameOf(this.state.robber) : '';
  }
  private go(state: MatchState) {
    const { sound, hud } = this.game;
    sound.fanfare();
    if (state.game === 'race') {
      this.jobs.start(jobById(`race:${state.course}`));
      this.job = this.jobs.current;
    } else if (this.isRobber) hud.toast('🦝 Go!', 'They come after you in a moment.', false, 2);
  }
  private tell(state: MatchState) {
    const { hud, sound, save } = this.game,
      coins = prize(state, this.world.me),
      more = coins ? ` +${coins} coins` : '';
    save.money += coins;
    this.game.store();
    if (coins) {
      sound.fanfare();
      sound.cheer();
    } else sound.pop();
    if (state.game === 'race') {
      const at = state.list.findIndex(([who]) => who === this.world.me);
      hud.toast(
        at === 0
          ? `🏆 You have won!${more}`
          : at > 0
            ? `🏁 You are ${placeText(at + 1)}!${more}`
            : '🏁 The race is over',
        this.ranking(state),
        true,
        7,
      );
      this.endJob();
    } else if (state.result === 'away')
      hud.toast(
        this.isRobber ? `🏆 You got away!${more}` : `💨 The ${this.robberName} got away!`,
        `${clockText(state.total)} and nobody could stop ${this.isRobber ? 'you' : 'it'}.`,
        true,
        6,
      );
    else
      hud.toast(
        this.isRobber ? '👮 Got you!' : `🚓 You have the ${this.robberName}!${more}`,
        `After ${clockText(state.list.find(([who]) => who === state.robber)?.[1] ?? 0)}.`,
        true,
        6,
      );
  }
  /** "1. You 1:02 · 2. The Red Bean 1:09" */
  private ranking({ list }: MatchState) {
    return list.map(([who, seconds], i) => `${i + 1}. ${this.nameOf(who)} ${clockText(seconds)}`).join(' · ');
  }

  /** In every frame, after the jobs have written what they have to say. */
  update() {
    const { state, jobs } = this,
      { hud, sound } = this.game;
    if (!state || !this.playing) return;
    if (state.phase === 'ready') {
      const left = Math.ceil(state.clock);
      if (left !== this.count && left <= 3 && left > 0) sound.tick();
      this.count = left;
      hud.showJob(`${state.game === 'race' ? '🏁' : this.isRobber ? '🦝' : '🚓'} Start in ${left}`, 'Ready …');
    } else if (state.phase === 'over') {
      if (jobs.destination === this.target) jobs.destination = undefined;
      hud.showJob(state.game === 'cops' ? '🚨 Cops and robbers' : '🏁 Finished!', 'Wait a moment …');
    } else if (state.game === 'race') this.showRace(state);
    else if (this.isRobber) this.showGetAway(state);
    else this.showChase(state);
  }
  private showRace(state: MatchState) {
    const { job } = this,
      { hud } = this.game,
      place = standings(state, this.world.contenders).indexOf(this.world.me) + 1,
      where = `${placeText(place)} of ${state.players.length}`;
    if (!job || job.done) hud.showJob(`🏁 Finished: ${where}`, 'The others are still on their way.');
    else hud.showJob(`🏁 ${where}`, `Gate ${job.index + 1} of ${job.stops.length} · ${clockText(state.clock)}`);
  }
  private showGetAway({ clock, total, held }: MatchState) {
    this.game.hud.showJob(
      `🦝 Get away! ${clockText(Math.ceil(clock))}`,
      held > 0.1 ? 'They have you! Drive!' : 'Stay away from everybody with a blue light.',
      { time: clock / total, care: 1 - held, icon: '👮' },
    );
  }
  private showChase({ clock, total, held, robber }: MatchState) {
    const { jobs, target, world, player } = this,
      at = world.stateOf(robber);
    if (!at) return;
    if (jobs.destination !== target) jobs.destination = target;
    target.x = at.x;
    target.z = at.z;
    const metres = Math.round(Math.hypot(at.x - player.physics.x, at.z - player.physics.z) / 5) * 5;
    this.game.hud.showJob(
      `🚓 Catch the ${this.robberName}! ${clockText(Math.ceil(clock))}`,
      at.paused ? 'It has a break. Wait for it.' : held > 0.1 ? 'Stay close!' : `${metres} m away`,
      { time: clock / total, care: held, icon: '🦝' },
    );
  }
}
