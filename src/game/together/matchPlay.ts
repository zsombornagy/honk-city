import { clockText } from '../../core/text';
import type { CarState, MatchState } from '../../link/messages';
import { TEAMS, teamOf } from '../../rules/ball';
import type { Job } from '../../rules/jobs';
import { COURSES, jobById } from '../../rules/jobs';
import { goalOf } from '../../rules/paint';
import {
  ballGoal,
  ballWinner,
  type Contender,
  FINISHED,
  paintPlace,
  paintWinner,
  placeOf,
  placeText,
  prize,
  racers,
  readRules,
  rulesText,
  standings,
} from '../../rules/together';
import { HONK_CITY, type Point, type Stand } from '../../world/plan';
import type { GameContext } from '../context';
import { warn } from '../danger';
import type { Destination, JobDirector } from '../jobDirector';
import type { PlayerCar } from '../playerCar';
import { startPlace } from './startPlaces';

/** What the games need from everything around them. */
export interface MatchWorld {
  readonly me: number;
  /** Everybody, also this player. */
  readonly contenders: Contender[];
  nameOf(id: number): string;
  stateOf(id: number): (Point & { y: number } & Pick<CarState, 'paused'>) | undefined;
  /** Every police car that is after this player, also those of the computer. */
  police(): Point[];
  /** Out of every menu, job, plane and chase, and to this place. With `flying` into a plane that waits there in the air. */
  gather(place: Stand, flying: boolean): void;
  /** Shows a question with two answers, or takes it away when it is too late for one. */
  ask(question?: Question): void;
  /** Police cars of the computer come after this player, or drive home. */
  help(cars: number, headStart: number): void;
}
export interface Question {
  title: string;
  text: string;
  answer(plays: boolean): void;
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
  /** The game about which this player is asked now. */
  private asked = 0;
  private helped = false;
  /** Everybody has heard that somebody needs only one more hit. */
  private warned = false;

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
    private readonly jobs: JobDirector,
    private readonly world: MatchWorld,
    private readonly answer: (plays: boolean, about: number) => void = () => {},
  ) {}

  /** This player takes part. */
  get playing(): boolean {
    const { state } = this;
    return !!state && state.phase !== 'ended' && state.phase !== 'ask' && state.players.includes(this.world.me);
  }
  private get isRobber() {
    return this.state?.game === 'cops' && this.state.robber === this.world.me;
  }
  /** Nobody drives off before the start, and the police let the robber go first. */
  get holds(): boolean {
    const { state } = this;
    if (!state || !this.playing) return false;
    if (state.phase === 'ready') return true;
    return (
      state.phase === 'run' &&
      state.game === 'cops' &&
      !this.isRobber &&
      state.total - state.clock < readRules(state.rules).headStart
    );
  }
  /** The police have a hand on the car already. */
  get held(): boolean {
    return this.playing && this.isRobber && this.state!.held > 0.15;
  }
  /** A hit with paint on this player counts. During a game that is only between those who play: whoever said no is no easy point. */
  paintCounts(id: number): boolean {
    const { state } = this;
    if (state?.game !== 'paint' || state.phase === 'ended' || state.phase === 'ask') return true;
    return state.phase === 'run' && state.players.includes(this.world.me) && state.players.includes(id);
  }
  badgeOf(id: number): string {
    const { state } = this;
    if (!state || state.phase === 'ended' || state.phase === 'ask' || !state.players.includes(id)) return '';
    // Otherwise nobody finds a small plane in a large sky.
    if (state.game === 'paint') return '🎯';
    if (state.game === 'ball') return TEAMS[teamOf(state.players, id) ?? 0].icon;
    if (state.game !== 'cops') return '';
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
    if (state.game === 'race' && !COURSES.some((c) => c.id === state.course)) return;
    // There is no airport on maps of real places.
    if ((state.game === 'paint' || state.game === 'ball') && !HONK_CITY) return;
    // Somebody comes in when a game is over already.
    if (state.phase === 'ended' && !before) return;
    this.state = state;
    this.askWhether(state);
    this.callHelpers(state);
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
      if (place) this.world.gather(place, state.game === 'paint');
      this.announce(state);
    } else if (state.phase === 'run' && this.running !== round) {
      this.running = round;
      this.go(state);
    } else if (state.phase === 'over' && this.told !== round) {
      this.told = round;
      this.tell(state);
    }
  }
  /** Somebody would like to play. The question goes away with its answer, or when it is decided without this player. */
  private askWhether({ id, phase, asker, yes, players, game, course, rules }: MatchState) {
    const { me } = this.world,
      open = phase === 'ask' && players.includes(me) && !yes.includes(me);
    if (!open) {
      if (this.asked) this.world.ask();
      this.asked = 0;
      return;
    }
    if (this.asked === id) return;
    this.asked = id;
    const race = COURSES.find((c) => c.id === course)?.name;
    this.game.sound.pop();
    this.world.ask({
      title: `${this.nameOf(asker)} asks: do you play ${{ race: 'along', cops: 'cops and robbers', paint: 'with paint', ball: 'ball in the stadium' }[game]}?`,
      text: {
        race: `🏁 A race: ${race}`,
        cops: rulesText(readRules(rules)),
        ball: `⚽ Two teams, two goals${rules[1] ? ', and the computer fills up' : ''}. The first team with ${ballGoal(rules)} goals wins.`,
        paint: `🎨 Everybody in a plane. The first one with ${goalOf(rules)} hits wins.`,
      }[game],
      answer: (plays) => this.answer(plays, id),
    });
  }
  /** The robber brings the police of the computer along: they need to know every moment where that car is. */
  private callHelpers(state: MatchState) {
    const { helpers, headStart } = readRules(state.rules),
      needed = state.game === 'cops' && this.playing && state.phase === 'run' && this.isRobber && helpers > 0;
    if (needed === this.helped) return;
    this.helped = needed;
    this.world.help(needed ? helpers : 0, headStart);
  }
  /** The room is closed. */
  clear() {
    const before = this.state;
    this.state = undefined;
    if (this.asked) this.world.ask();
    if (this.helped) this.world.help(0, 0);
    this.asked = 0;
    this.helped = false;
    // The next room counts its games from the beginning again.
    this.gathered = this.told = this.running = '';
    if (before) this.finish();
  }
  private finish(before?: MatchState) {
    this.endJob();
    if (before?.phase === 'ask' && before.asker === this.world.me && this.state?.result === 'nobody')
      this.game.hud.toast('🙈 Nobody wants to play right now', '', true, 4);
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

  private announce(state: MatchState) {
    const { game, course, rules } = state,
      { hud } = this.game;
    if (game === 'ball') {
      const team = TEAMS[teamOf(state.players, this.world.me) ?? 0];
      // Later rounds are only the next kick-off.
      if (!state.round)
        hud.toast(
          `${team.icon} You play for ${team.name}!`,
          `Push the ball into the ${team.icon === '🔴' ? 'blue' : 'red'} goal. ${ballGoal(rules)} goals win.`,
          true,
          4,
        );
      return;
    }
    if (game === 'paint') {
      hud.toast('🎨 Make them painty!', `The first one with ${goalOf(rules)} hits wins.`, true, 4);
      return;
    }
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
    this.warned = false;
    if (state.game === 'paint' || state.game === 'ball') return;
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
    if (state.game === 'ball') {
      const winner = ballWinner(state),
        mine = winner !== undefined && winner === teamOf(state.players, this.world.me);
      hud.toast(
        mine
          ? `🏆 You have won!${more}`
          : winner === undefined
            ? '🤝 Nobody has won'
            : `⚽ ${TEAMS[winner].name} has won!`,
        this.goals(state),
        true,
        8,
      );
      return;
    }
    if (state.game === 'paint') {
      const winner = paintWinner(state);
      hud.toast(
        winner === undefined
          ? '🎨 Nobody has hit anybody!'
          : paintPlace(state, this.world.me) === 1
            ? `🏆 You have won!${more}`
            : `🎨 ${this.nameOf(winner)} has won!`,
        this.score(state),
        true,
        8,
      );
      return;
    }
    if (state.game === 'race') {
      const place = placeOf(state, this.world.me);
      hud.toast(
        place === 1
          ? `🏆 You have won!${more}`
          : place
            ? `🏁 You are ${placeText(place)}!${more}`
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
  private ranking(state: MatchState) {
    return state.list
      .map(([who, seconds]) => `${placeOf(state, who)}. ${this.nameOf(who)} ${clockText(seconds)}`)
      .join(' · ');
  }

  /** "You 7 · The Red Bean 4" */
  private score({ list }: MatchState) {
    return list.map(([who, hits]) => `${this.nameOf(who)} ${hits}`).join(' · ');
  }
  /** "🔴 2 : 1 🔵" */
  private goals({ score: [a = 0, b = 0] }: MatchState) {
    return `${TEAMS[0].icon} ${a} : ${b} ${TEAMS[1].icon}`;
  }
  private showBall(state: MatchState) {
    const team = TEAMS[teamOf(state.players, this.world.me) ?? 0];
    this.game.hud.showJob(
      `⚽ ${this.goals(state)}`,
      `You are ${team.icon} ${team.name} · ${ballGoal(state.rules)} goals win`,
    );
  }
  private showPaint(state: MatchState) {
    const goal = goalOf(state.rules),
      [[first, most] = [-1, 0]] = state.list,
      mine = state.list.find(([who]) => who === this.world.me)?.[1] ?? 0;
    this.game.hud.showJob(`🎨 ${mine} of ${goal} hits`, this.score(state) || 'Shoot the others!', {
      time: mine / goal,
    });
    if (most !== goal - 1 || this.warned) return;
    this.warned = true;
    this.game.sound.tick();
    this.game.hud.toast(
      `🎯 One more, and ${first === this.world.me ? 'you have' : `${this.nameOf(first)} has`} won!`,
      '',
      true,
      3,
    );
  }
  /** In every frame, after the jobs have written what they have to say. */
  update() {
    const { state, jobs } = this,
      { hud, sound } = this.game;
    if (state?.phase === 'ask' && state.asker === this.world.me)
      hud.showJob(
        '🙋 You have asked the others',
        `${state.yes.length - 1} of ${state.players.length - 1} said yes · ${Math.ceil(state.clock)}`,
      );
    if (!state || !this.playing) return;
    if (state.phase === 'ready') {
      const left = Math.ceil(state.clock);
      if (left !== this.count && left <= 3 && left > 0) sound.tick();
      this.count = left;
      const icon = { race: '🏁', paint: '🎨', ball: '⚽', cops: this.isRobber ? '🦝' : '🚓' }[state.game];
      hud.showJob(`${icon} Start in ${left}`, state.game === 'ball' ? this.goals(state) : 'Ready …');
    } else if (state.phase === 'over') {
      if (jobs.destination === this.target) jobs.destination = undefined;
      hud.showJob(
        { cops: '🚨 Cops and robbers', race: '🏁 Finished!', paint: '🎨 Finished!', ball: '⚽ Finished!' }[state.game],
        'Wait a moment …',
      );
    } else if (state.game === 'ball') this.showBall(state);
    else if (state.game === 'paint') this.showPaint(state);
    else if (state.game === 'race') this.showRace(state);
    else if (this.isRobber) this.showGetAway(state);
    else this.showChase(state);
  }
  private showRace(state: MatchState) {
    const { job } = this,
      { hud } = this.game,
      { me } = this.world,
      place = placeOf(state, me) ?? standings(state, this.world.contenders).indexOf(me) + 1,
      where = `${placeText(place)} of ${racers(state).length}`;
    if (!job || job.done) hud.showJob(`🏁 Finished: ${where}`, 'The others are still on their way.');
    else hud.showJob(`🏁 ${where}`, `Gate ${job.index + 1} of ${job.stops.length} · ${clockText(state.clock)}`);
  }
  private showGetAway({ clock, total, held }: MatchState) {
    this.game.hud.showJob(
      `🦝 Get away! ${clockText(Math.ceil(clock))}`,
      held > 0.1 ? 'They have you! Drive!' : 'Stay away from everybody with a blue light.',
      { time: clock / total },
    );
    warn(this.game, this.player.physics, held, this.world.police());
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
      { time: clock / total },
    );
    // The police see on the road how nearly they have it.
    this.game.effects.chase.show(at, held, [], this.game.time);
  }
}
