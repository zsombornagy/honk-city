import type { CarInput } from '../../core/controls';
import { Rhythm } from '../../core/rhythm';
import { Lobby } from '../../link/lobby';
import type { GameMessage, MatchState, WishMessage } from '../../link/messages';
import type { Room, Wire } from '../../link/room';
import { GAME_KINDS, GAMES, type GameKind, readChoices } from '../../rules/games';
import type { Contender } from '../../rules/games/game';
import { Referee } from '../../rules/referee';
import { VERSION } from '../../rules/releases';
import type { GamesView } from '../../ui/gameScreens';
import type { MapPin } from '../../ui/mapPins';
import { type TogetherView, troubleText } from '../../ui/togetherScreens';
import type { CarSpec } from '../../vehicles/catalog';
import type { CountryTraffic } from '../../world/countryTraffic';
import { ALONE, type Company } from '../../world/driver';
import type { MovingBody } from '../../world/motion';
import { type CarOnRails, HONK_CITY, type Point, type Stand } from '../../world/plan';
import type { Traffic } from '../../world/traffic';
import type { GameContext } from '../context';
import type { JobDirector } from '../jobDirector';
import { type Paintable, PaintGun } from '../paintGun';
import type { PlayerCar } from '../playerCar';
import type { PoliceSystem } from '../policeSystem';
import type { StadiumBall } from '../stadiumBall';
import type { TrainTrips } from '../trainTrips';
import { Beacon } from './beacon';
import { BotCars } from './botCars';
import { Bumps } from './bumps';
import { bumperOf } from './contact';
import { MatchPlay, type MatchWorld, type Question } from './matchPlay';
import { OthersPolice, policeNews } from './othersPolice';
import { OwnCar } from './ownCar';
import { Players } from './players';
import { SharedWorld } from './sharedWorld';
import { pickStreet } from './startPlaces';

/** Milliseconds between two looks at the clock, also while a menu is open. */
const BEAT = 100;
/**
 * Seconds between two messages about the own car. Every picture on a screen with 60 pictures a second. On a faster screen some are
 * left out, because nobody else could show them.
 */
const CAR_EVERY = 1 / 90;
/** Seconds between two messages of somebody who has a break, and about the own police. */
const RESTING_EVERY = 0.25,
  POLICE_EVERY = 0.05;
/** Without a picture for so many seconds this computer is stuck. For the others that is a break: somebody else has to lead. */
const STUCK = 1;
/** People, cones and trees only mind the others when they are so near that one can see it, in metres. */
const NEAR = 170;

/** The parts of the game that change when somebody else is there. */
export interface TogetherParts {
  readonly player: PlayerCar;
  readonly jobs: JobDirector;
  readonly police: PoliceSystem;
  readonly traffic: Traffic;
  readonly countryTraffic: CountryTraffic;
  readonly train?: TrainTrips;
  /** The world moves on this computer, perhaps behind a menu. */
  readonly running: boolean;
  gather(place: Stand, flying: boolean): void;
  /** The paint gun of this player. */
  readonly paint: PaintGun;
  /** The ball in the stadium. */
  readonly ball: Pick<StadiumBall, 'receive' | 'goals' | 'state' | 'meet'>;
  /** Asks this player something, or takes the question away. */
  ask(question?: Question): void;
  /** Back into the car. */
  leaveRide(): void;
  /** People who see a car that honks. */
  cheer(x: number, z: number): void;
}
interface LitCar extends Point {
  y: number;
  yaw: number;
  spec: CarSpec;
  /** With a blue light. */
  beacon: boolean;
}

/**
 * Several computers play in one world. This class only connects: what comes in goes to the part that knows about it, and what the parts
 * have to say goes out. The rest of the game asks here, and without a room every answer is "nobody". See docs/together.md.
 */
export class Together implements TogetherView, GamesView {
  readonly match: MatchPlay;
  private readonly lobby = new Lobby(VERSION, () => this.now);
  private readonly players: Players;
  private readonly own: OwnCar;
  private readonly bumps: Bumps;
  private readonly world: SharedWorld;
  private readonly squads: OthersPolice;
  readonly bots: BotCars;
  private readonly beacon = new Beacon();
  /** On the computer that has opened the room, and for a game alone. */
  private referee?: Referee;
  private readonly rhythm = {
    car: new Rhythm(CAR_EVERY),
    resting: new Rhythm(RESTING_EVERY),
    police: new Rhythm(POLICE_EVERY),
  };
  private timer = 0;
  private lastBeat = 0;
  private lastFrame = 0;
  /** What the menu has shown last. */
  private shown = '';
  onChange: () => void = () => {};

