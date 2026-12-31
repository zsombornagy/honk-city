import type { CarInput } from '../../core/controls';
import type { CarState, GameMessage, MatchState, WishMessage } from '../../link/messages';
import { short } from '../../link/messages';
import { enterRoom, LinkError, type OpenedRoom, openRoom, type Trouble } from '../../link/peer';
import { MOST_PLAYERS, REFEREE, Room, type Wire } from '../../link/room';
import { COURSES } from '../../rules/jobs';
import { VERSION } from '../../rules/releases';
import { type Contender, Match } from '../../rules/together';
import type { MapPin } from '../../ui/hud';
import type { TogetherView } from '../../ui/togetherScreens';
import type { CarSpec } from '../../vehicles/catalog';
import type { CountryTraffic } from '../../world/countryTraffic';
import { ALONE, type Company } from '../../world/driver';
import type { MovingBody } from '../../world/motion';
import type { CarOnRails, Point, Stand } from '../../world/plan';
import type { Traffic } from '../../world/traffic';
import type { GameContext } from '../context';
import type { JobDirector } from '../jobDirector';
import type { PlayerCar } from '../playerCar';
import type { PoliceSystem } from '../policeSystem';
import type { TrainTrips } from '../trainTrips';
import { Beacon } from './beacon';
import { bumperOf, playersTouch } from './contact';
import { MatchPlay, pickStreet } from './matchPlay';
import { nameAmong, nameOf, OtherCar } from './otherCar';
import { OthersPolice } from './othersPolice';
import { SharedWorld } from './sharedWorld';

/** Milliseconds between two looks at the clock, also while a menu is open. */
const BEAT = 100;
/** Seconds between two messages of somebody who has a break, of the police, and of the referee. */
const STILL_HERE = 0.25,
  POLICE_EVERY = 0.05,
  MATCH_EVERY = 0.2;
/** Seconds until somebody gives up who knocks at a room and hears nothing. */
const WELCOME = 12;
/** Seconds between two bumps of the same two cars. */
const BUMP_PAUSE = 0.3;
/** People, cones and trees only mind the others when they are so near that one can see it, in metres. */
const NEAR = 170;

const SORRY: Record<Trouble | 'full' | 'version' | 'closed', string> = {
  nobody: 'There is no room with this number. Is it still open?',
  apart:
    'The two computers do not find each other. Both have to be in the same Wi-Fi. A Mac may ask whether the browser may look for devices in the local network: yes, please.',
  server: 'The helper on the internet that introduces the computers does not answer. Try again in a moment.',
  browser: 'This browser cannot connect to others. Chrome, Edge, Firefox and Safari can.',
  full: `This room is full. ${MOST_PLAYERS} can play together.`,
  version: 'The computers play different versions of the game. Load the page again on both.',
  closed: 'The room is closed.',
};

/** The parts of the game that change when somebody else is there. */
export interface TogetherParts {
  readonly player: PlayerCar;
  readonly jobs: JobDirector;
  readonly police: PoliceSystem;
  readonly traffic: Traffic;
  readonly countryTraffic: CountryTraffic;
  readonly train?: TrainTrips;
  /** No menu is open. */
  readonly playing: boolean;
  gather(place: Stand): void;
  /** Back into the car. */
  leaveRide(): void;
  /** People who see a car that honks. */
  cheer(x: number, z: number): void;
}

/** Several computers play in one world. Everything about the others comes in here, and what they have to know goes out. */
export class Together implements TogetherView {
  private room?: Room;
  /** A room that has not opened its door yet. */
  private pending?: Room;
  private opened?: OpenedRoom;
  private phase: 'alone' | 'busy' | 'open' = 'alone';
  private said = '';
  private timer = 0;
  private readonly others = new Map<number, OtherCar>();
  private readonly world: SharedWorld;
  private readonly squads: OthersPolice;
  readonly match: MatchPlay;
  /** Only on the computer of the referee. */
  private game_?: Match;
  private matches = 0;
  private readonly beacon = new Beacon();
  private honks = 0;
  private swims = 0;
  private sent = { still: 0, police: 0, match: 0, beat: 0, phase: '' };
  private readonly bumped = new Map<number, number>();
  /** Counts the attempts to get into a room, so that an answer that comes too late is not heard. */
  private attempt = 0;
  onChange: () => void = () => {};

