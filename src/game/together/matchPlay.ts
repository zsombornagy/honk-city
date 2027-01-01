import { clockText } from '../../core/text';
import type { CarState, MatchState } from '../../link/messages';
import { TEAMS, teamOf } from '../../rules/ball';
import type { Job } from '../../rules/jobs';
import { COURSES, jobById } from '../../rules/jobs';
import { goalOf } from '../../rules/paint';
import { AREA, HEAD_START, HONK_EVERY, hideSeconds, hiding, SEEK, seeks, tagMinutes } from '../../rules/tag';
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
import { HONK_CITY, NETWORK, type Point, type Stand } from '../../world/plan';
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
  /** The horn of this car, also when nobody presses it. */
  honk(): void;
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
  /** Who was "it" at the last look, how many were found, and seconds until a hidden car honks. */
  private wasIt = -1;
  private found = 0;
  private honks = HONK_EVERY;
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
    if (state.phase === 'run' && this.isIt)
      return hiding(state) || (state.game === 'tag' && state.total - state.clock < HEAD_START);
    return (
      state.phase === 'run' &&
      state.game === 'cops' &&
      !this.isRobber &&
      state.total - state.clock < readRules(state.rules).headStart
    );
  }
  /** "It" in tag, or the first one who seeks. */
  private get isIt() {
    const { state } = this;
    return (state?.game === 'tag' || state?.game === 'hide') && state.robber === this.world.me;
  }
  /** In hide and seek: this player looks for the other one and may not see on the map or over the roofs where that is. */
  hides(id: number): boolean {
    const { state } = this;
    if (state?.game !== 'hide' || state.phase !== 'run' || !this.playing || !seeks(state, this.world.me)) return false;
    if (!state.players.includes(id) || seeks(state, id)) return false;
    const at = this.world.stateOf(id);
    return !!at && !this.tooFar(at);
  }
  private tooFar({ x, z }: Point): boolean {
    const edge = this.state && NETWORK.edges[this.state.place];
    if (!edge) return false;
    const middle = NETWORK.along(edge, edge.length / 2);
    return Math.hypot(x - middle.x, z - middle.z) > AREA;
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
    if (state.game === 'ball') return TEAMS[teamOf(state.teams, id) ?? 0].icon;
    if (state.game === 'tag') return id === state.robber ? '😈' : '🙂';
    if (state.game === 'hide') return seeks(state, id) ? '👀' : '';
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
      this.undress(state.game === 'race' && state.rules[0] === 1);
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
      title: `${this.nameOf(asker)} asks: do you play ${{ race: 'along', cops: 'cops and robbers', paint: 'with paint', ball: 'ball in the stadium', tag: 'tag', hide: 'hide and seek' }[game]}?`,
      text: {
        race: `🏁 A race: ${race}${rules[0] ? ', all cars as they came' : ''}`,
        cops: rulesText(readRules(rules)),
        tag: `😈 ${tagMinutes(rules)} minutes. Whoever is "it" has to touch somebody. Who was it for the shortest time wins.`,
        hide: `🙈 ${hideSeconds(rules)} seconds to hide. Whoever is found helps to seek.`,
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
    this.game.hud.curtain('');
    this.undress(false);
    this.endJob();
    if (before?.phase === 'ask' && before.asker === this.world.me && this.state?.result === 'nobody')
      this.game.hud.toast('🙈 Nobody wants to play right now', '', true, 4);
    if (this.jobs.destination === this.target) this.jobs.destination = undefined;
    const [best] = before?.game === 'cops' ? before.list : [];
    if (before && best && before.list.length > 1)
      this.game.hud.toast(`🏆 ${this.nameOf(best[0])} got away the longest: ${clockText(best[1])}`, '', true, 6);
    this.state = undefined;
  }
  /** Out with all parts for a fair race, and back in afterwards. */
  private undress(plain: boolean) {
    if (!!this.player.plain === plain) return;
    this.player.plain = plain;
    this.player.change();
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
      const team = TEAMS[teamOf(state.teams, this.world.me) ?? 0];
      // Later rounds are only the next kick-off.
      if (!state.round)
        hud.toast(
          `${team.icon} You play for ${team.name}!`,
          `Push the ball into the ${team.icon === '🔴' ? 'blue' : 'red'} goal. ${ballGoal(rules)} goals win. The horn makes you jump!`,
          true,
          4,
        );
      return;
    }
    if (game === 'tag') {
      hud.toast(
        this.isIt ? '😈 You are "it"!' : `😈 The ${this.robberName} is "it"!`,
        this.isIt ? 'Touch somebody, and then they are.' : 'Do not let them touch you.',
        true,
        4,
      );
      return;
    }
    if (game === 'hide') {
      hud.toast(
        this.isIt ? '👀 You seek!' : '🙈 Hide!',
        this.isIt
          ? 'First everybody hides, and you see nothing.'
          : `The ${this.robberName} looks for you. Not too far away!`,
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
    this.wasIt = state.robber;
    this.honks = HONK_EVERY;
    if (state.game !== 'race' && state.game !== 'cops') return;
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
    if (state.game === 'tag') {
      const first = state.list[0]?.[0],
        mine = placeOf(state, this.world.me) === 1;
      hud.toast(
        mine ? `🏆 You have won!${more}` : `😈 ${this.nameOf(first ?? -1)} has won!`,
        this.ranking(state),
        true,
        8,
      );
      return;
    }
    if (state.game === 'hide') {
      const away = state.result === 'away';
      hud.toast(
        away && !seeks(state, this.world.me)
          ? `🏆 Nobody has found you!${more}`
          : away
            ? '🙈 Not everybody was found!'
            : '👀 Everybody is found!',
        state.list.map(([who, seconds]) => `${this.nameOf(who)} ${clockText(seconds)}`).join(' · '),
        true,
        6,
      );
      return;
    }
    if (state.game === 'ball') {
      const winner = ballWinner(state),
        mine = winner !== undefined && winner === teamOf(state.teams, this.world.me);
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
      .map(([who, seconds]) => `${placeOf(state, who)}. ${this.nameOf(who)} ${clockText(Math.round(seconds))}`)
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
    const team = TEAMS[teamOf(state.teams, this.world.me) ?? 0];
    this.game.hud.showJob(
      `⚽ ${this.goals(state)}`,
      `You are ${team.icon} ${team.name} · ${ballGoal(state.rules)} goals win`,
    );
  }
  private showTag(state: MatchState) {
    const { hud, sound } = this.game,
      mine = state.list.find(([who]) => who === this.world.me)?.[1] ?? 0;
    if (this.wasIt !== state.robber) {
      this.wasIt = state.robber;
      sound.boing();
      hud.toast(this.isIt ? '😈 Now you are "it"!' : `😈 Now the ${this.robberName} is "it"!`, '', this.isIt, 2);
    }
    hud.showJob(
      `${this.isIt ? '😈 You are "it"!' : `🏃 Run from the ${this.robberName}!`} ${clockText(Math.ceil(state.clock))}`,
      this.isIt && state.held > 0
        ? 'You may touch somebody in a moment.'
        : `You were "it" for ${clockText(Math.round(mine))}`,
      { time: state.clock / state.total },
    );
  }
  private showHide(state: MatchState, dt: number) {
    const { hud, sound } = this.game,
      { me } = this.world,
      car = this.player.physics,
      early = hiding(state),
      hidden = state.players.filter((id) => !seeks(state, id)),
      far = (ids: number[]) =>
        Math.min(
          Infinity,
          ...ids
            .filter((id) => id !== me)
            .map((id) => {
              const at = this.world.stateOf(id);
              return at ? Math.hypot(at.x - car.x, at.z - car.z) : Infinity;
            }),
        ),
      left = clockText(Math.ceil(early ? state.clock - SEEK : state.clock));
    if (this.found < state.found.length) {
      sound.pop();
      const who = state.found[state.found.length - 1];
      hud.toast(who === me ? '👀 Found! Now you seek as well.' : `👀 ${this.nameOf(who)} was found!`, '', true, 3);
    }
    this.found = state.found.length;
    if (early) {
      const seconds = Math.ceil(state.clock - SEEK);
      if (seconds !== this.count && seconds <= 5) sound.tick();
      this.count = seconds;
    }
    if (seeks(state, me)) {
      const metres = far(hidden);
      hud.showJob(
        early ? `🙈 They hide … ${left}` : `👀 ${hidden.length} still hidden · ${left}`,
        early ? 'No peeking!' : metres < 35 ? '🔥 Very hot!' : metres < 90 ? '🌤️ Warm' : '❄️ Cold. Listen for a horn!',
        { time: early ? (state.clock - SEEK) / (state.total - SEEK) : state.clock / SEEK },
      );
      return;
    }
    hud.showJob(
      `${early ? '🙈 Hide!' : '🤫 Still hidden ·'} ${left}`,
      this.tooFar(car)
        ? '🗺️ Too far away! Everybody can see you on the map.'
        : !early && far(state.players.filter((id) => seeks(state, id))) < 50
          ? 'Somebody is near …'
          : 'Off the road, behind a house, in the forest',
      { time: early ? (state.clock - SEEK) / (state.total - SEEK) : state.clock / SEEK },
    );
    if (early) return;
    this.honks -= dt;
    if (this.honks > 0) return;
    this.honks = HONK_EVERY;
    this.world.honk();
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
  update(dt = 0) {
    const { state, jobs } = this,
      { hud, sound } = this.game;
    if (state?.phase === 'ask' && state.asker === this.world.me)
      hud.showJob(
        '🙋 You have asked the others',
        `${state.yes.length - 1} of ${state.players.length - 1} said yes · ${Math.ceil(state.clock)}`,
      );
    hud.curtain(state && this.isIt && hiding(state) ? `🙈 ${Math.ceil(state.clock - SEEK)}` : '');
    if (!state || !this.playing) return;
    if (state.phase === 'ready') {
      this.found = 0;
      const left = Math.ceil(state.clock);
      if (left !== this.count && left <= 3 && left > 0) sound.tick();
      this.count = left;
      const icon = { race: '🏁', paint: '🎨', ball: '⚽', tag: '😈', hide: '🙈', cops: this.isRobber ? '🦝' : '🚓' }[
        state.game
      ];
      hud.showJob(`${icon} Start in ${left}`, state.game === 'ball' ? this.goals(state) : 'Ready …');
    } else if (state.phase === 'over') {
      if (jobs.destination === this.target) jobs.destination = undefined;
      hud.showJob(
        {
          cops: '🚨 Cops and robbers',
          race: '🏁 Finished!',
          paint: '🎨 Finished!',
          ball: '⚽ Finished!',
          tag: '😈 Finished!',
          hide: '🙈 Hide and seek',
        }[state.game],
        'Wait a moment …',
      );
    } else if (state.game === 'ball') this.showBall(state);
    else if (state.game === 'tag') this.showTag(state);
    else if (state.game === 'hide') this.showHide(state, dt);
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