  constructor(
    private readonly game: GameContext,
    private readonly parts: TogetherParts,
  ) {
    const { player, jobs } = parts,
      { lobby } = this,
      together = this;
    this.players = new Players(game, player, {
      get now() {
        return together.now;
      },
      get resting() {
        // A browser stops the pictures of a covered window, sometimes without saying so.
        return !parts.running || together.now - together.lastFrame > STUCK;
      },
    });
    this.own = new OwnCar(game, player);
    this.bumps = new Bumps(player);
    this.world = new SharedWorld(parts);
    this.squads = new OthersPolice(game, player);
    this.bots = new BotCars(game, player);
    const world: MatchWorld = {
      get me() {
        return together.players.me;
      },
      get contenders() {
        return together.contenders;
      },
      nameOf: (id) => this.players.nameOf(id),
      stateOf: (id) => {
        const o = this.players.get(id);
        return o?.here ? { x: o.x, y: o.y, z: o.z, paused: o.paused } : undefined;
      },
      police: () => [
        ...this.players.here.filter(([, o]) => o.badge === '🚓').map(([, o]) => o),
        ...parts.police.police.cars.filter((c) => c.visible),
      ],
      gather: (place, flying) => parts.gather(place, flying),
      ask: (question) => parts.ask(question),
      honk: () => {
        game.sound.horn(game.save.horn, 0.6);
        this.honked();
      },
      help: (wanted) =>
        wanted ? parts.police.police.help(wanted.cars, wanted.headStart, wanted) : parts.police.police.sendHome(),
      get chase() {
        return parts.police.police;
      },
    };
    this.match = new MatchPlay(game, player, jobs, world, (plays, about) => this.reply(plays, about));
    lobby.onEnter = (room) => this.enter(room);
    lobby.onLeave = () => this.quit();
    lobby.onTrouble = (trouble) => game.hud.toast(`👋 ${troubleText(trouble)}`, '', false, 6);
    lobby.onChange = () => this.onChange();
    addEventListener('pagehide', () => lobby.leave());
  }

  // ---- What the rest of the game asks -----------------------------------------------------------