  constructor(
    private readonly game: GameContext,
    private readonly parts: TogetherParts,
  ) {
    this.world = new SharedWorld(parts);
    this.squads = new OthersPolice(game, parts.player);
    this.squads.onPush = (to, number, slide) => this.send({ kind: 'push', to, what: 'police', number, slide });
    const together = this;
    this.match = new MatchPlay(game, parts.player, parts.jobs, {
      get me() {
        return together.me;
      },
      get contenders() {
        return together.contenders;
      },
      nameOf: (id) => this.nameOf(id),
      stateOf: (id) => {
        const o = this.others.get(id);
        return o?.here ? { x: o.x, z: o.z, paused: o.paused } : undefined;
      },
      gather: (place) => parts.gather(place),
    });
    addEventListener('pagehide', () => this.leave());
  }

  // ---- What the rest of the game asks -----------------------------------------------------------

  /** Connected, perhaps still alone in the room. */
  get active() {
    return this.phase === 'open';
  }
  private get now() {
    return performance.now() / 1000;
  }
  private get me() {
    return this.room?.me ?? REFEREE;
  }
  private get here(): OtherCar[] {
    return [...this.others.values()].filter((o) => o.here);
  }
  /** The time of day, if it is not the own one. */
  get hour(): number | undefined {
    return this.active ? this.world.hour : undefined;
  }
  /** For the traffic. */
  get company(): Company {
    if (!this.others.size) return ALONE;
    return {
      others: this.here.filter((o) => o.driving).map((o) => o.outline),
      around: this.here,
      leads: this.world.leads,
    };
  }
  /** Cars of others so near that people and cones notice them. */
  get near(): MovingBody[] {
    if (!this.others.size) return [];
    const { x, z } = this.parts.player.physics;
    return this.here.filter((o) => o.driving && Math.hypot(o.x - x, o.z - z) < NEAR).map((o) => o.outline);
  }
  /** Police that chase somebody else. */
  get reckless(): (Point & { y: number })[] {
    return this.squads.cars;
  }
  get siren() {
    return this.squads.siren;
  }
  /** Those that may stand on the rails. */
  get onRails(): CarOnRails[] {
    return this.here
      .filter((o) => o.driving)
      .map(({ x, y, z, yaw, spec: { length, width } }) => ({ x, y, z, yaw, length, width }));
  }
  get pins(): MapPin[] {
    return this.here.map((o) => ({ x: o.x, z: o.z, icon: o.badge || (o.paused ? '⏸️' : '🙂'), far: true }));
  }
  /** Cars with lamps at night. */
  get lit(): { spec: CarSpec; x: number; y: number; z: number; yaw: number; beacon: boolean }[] {
    const lit = (c: { spec: CarSpec; x: number; y: number; z: number; yaw: number }, beacon: boolean) => ({
      spec: c.spec,
      x: c.x,
      y: c.y,
      z: c.z,
      yaw: c.yaw,
      beacon,
    });
    return [
      ...this.here.filter((o) => o.driving && o.state!.damage < 1).map((o) => lit(o, o.badge === '🚓')),
      ...this.squads.cars.map((c) => lit(c, true)),
    ];
  }
  /** Who sits in the train already. */
  get trainDriver(): string | undefined {
    return this.driver && this.nameOf(this.idOf(this.driver));
  }
  private get driver(): OtherCar | undefined {
    return (
      this.here.find((o) => o.state!.ride === 'train' && !o.paused) ?? this.here.find((o) => o.state!.ride === 'train')
    );
  }
  /** Somebody else has chosen another time of day, and it is the time of everybody. */
  setDay(hour: number, passes: boolean) {
    if (!this.room?.isReferee) return;
    this.world.choose(hour, passes);
    this.send(this.world.sky);
  }
  honked() {
    this.honks++;
  }
  swam() {
    this.swims++;
  }