  private get now() {
    return performance.now() / 1000;
  }
  private get active() {
    return this.lobby.phase === 'open';
  }
  /** The time of day, if it is not the own one. */
  get hour(): number | undefined {
    return this.active ? this.world.hour : undefined;
  }
  /** Seconds that all players count together, or nothing when there is nobody else. */
  get seconds(): number | undefined {
    return this.active ? this.world.beat : undefined;
  }
  /** Which day it is, and whether time goes by. */
  get sky(): { hour: number; day: number; passes: boolean } | undefined {
    return this.active ? this.world : undefined;
  }
  /** For the traffic. */
  get company(): Company {
    const { players } = this;
    if (!players.count) return ALONE;
    return {
      others: players.driving.map(([, o]) => o.outline),
      around: players.here.map(([, o]) => o.outline),
      leads: this.world.leads,
    };
  }
  /** Cars of others so near that people and cones notice them. */
  get near(): MovingBody[] {
    return this.nearCars.map((o) => o.outline);
  }
  get nearCars() {
    const { x, z } = this.parts.player.physics;
    return this.players.driving.map(([, o]) => o).filter((o) => Math.hypot(o.x - x, o.z - z) < NEAR);
  }
  /** Police that chase somebody else. */
  get reckless() {
    return this.squads.cars;
  }
  /** Metres to the nearest siren that howls for somebody else. */
  get siren() {
    return this.squads.siren;
  }
  /** And helicopters. */
  get flyers() {
    return this.squads.flyers;
  }
  /** Those that may stand on the rails. */
  get onRails(): CarOnRails[] {
    return this.players.driving.map(([, { x, y, z, yaw, spec }]) => {
      const { length, width } = spec;
      return { x, y, z, yaw, length, width };
    });
  }
  get pins(): MapPin[] {
    return [
      ...this.players.here
        .filter(([id]) => !this.match.hides(id))
        .map(([, o]) => ({ x: o.x, z: o.z, icon: o.badge || (o.paused ? '⏸️' : '🙂') })),
      ...this.bots.cars.map(({ x, z, icon }) => ({ x, z, icon })),
    ].map((pin) => ({ ...pin, far: true, drives: true }));
  }
  /** Cars with lamps at night. */
  get lit(): LitCar[] {
    const lit = ({ spec, x, y, z, yaw }: Omit<LitCar, 'beacon'>, beacon: boolean) => ({ spec, x, y, z, yaw, beacon });
    return [
      ...this.players.driving.filter(([, o]) => !o.broken).map(([, o]) => lit(o, o.badge === '🚓')),
      ...this.squads.cars.map((c) => lit(c, true)),
    ];
  }
  /** The name of whoever sits in the train already. */
  get trainDriver(): string | undefined {
    const driver = this.players.trainDriver;
    return driver && this.players.nameOf(driver.id);
  }
  /** This player has chosen a time of day. It counts for everybody if it is the referee. */
  setDay(hour: number, passes: boolean) {
    const { room } = this.lobby;
    if (!room?.isReferee) return;
    this.world.choose(hour, passes);
    room.send(this.world.sky);
  }
  /** This computer drives the traffic, the train and the ball for everybody. Alone it always does. */
  get leads(): boolean {
    return !this.inCompany || this.world.leads;
  }
  /** Cars that can push the ball. */
  get kickers() {
    const { state } = this.match,
      // Whoever does not play may look on, but not help.
      kicks = (id: number) => state?.game !== 'ball' || state.phase === 'ask' || state.players.includes(id);
    return [
      ...this.players.driving
        .filter(([id]) => kicks(id))
        .map(([, o]) => ({ ...o.outline, vy: o.velocity.vy, mass: o.spec.mass })),
      ...this.bots.cars,
    ];
  }
  /** What one can paint in this room. Whoever has a menu open cannot fly away, so nobody hits them. */
  get paintable(): Paintable[] {
    return this.players.here.flatMap(([who, o]) =>
      o.thing && !o.paused
        ? [
            {
              target: { x: o.x, y: PaintGun.middle(o.y), z: o.z, r: o.driving ? 2.6 : 4.2, ...o.velocity },
              thing: o.thing,
              who,
              name: this.players.nameOf(who),
            },
          ]
        : [],
    );
  }
  /** Something about paint that everybody should know. */
  tell(message: GameMessage) {
    if (this.active && this.players.count) this.send(message);
  }
  honked() {
    this.own.honks++;
  }
  swam() {
    this.own.swims++;
  }

  // ---- Into the room and out of it --------------------------------------------------------------

  private enter(room: Room) {
    const { save, sound, hud } = this.game,
      { players, world } = this;
    // A game alone ends here.
    this.endAlone();
    players.me = room.me;
    this.parts.ball.meet();
    this.lastBeat = this.lastFrame = this.now;
    world.begin(save.hour, save.dayMode === 'passes', save.day, this.game.time);
    if (room.isReferee) {
      this.referee = new Referee(() => pickStreet());
      world.choose(save.hour, save.dayMode === 'passes');
      // Somebody may have been faster than the room.
      room.send(world.sky);
    } else sound.cheer();
    room.onMessage = (from, message) => this.read(from, message);
    room.onJoined = (who) => {
      this.meet(who);
      if (room.isReferee) room.send(world.sky);
      sound.pop();
      this.onChange();
    };
    room.onLeft = (who) => {
      hud.toast(`👋 The ${players.nameOf(who)} has left`);
      this.part(who);
      this.onChange();
    };
    for (const who of room.others) this.meet(who);
    this.lead();
    this.timer = window.setInterval(() => this.beat(), BEAT);
  }
  private meet(who: number) {
    this.players.add(who);
    this.world.prepare(this.players.count + 1);
  }
  private part(who: number) {
    const { gates = 0, points = 0 } = this.players.get(who)?.state ?? {};
    this.referee?.left(who, gates, points);
    this.players.remove(who);
    this.squads.forget(who);
    this.bumps.forget(who);
    this.lead();
  }
  /** Alone again. The world goes on from here. */
  private quit() {
    const { save } = this.game;
    clearInterval(this.timer);
    if (save.dayMode === 'passes') {
      save.hour = this.world.hour;
      save.day = this.world.day;
    }
    this.referee = undefined;
    this.match.clear();
    this.players.roster = [];
    for (const [who] of this.players.all) this.part(who);
    this.players.clear();
    this.world.end();
    this.beacon.put(undefined);
    this.bots.clear();
  }

  // ---- Messages ---------------------------------------------------------------------------------

  private send(message: GameMessage) {
    this.lobby.room?.send(message);
  }
  private read(from: number, message: GameMessage) {
    const { players, world, parts, now } = this;
    if (!players.get(from)) return;
    switch (message.kind) {
      case 'car':
        this.moved(from, message, now);
        break;
      case 'world':
        if (from === players.leader) world.receive(from, message);
        break;
      case 'sky':
        world.chosen(message);
        break;
      case 'police':
        this.squads.receive(from, message, now);
        break;
      case 'push':
        if (message.what === 'police') parts.police.police.cars[message.number]?.pushAside(message.slide);
        else if (message.what === 'bot' || message.what === 'roof')
          this.bots.pushed(message, this.match.fighting(from));
        else world.pushed(message);
        break;
      case 'hit':
        // Whoever has a menu open stands like a rock.
        if (!players.resting)
          this.bumps.receive(from, message, now, this.match.fighting(from) !== this.match.fighting(players.me));
        break;
      case 'bots':
        if (from === players.leader) this.bots.receive(from, message, now);
        break;
      case 'ball':
        if (from === players.leader) parts.ball.receive(from, message);
        break;
      case 'shots':
        parts.paint.seeShots(message);
        break;
      case 'splat':
        parts.paint.seeSplat(
          message,
          message.who === players.me,
          players.get(message.who)?.thing,
          players.nameOf(from),
        );
        break;
      case 'match':
        this.follow(message);
        break;
      case 'wish':
        this.grant(message, from);
    }
  }
  private moved(from: number, message: Extract<GameMessage, { kind: 'car' }>, now: number) {
    const { players } = this,
      car = players.get(from)!,
      { here, state } = car;
    // The horn of a police car asks for a road block.
    if (state && message.honks > state.honks && this.match.hunts(from)) this.parts.police.callBlock();
    car.receive(message, now);
    if (!here) this.game.hud.toast(`🙂 The ${players.nameOf(from)} is here!`, '', false, 4);
    this.lead();
  }
  /** Who drives the traffic and the train now? Asked again whenever that may have changed. */
  private lead() {
    const { players, world, parts } = this,
      { leader, me, trainDriver } = players;
    world.setLead(leader === undefined || leader === me, trainDriver);
    // Two have got in at the same moment.
    if (trainDriver && trainDriver.id < me && parts.train?.aboard) parts.leaveRide();
  }

  // ---- Every frame ------------------------------------------------------------------------------