  // ---- Who is in the room -----------------------------------------------------------------------

  async open() {
    const attempt = this.busy('Opening a room …');
    try {
      // Somebody may knock before the room is ready.
      const early: Wire[] = [],
        opened = await openRoom((wire) => {
          if (this.room) this.room.accept(wire);
          else early.push(wire);
        });
      if (attempt !== this.attempt) {
        opened.close();
        return;
      }
      this.opened = opened;
      this.enter(new Room(VERSION, () => this.now));
      for (const wire of early) this.room!.accept(wire);
      this.changed('');
    } catch (e) {
      if (attempt === this.attempt) this.fail(e);
    }
  }
  /** A room without any network, for the tools. Returns what lets somebody in. */
  host(): (wire: Wire) => void {
    if (!this.active) this.enter(new Room(VERSION, () => this.now));
    return (wire) => this.room?.accept(wire);
  }
  async join(code: string) {
    const attempt = this.busy(`Looking for room ${code} …`);
    try {
      const wire = await enterRoom(code);
      if (attempt !== this.attempt) {
        wire.close();
        return;
      }
      const room = new Room(VERSION, () => this.now, wire),
        patience = setTimeout(() => {
          if (this.pending === room) this.fail(new LinkError('apart'));
        }, WELCOME * 1000);
      // Until it is let in, *Stop* has to find it here.
      this.pending = room;
      room.onOpen = () => {
        clearTimeout(patience);
        this.pending = undefined;
        this.enter(room);
        this.changed('');
        this.game.sound.cheer();
      };
      room.onEnd = (why) => {
        clearTimeout(patience);
        this.pending = undefined;
        this.quit();
        this.changed(SORRY[why]);
        this.game.hud.toast(`👋 ${SORRY[why]}`, '', false, 6);
      };
    } catch (e) {
      if (attempt === this.attempt) this.fail(e);
    }
  }
  leave() {
    this.room?.leave();
    this.quit();
    this.changed('');
  }
  private busy(text: string) {
    this.leave();
    this.phase = 'busy';
    this.changed(text);
    return ++this.attempt;
  }
  private fail(e: unknown) {
    this.quit();
    this.changed(SORRY[e instanceof LinkError ? e.trouble : 'server']);
  }
  private changed(said = this.said) {
    this.said = said;
    this.onChange();
  }
  private enter(room: Room) {
    this.room = room;
    this.phase = 'open';
    const { save } = this.game;
    this.world.begin(save.hour, save.dayMode === 'passes');
    if (room.isReferee) this.world.choose(save.hour, save.dayMode === 'passes');
    // Bumps from before are nobody's business.
    const { traffic, countryTraffic } = this.parts;
    for (const car of [...traffic.cars, ...countryTraffic.everyCar]) car.takePush();
    room.onMessage = (from, message) => this.read(from, message);
    room.onJoined = (who) => {
      this.meet(who);
      if (room.isReferee) this.send(this.world.sky);
      this.game.sound.pop();
      this.changed();
    };
    room.onLeft = (who) => {
      const name = this.nameOf(who);
      this.part(who);
      this.game.hud.toast(`👋 The ${name} has left`);
      this.changed();
    };
    for (const who of room.others) this.meet(who);
    this.lead();
    this.timer = window.setInterval(() => this.beat(), BEAT);
  }
  private meet(who: number) {
    this.part(who);
    this.others.set(who, new OtherCar(this.game));
    this.world.prepare(this.others.size + 1);
  }
  private part(who: number) {
    this.others.get(who)?.dispose();
    this.others.delete(who);
    this.squads.forget(who);
    this.bumped.delete(who);
    this.lead();
  }
  /** Alone again. The world goes on from here. */
  private quit() {
    clearInterval(this.timer);
    this.attempt++;
    this.pending?.leave();
    this.pending = undefined;
    if (this.phase === 'open' && this.game.save.dayMode === 'passes') this.game.save.hour = this.world.hour;
    this.phase = 'alone';
    this.game_ = undefined;
    this.match.clear();
    for (const who of [...this.others.keys()]) this.part(who);
    this.squads.clear();
    this.opened?.close();
    this.opened = this.room = undefined;
    this.world.leads = true;
    this.world.driven = false;
    this.parts.train?.setElsewhere(false);
    this.beacon.put(undefined);
  }
  private nameOf(id: number): string {
    const { save } = this.game,
      { player } = this.parts,
      all = [this.me, ...this.others.keys()].sort((a, b) => a - b),
      names = all.map((i) => (i === this.me ? nameOf(save.car, player.paint) : this.others.get(i)!.name));
    return all.includes(id) ? nameAmong(names, all.indexOf(id)) : 'Somebody';
  }