  /** Before the start nobody can drive. */
  control(input: CarInput): CarInput {
    return this.match.holds ? { ...input, gas: 0, brake: 0, handbrake: true } : input;
  }
  /** Before anything else moves: where are the others now? */
  before(dt: number) {
    if (!this.active) return;
    const now = this.now;
    this.lastFrame = now;
    this.lead();
    this.world.update(dt);
    for (const [id, o] of this.players.all) {
      o.badge = this.match.badgeOf(id);
      o.update(dt, now, (x, z) => this.parts.cheer(x, z));
    }
    this.squads.update(dt, now);
  }
  /** After the own car, the traffic and the police have moved. */
  after(dt: number, braking: boolean) {
    if (!this.active) {
      if (this.referee) this.playAlone(dt);
      return;
    }
    const { now, players, world, rhythm } = this,
      { player, police } = this.parts;
    police.giveWay(this.near);
    for (const push of this.squads.bump(dt)) this.send(push);
    for (const hit of this.bumps.update(
      now,
      players.me,
      players.driving,
      this.match.fights ? (id) => this.match.fighting(id) : undefined,
    ))
      this.send(hit);
    for (const push of world.pushes(players.leader)) this.send(push);
    this.beacon.put(this.match.badgeOf(players.me) === '🚓' && !player.ride ? player.mesh : undefined);
    this.beacon.flash(this.game.time);
    this.match.update(dt);

    if (!players.count) {
      this.driveBots(dt, now);
      return;
    }
    if (rhythm.car.due(now)) this.sendCar(now, braking);
    this.driveBots(dt, now);
    const news = world.news(dt, now);
    if (news) this.send(news);
    if (police.police.anything && rhythm.police.due(now)) this.send(policeNews(police.police, now));
  }
  /** A game without a room: the referee looks whenever the world has moved on, so a break is a break for everybody. */
  private playAlone(dt: number) {
    this.lastFrame = this.now;
    this.judge(dt);
    this.match.update(dt);
    this.driveBots(dt, this.now);
    if (!this.match.state) this.endAlone();
  }
  private endAlone() {
    if (!this.referee) return;
    this.referee = undefined;
    this.match.clear();
    this.bots.clear();
  }
  /** The cars of the computer. What they do is up to the game. */
  private driveBots(dt: number, now: number) {
    const { players, bots, parts, match } = this,
      { state } = match;
    if (!state || !match.bots.length) return;
    const people = state.players.flatMap((id) => {
        const { physics: c, groundSpeed: speed, damage } = parts.player;
        if (id === players.me) return [{ id, x: c.x, z: c.z, vx: c.vx, vz: c.vz, speed, damage }];
        const o = players.get(id);
        return o ? [{ id, x: o.x, z: o.z, ...o.velocity, speed: o.speed, damage: o.state?.damage ?? 0 }] : [];
      }),
      news = bots.update(dt, now, {
        leads: this.leads,
        waits: state.phase === 'ready',
        fights: match.fights,
        others: players.driving.map(([, o]) => o.outline),
        think: (bot, all) => match.drive(bot, { ball: parts.ball.state, people, bots: all }),
      });
    if (news) this.send(news);
    for (const push of bots.bump(dt, players.leader, this.leads, match.fighting(players.me))) this.send(push);
  }
  private sendCar(now: number, braking: boolean) {
    const { resting } = this.players;
    this.send(
      this.own.state(now, { resting, braking }, this.world.trainRow, {
        ...this.match.progress,
        grabbed: this.grabbed,
        hits: this.parts.paint.hits,
        washes: this.parts.paint.washes,
      }),
    );
  }

  // ---- Also while a menu is open ----------------------------------------------------------------

  /** Police cars of the computer that have a hold of this car. */
  private get grabbed() {
    const { helpers, holding } = this.parts.police.police;
    return helpers ? holding : 0;
  }
  private beat() {
    const { now, players } = this,
      dt = Math.min(2, now - this.lastBeat);
    this.lastBeat = now;
    this.lobby.room?.listen();
    // That may have been the end of the room.
    if (!this.active) return;
    this.lead();
    if (players.resting && this.rhythm.resting.due(now)) this.sendCar(now, false);
    // With nobody else here a menu stops the world, and then the clock of a game has to wait as well. But whoever stops the game there wants to see that.
    this.judge(this.inCompany || !players.resting ? dt : 0);
    // Another name, a break, somebody who is here now: the menu is only drawn again when it would look different.
    const shown = JSON.stringify(this.view());
    if (shown !== this.shown) this.onChange();
    this.shown = shown;
  }
  private judge(dt: number) {
    const news = this.referee?.update(dt, this.now, this.contenders, this.players.coming, {
      goals: this.parts.ball.goals,
      bots: this.bots.fighters,
    });
    if (!news) return;
    this.send(news);
    this.follow(news);
  }
  private follow(state: MatchState) {
    const { match, players } = this;
    // Before, because the last message speaks of names as well.
    players.roster = state.cars;
    match.receive(state);
    // Not only with the next picture: the referee has to know them also when this computer paints none.
    this.bots.fill(match.bots, state.id);
    players.roster = match.state?.cars ?? [];
  }
  private get contenders(): Contender[] {
    const { players, own, now } = this,
      { player } = this.parts;
    return [
      {
        id: players.me,
        car: this.game.save.car,
        paint: player.paint,
        body: bumperOf(player.spec, player.physics),
        speed: player.groundSpeed,
        paused: players.resting,
        swims: own.swims,
        grabbed: this.grabbed,
        hits: this.parts.paint.hits,
        damage: player.damage,
        ...this.match.progress,
      },
      ...players.here.map(([id, o]) => o.contender(id, now)),
    ];
  }

  // ---- What the menu shows and does -------------------------------------------------------------