  // ---- Messages ---------------------------------------------------------------------------------

  private send(message: GameMessage) {
    this.room?.send(message);
  }
  private read(from: number, message: GameMessage) {
    const other = this.others.get(from),
      { now } = this;
    if (!other) return;
    switch (message.kind) {
      case 'car': {
        const { here, name, paused } = other;
        other.receive(message, now);
        if (!here) this.game.hud.toast(`🙂 The ${this.nameOf(from)} is here!`, '', false, 4);
        if (!here || name !== other.name || paused !== other.paused) this.changed();
        this.lead();
        if (other === this.driver && !this.parts.train?.aboard) this.world.moveTrain(message.train);
        break;
      }
      case 'world':
        if (from === this.leader) this.world.receive(from, message);
        break;
      case 'sky':
        this.world.chosen(message);
        break;
      case 'police':
        this.squads.receive(from, message, now);
        break;
      case 'push':
        this.pushed(message.what, message.number, message.slide);
        break;
      case 'hit':
        // Whoever has a menu open stands like a rock.
        if (!this.parts.playing) break;
        // Both have seen it, and this one has bounced already.
        if (now - (this.bumped.get(from) ?? 0) < BUMP_PAUSE || this.parts.player.ride) break;
        this.bumped.set(from, now);
        this.parts.player.hitPlayer({ ...message, depth: 0 });
        break;
      case 'match':
        this.follow(message);
        break;
      case 'wish':
        this.grant(message);
    }
  }
  private pushed(what: 'city' | 'country' | 'police', number: number, slide: number[]) {
    const { traffic, countryTraffic, police } = this.parts;
    if (what === 'police') police.police.cars[number]?.pushAside(slide);
    else (what === 'city' ? traffic.cars : countryTraffic.everyCar)[number]?.pushAside(slide);
  }
  /** The first one who has no menu open drives the traffic for all. */
  private get leader(): number | undefined {
    const awake = [
      ...(this.parts.playing ? [this.me] : []),
      ...this.here.filter((o) => !o.paused).map((o) => this.idOf(o)),
    ];
    return awake.length ? Math.min(...awake) : undefined;
  }
  private idOf(other: OtherCar) {
    return [...this.others].find(([, o]) => o === other)![0];
  }
  private lead() {
    const { world, driver } = this,
      { train } = this.parts;
    world.leads = this.leader === undefined || this.leader === this.me;
    world.driven = !!driver;
    train?.setElsewhere(!!driver || !world.leads);
    // Two have got in at the same moment.
    if (driver && train?.aboard && this.idOf(driver) < this.me) this.parts.leaveRide();
  }

  // ---- Every frame ------------------------------------------------------------------------------

  /** Before anything else moves: where are the others now? */
  before(dt: number) {
    if (!this.active) return;
    const { now } = this;
    this.lead();
    this.world.update(dt);
    for (const [id, o] of this.others) {
      o.badge = this.match.badgeOf(id);
      o.update(dt, now, (x, z) => this.parts.cheer(x, z));
    }
    this.squads.update(dt, now);
  }
  /** Before the start nobody can drive. */
  control(input: CarInput): CarInput {
    return this.match.holds ? { ...input, gas: 0, brake: 0, handbrake: true } : input;
  }
  /** After the own car, the traffic and the police have moved. */
  after(dt: number, braking: boolean) {
    if (!this.active) return;
    const { parts, now } = this,
      { player, police } = parts;
    police.giveWay(this.near);
    this.squads.bump(dt);
    this.bumpOthers(now);
    this.tellPushes();
    this.beacon.put(this.match.badgeOf(this.me) === '🚓' && !player.ride ? player.mesh : undefined);
    this.beacon.flash(this.game.time);
    this.match.update();
    this.send(this.ownState(braking, false));
    const news = this.world.news(dt, now);
    if (news && this.others.size) this.send(news);
    if (now - this.sent.police > POLICE_EVERY && police.police.cars.some((c) => c.visible)) {
      this.sent.police = now;
      this.send({
        kind: 'police',
        t: now,
        howls: police.police.active && !police.police.arrest,
        cars: police.police.cars.map((c) =>
          c.visible ? [short(c.x), short(c.y), short(c.z), short(c.yaw, 3), short(c.speed), 0] : [],
        ),
      });
    }
  }
  private bumpOthers(now: number) {
    const { player } = this.parts;
    if (player.ride) return;
    for (const [id, o] of this.others) {
      if (!o.driving) continue;
      const hit = playersTouch(bumperOf(player.spec, player.physics), o.body);
      if (!hit) continue;
      const { nx, nz, depth, speed, mine, theirs } = hit,
        fresh = now - (this.bumped.get(id) ?? 0) > BUMP_PAUSE && speed > 0;
      // Each of them moves half of the way apart. Whoever has a break stands like a rock.
      player.hitPlayer({
        nx,
        nz,
        depth: depth * (o.paused ? 1 : 0.55),
        ...(fresh ? mine : { vx: 0, vz: 0 }),
        speed: fresh ? speed : 0,
      });
      if (!fresh) continue;
      this.bumped.set(id, now);
      this.send({ kind: 'hit', to: id, ...theirs, nx: -nx, nz: -nz, speed });
    }
  }
  /** Traffic that was hit here, for the computer that drives it. */
  private tellPushes() {
    const { traffic, countryTraffic } = this.parts,
      { leader } = this;
    for (const [what, cars] of [
      ['city', traffic.cars],
      ['country', countryTraffic.everyCar],
    ] as const)
      cars.forEach((car, number) => {
        const slide = car.takePush();
        if (slide && leader !== undefined && leader !== this.me)
          this.send({ kind: 'push', to: leader, what, number, slide: slide.map((v) => short(v)) });
      });
  }
  private ownState(braking: boolean, paused: boolean): CarState {
    const { player } = this.parts,
      { save } = this.game,
      { x, y, z, vx, vy, vz, yaw, pitch, roll, yawRate, steer } = player.physics,
      { ride } = player,
      still = paused ? 0 : 1;
    return {
      kind: 'car',
      t: this.now,
      x: short(x, 3),
      y: short(y, 3),
      z: short(z, 3),
      vx: short(vx * still),
      vy: short((player.physics.airborne ? vy : 0) * still),
      vz: short(vz * still),
      yaw: short(yaw, 4),
      pitch: short(pitch, 3),
      roll: short(roll, 3),
      turn: short(ride ? 0 : yawRate * still, 3),
      steer: short(steer),
      braking,
      car: save.car,
      paint: player.paint,
      damage: short(player.damage, 3),
      ride: ride?.name === 'train' ? 'train' : ride ? 'plane' : '',
      train: ride?.name !== 'train' ? [] : paused ? [this.world.trainRow[0], 0, 0] : this.world.trainRow,
      paused,
      honks: this.honks,
      horn: save.horn,
      swims: this.swims,
      ...this.match.progress,
    };
  }