  view() {
    const { lobby, players, match } = this,
      { phase, trouble, code, room } = lobby,
      referee = room?.isReferee ?? false;
    return {
      phase,
      trouble,
      // Whoever is a guest has typed it already.
      code: phase === 'open' && !referee ? '' : code,
      referee,
      players: this.active
        ? [
            { icon: '🚗', name: players.nameOf(players.me), about: 'That is you.' },
            ...players.all.map(([id, o]) => ({
              icon: o.paused ? '⏸️' : '🙂',
              name: players.nameOf(id),
              about: !o.here ? 'Comes in …' : o.paused ? 'Has a break.' : 'Drives around.',
            })),
          ]
        : [],
      coming: players.coming,
      playing: match.state?.game,
      asking: match.state?.phase === 'ask',
    };
  }
  /** To the question of another player. */
  reply(plays: boolean, about = this.match.state?.id ?? 0) {
    this.wish({ kind: 'wish', wish: plays ? 'yes' : 'no', course: '', rules: [], without: [], about });
  }
  /** Somebody else is in the room: then a menu does not stop the world. */
  get inCompany() {
    return this.active && this.players.count > 0;
  }
  coursesOf(kind: GameKind) {
    return GAMES[kind].courses?.map(({ id, name }) => ({ id, name }));
  }
  open() {
    void this.lobby.open();
  }
  join(code: string) {
    void this.lobby.join(code);
  }
  leave() {
    this.lobby.leave();
  }
  readonly honkCity = HONK_CITY;
  /** Maps of real places never leave this computer. */
  readonly rooms = HONK_CITY;
  /** What this player has chosen last in each game. */
  readonly chosen = Object.fromEntries(
    GAME_KINDS.map((kind) => [kind, readChoices(GAMES[kind].choices, [])]),
  ) as GamesView['chosen'];
  get others() {
    const { players } = this;
    return this.active ? players.all.map(([id]) => ({ id, icon: '🙂', name: players.nameOf(id) })) : [];
  }
  get busy(): string | undefined {
    const phase = this.match.state?.phase;
    // A game would be a way out of it.
    if (this.parts.police.police.active && !this.match.playing) return 'First the chase has to end.';
    if (this.players.coming) return 'Somebody is just coming in …';
    if (phase === 'ask') return 'Wait until all have answered.';
    return phase && phase !== 'ended' ? 'There is a game already. The next one can begin after it.' : undefined;
  }
  /** Alone it begins at once. Otherwise the others are asked, except for some who just want to drive. */
  start(game: GameKind, course = '', without: number[] = []) {
    const { choices } = GAMES[game],
      alone = this.others.every(({ id }) => without.includes(id)),
      rules = this.chosen[game].map((v, i) => (alone && choices[i]?.onlyTogether ? choices[i].usual : v));
    if (this.busy) return;
    if (!this.active) {
      // Without a room there is nobody who could decide what happens, so that is done here. Every referee counts its games from the beginning, and the ball must not take this one for the last.
      this.referee = new Referee(() => pickStreet());
      this.parts.ball.meet();
    }
    this.wish({ kind: 'wish', wish: game, course, rules, without, about: 0 });
  }
  /** `about`: the number of the game that somebody wants to stop. */
  stop(about = this.match.state?.id ?? 0) {
    this.wish({ kind: 'wish', wish: 'stop', course: '', rules: [], without: [], about });
  }
  /** Anybody may choose a game. The referee starts it. */
  private wish(wish: WishMessage) {
    if (this.referee) this.grant(wish, this.players.me);
    else this.send(wish);
  }
  private grant(wish: WishMessage, from: number) {
    this.referee?.grant(wish, from, this.now);
  }

  // ---- For the tools ----------------------------------------------------------------------------

  /** A room without any network. Returns what lets somebody in. */
  host(): (wire: Wire) => void {
    const room = this.lobby.host();
    return (wire) => room.accept(wire);
  }
  /** Where the others are seen, and who drives the traffic. */
  inspect() {
    const { players, world, squads } = this;
    return {
      me: players.me,
      leads: world.leads,
      siren: squads.siren,
      others: players.all.map(([id, { x, y, z, yaw, name, paused, badge, state }]) => ({
        id,
        x,
        y,
        z,
        yaw,
        name,
        paused,
        badge,
        damage: state?.damage,
        ride: state?.ride,
      })),
      police: squads.cars.map(({ x, z }) => ({ x, z })),
    };
  }
}