  // ---- Also while a menu is open ----------------------------------------------------------------

  private beat() {
    const { room, now } = this,
      { sent } = this,
      dt = Math.min(2, now - (sent.beat || now));
    if (!room) return;
    sent.beat = now;
    room.listen();
    if (!this.active) return;
    if (!this.parts.playing && now - sent.still > STILL_HERE) {
      sent.still = now;
      this.lead();
      this.send(this.ownState(false, true));
    }
    const match = this.game_;
    if (!match) return;
    match.update(dt, this.contenders);
    const phase = `${match.state.round}${match.state.phase}`;
    if (now - sent.match < MATCH_EVERY && phase === sent.phase) return;
    sent.match = now;
    sent.phase = phase;
    const state = structuredClone(match.state);
    this.send(state);
    if (match.ended) this.game_ = undefined;
    this.follow(state);
  }
  private follow(state: MatchState) {
    const before = this.match.state?.phase;
    this.match.receive(state);
    if (before !== this.match.state?.phase) this.changed();
  }
  private get contenders(): Contender[] {
    const { player, playing } = this.parts,
      { x, y, z } = player.physics;
    return [
      {
        id: this.me,
        x,
        y,
        z,
        length: player.spec.length,
        speed: player.velocity,
        paused: !playing,
        swims: this.swims,
        ...this.match.progress,
      },
      ...[...this.others]
        .filter(([, o]) => o.here)
        .map(([id, o]) => {
          const { swims, gates, ahead } = o.state!,
            // This computer may have a break, and then nobody moves the others here.
            { x, y, z } = o.track.at(this.now);
          return { id, x, y, z, length: o.spec.length, speed: o.speed, paused: o.paused, swims, gates, ahead };
        }),
    ];
  }

  /** For the tools: where the others are seen, and who drives the traffic. */
  inspect() {
    return {
      me: this.me,
      leads: this.world.leads,
      siren: this.squads.siren,
      others: [...this.others].map(([id, { x, y, z, yaw, name, paused, badge, state }]) => ({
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
      police: this.squads.cars.map(({ x, z }) => ({ x, z })),
    };
  }

  // ---- What the menu shows and does -------------------------------------------------------------

  view() {
    const { phase, said, opened, others, match } = this;
    return {
      phase,
      said,
      code: opened?.code,
      referee: this.room?.isReferee ?? false,
      players: this.active
        ? [
            { icon: '🚗', name: this.nameOf(this.me), about: 'That is you.' },
            ...[...others].map(([id, o]) => ({
              icon: o.paused ? '⏸️' : '🙂',
              name: this.nameOf(id),
              about: !o.here ? 'Comes in …' : o.paused ? 'Has a break.' : 'Drives around.',
            })),
          ]
        : [],
      playing: match.state && match.state.phase !== 'ended' ? match.state.game : undefined,
    };
  }
  get courses() {
    return COURSES.map(({ id, name }) => ({ id, name }));
  }
  start(game: 'cops' | 'race', course = '') {
    this.wish({ kind: 'wish', wish: game, course });
  }
  stop() {
    this.wish({ kind: 'wish', wish: 'stop', course: '' });
  }
  /** Anybody may choose a game. The referee starts it. */
  private wish(wish: WishMessage) {
    if (this.room?.isReferee) this.grant(wish);
    else this.send(wish);
  }
  private grant({ wish, course }: WishMessage) {
    if (!this.room?.isReferee) return;
    if (wish === 'stop') {
      this.game_?.stop();
      return;
    }
    const players = this.contenders.map((c) => c.id);
    if (this.game_ || players.length < 2 || (wish === 'race' && !COURSES.some((c) => c.id === course))) return;
    this.game_ = new Match(++this.matches, wish, players, () => pickStreet(), course);
  }
}
