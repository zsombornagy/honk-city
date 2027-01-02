import * as THREE from 'three';
import { SMOKE, STEAM } from '../../effects/puffs';
import { type BotsMessage, type PushMessage, short, shortDamage } from '../../link/messages';
import { Track } from '../../link/track';
import { type Move, shouldJump } from '../../rules/ballPlayer';
import { derbyHarm, ROOF, SPARED } from '../../rules/derbyDriver';
import type { CarId } from '../../vehicles/catalog';
import { crashAt } from '../../vehicles/wreck';
import type { MovingBody } from '../../world/motion';
import { FIELD, keepOnField, type Stand } from '../../world/plan';
import type { GameContext } from '../context';
import type { PlayerCar } from '../playerCar';
import { RoadCar } from '../pursuit/roadCar';
import { landsOn } from './contact';

/** Seconds between two messages, without news after which they are gone, and between two bumps that are told. */
const EVERY = 1 / 30,
  GONE = 1.5,
  PAUSE = 0.4,
  /** And between two jumps. */
  RESTS = 2,
  /** A car that is broken smokes for so long, and then it is taken away: or nobody could drive there any more. */
  LIES = 5;
/** Between two clouds of smoke. */
const PUFFS = 0.14;

/** A car of the computer, as the game wants it: who sits in it, and where it begins. */
export interface BotSeat {
  /** In the list of the referee. */
  id: number;
  model: CarId;
  paint: number;
  start: Stand;
  /** On the map. */
  icon: string;
}
/** One of them, as others see it. */
export interface BotAt extends Stand {
  id: number;
  vx: number;
  vz: number;
  /** 0 is as good as new, and 1 is broken. */
  damage: number;
}
interface Bot {
  seat: BotSeat;
  car: RoadCar;
  track: Track;
  pause: number;
  /** Seconds until it may jump again. */
  rests: number;
  damage: number;
  /** Seconds in which no hit counts. */
  spared: number;
  /** Seconds for which it lies there broken, and until the next cloud of smoke. */
  lies: number;
  puff: number;
}
/** What they have to know. */
export interface BotWorld {
  leads: boolean;
  /** Everybody stands at the start. */
  waits: boolean;
  /** Hits break them. */
  fights: boolean;
  /** Cars of people on other computers: nobody drives through them. */
  others: readonly MovingBody[];
  think(bot: BotAt, all: readonly BotAt[]): Move;
}
const AT = new THREE.Vector3();

/**
 * Cars that the computer drives in the stadium when there are not enough people. What they want is up to the game. The computer that leads the world drives them, and the others see them,
 * as it is with the police. When another one takes the lead it goes on from where it has seen them.
 */
export class BotCars {
  private bots: Bot[] = [];
  private crew = '';
  private came = -Infinity;
  /** Who has sent the last news. */
  private from = -1;
  private sent = -Infinity;
  private fights = false;

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
  ) {}
  /** These are in the game with this number now. */
  fill(seats: readonly BotSeat[], game = 0) {
    const crew = seats.length ? `${game}: ${seats.map(({ id }) => id)}` : '';
    if (crew === this.crew) return;
    this.clear();
    this.crew = crew;
    for (const seat of seats) {
      const car = new RoadCar(seat.model, seat.paint),
        bot = { seat, car, track: new Track(), pause: 0, rests: 0, damage: 0, spared: 0, lies: 0, puff: 0 };
      this.game.stage.scene.add(car.mesh.root);
      this.bots.push(bot);
      this.toTheStart(bot);
    }
  }
  clear() {
    for (const { car } of this.bots) {
      car.mesh.root.removeFromParent();
      car.mesh.dispose();
    }
    this.bots = [];
    this.crew = '';
  }
  private toTheStart(bot: Bot) {
    const { car, seat } = bot,
      { x, y, z, yaw } = seat.start;
    car.visible = true;
    car.place(x, z, yaw, y);
    Object.assign(bot, { damage: 0, spared: 0, lies: 0, pause: 0 });
    car.mesh.root.position.set(x, y + 0.08, z);
    car.mesh.root.rotation.set(0, yaw, 0, 'YXZ');
  }
  /** Those that one can bump into. */
  private get there() {
    return this.bots.filter(({ car }) => car.visible);
  }
  /** For the ball and for the map. */
  get cars() {
    return this.there.map(({ car, seat }) => ({
      ...{ x: car.x, y: car.y, z: car.z, yaw: car.yaw, r: car.spec.width * 0.6 },
      vx: Math.sin(car.yaw) * car.speed,
      vy: car.rising,
      vz: Math.cos(car.yaw) * car.speed,
      icon: seat.icon,
    }));
  }
  /** For the referee. */
  get fighters() {
    return this.bots.map(({ seat, damage }) => ({ id: seat.id, damage }));
  }

  update(dt: number, now: number, world: BotWorld): BotsMessage | undefined {
    if (!this.bots.length || dt <= 0) return undefined;
    this.fights = world.fights;
    for (const bot of this.bots) {
      bot.spared -= dt;
      this.smoke(bot, dt);
    }
    if (!world.leads) {
      this.follow(dt, now);
      return undefined;
    }
    const all = this.bots.map(whereItIs);
    for (const [i, bot] of this.bots.entries()) {
      if (world.waits) this.toTheStart(bot);
      else if (bot.car.visible) this.drive(bot, world.think(all[i], all), dt, world);
    }
    const { there } = this;
    for (const [i, a] of there.entries())
      for (const b of there.slice(i + 1)) {
        const crash = a.car.part(b.car);
        if (!crash || !this.fights) continue;
        this.hurt(a, crash.into, crash.nx, crash.nz);
        this.hurt(b, crash.into, -crash.nx, -crash.nz);
      }
    if (now - this.sent < EVERY) return undefined;
    this.sent = now;
    return {
      kind: 'bots',
      t: short(now, 3),
      cars: this.bots.map(({ car }) => [car.x, car.y, car.z, car.yaw, car.speed, car.turning].map((v) => short(v, 3))),
      damage: this.bots.map(({ damage }) => shortDamage(damage)),
    };
  }
  private drive(bot: Bot, { to, speed, ball }: Move, dt: number, { others }: BotWorld) {
    const { car } = bot,
      { ground, obstacles, time } = this.game;
    // Not the whole game: its `traffic` is something else than what a driver has to mind.
    car.drive(to, bot.damage >= 1 ? 0 : speed, dt, { ground, obstacles }, time);
    const vx = Math.sin(car.yaw) * car.speed,
      vz = Math.cos(car.yaw) * car.speed;
    if (ball && bot.rests <= 0 && shouldJump({ x: car.x, z: car.z, vx, vz }, ball) && car.jump()) bot.rests = RESTS;
    bot.rests -= dt;
    // Where cars break nobody gets out through the gate either.
    if (this.fights || car.y > FIELD.y + 0.3) car.hold((c) => keepOnField(c, car.spec));
    car.giveWay(others);
  }

  // ---- What breaks ------------------------------------------------------------------------------

  /** Only the computer that leads counts it. (nx, nz) points from the other car to this one. */
  private hurt(bot: Bot, speed: number, nx: number, nz: number) {
    const { car } = bot;
    this.harm(bot, derbyHarm(speed, car.yaw, nx, nz, car.spec.crash.damage));
    if (speed > 6) car.mesh.crash(crashAt(car.spec, car.yaw, { nx, nz }, speed * 0.5), 0, 0, this.player.around);
  }
  private harm(bot: Bot, harm: number) {
    if (harm <= 0 || bot.spared > 0) return;
    bot.spared = SPARED;
    const before = bot.damage;
    bot.damage = before + harm;
    if (before < 1 && bot.damage >= 1) this.breakDown(bot);
  }
  private breakDown({ car }: Bot) {
    car.mesh.breakDown(1, 0, 0);
    this.game.sound.crash(14);
  }
  /** Dark clouds from whoever is nearly broken. Whoever is broken disappears in one. */
  private smoke(bot: Bot, dt: number) {
    const { car, damage } = bot,
      { puffs } = this.game.effects;
    if (damage >= 1 && car.visible) {
      bot.lies += dt;
      if (bot.lies > LIES) {
        for (let i = 0; i < 16; i++)
          puffs.add(car.x + Math.sin(i) * 1.6, car.y + 0.3 + i * 0.12, car.z + Math.cos(i) * 1.6, 2.2);
        car.visible = false;
      }
    }
    bot.puff -= dt * damage;
    if (damage < 0.5 || bot.puff > 0 || !car.visible) return;
    bot.puff = PUFFS;
    AT.set(
      car.x + Math.sin(car.yaw) * car.spec.length * 0.35,
      car.y + 1,
      car.z + Math.cos(car.yaw) * car.spec.length * 0.35,
    );
    puffs.add(AT.x, AT.y, AT.z, 0.8 + damage, damage > 0.75 ? SMOKE : STEAM, 1.2 + damage);
  }

  // ---- On the other computers -------------------------------------------------------------------

  receive(from: number, { t, cars, damage }: BotsMessage, now: number) {
    // Every computer has a clock of its own: with the old one the news of the next leader would all seem to be late.
    if (from !== this.from) for (const bot of this.bots) bot.track = new Track();
    this.from = from;
    // Fast news may overtake each other. Then everything in the older one is wrong by now, also the damage.
    const late = this.bots.some(({ track }) => track.known && t <= track.newest);
    if (late) return;
    this.came = now;
    for (const [i, bot] of this.bots.entries()) {
      if (!cars[i]) continue;
      const [x, y, z, yaw, speed, turn] = cars[i];
      bot.track.receive({ t, x, y, z, vx: Math.sin(yaw) * speed, vy: 0, vz: Math.cos(yaw) * speed, yaw, turn }, now);
      bot.car.speed = speed;
      const before = bot.damage;
      bot.damage = damage[i] ?? before;
      // It is at the start again.
      if (!bot.damage && before) this.toTheStart(bot);
      if (before < 1 && bot.damage >= 1) this.breakDown(bot);
    }
  }
  private follow(dt: number, now: number) {
    for (const { car, track } of this.there) {
      if (now - this.came > GONE || !track.known) continue;
      const before = car.y;
      Object.assign(car, track.at(now));
      const rises = (car.y - before) / dt;
      // Less than that is the road, and more is somebody who was put somewhere else.
      car.led(Math.abs(rises) > 0.5 && Math.abs(rises) < 15 ? rises : 0);
      car.mesh.root.position.set(car.x, car.y + 0.08, car.z);
      car.mesh.root.rotation.set(0, car.yaw, 0, 'YXZ');
      car.mesh.update({ speed: car.speed, steer: 0, braking: false }, dt, this.game.time);
    }
  }

  // ---- The car of this player -------------------------------------------------------------------

  /** After the own car has moved. Returns what the computer that drives them has to hear. `counts`: this player can break them. */
  bump(dt: number, leader: number | undefined, leads: boolean, counts = false): PushMessage[] {
    const { player } = this,
      pushes: PushMessage[] = [];
    if (player.ride) return pushes;
    for (const [i, bot] of this.bots.entries()) {
      bot.pause -= dt;
      if (!bot.car.visible) continue;
      const roof = counts ? this.stomp(bot) : undefined,
        harm = roof ?? this.touch(bot, counts);
      if (harm === undefined || bot.pause > 0) continue;
      bot.pause = PAUSE;
      if (leads) this.harm(bot, harm);
      else if (leader !== undefined)
        pushes.push({
          ...{ kind: 'push', to: leader, what: roof === undefined ? 'bot' : 'roof', number: i },
          // On the roof nobody pushes anything aside.
          slide: (roof === undefined ? bot.car.slide : [0, 0, 0]).map((v) => short(v)),
          harm: short(Math.min(1, harm), 3),
        });
    }
    return pushes;
  }
  /** Returns how much that breaks of it, or nothing when there was no bump. */
  private touch({ car }: Bot, counts: boolean): number | undefined {
    const { dizzy } = car;
    car.dizzy = 0;
    const hit = car.touch(this.player.chaseBody),
      bumped = car.dizzy > 0;
    if (!bumped) car.dizzy = dizzy;
    if (!hit) return undefined;
    this.player.hitChaser(hit, 0.35, false);
    if (!bumped) return undefined;
    return counts ? derbyHarm(hit.into, car.yaw, -hit.nx, -hit.nz, car.spec.crash.damage) : 0;
  }
  /** Onto its roof, and up again. */
  private stomp({ car, pause }: Bot): number | undefined {
    if (pause > 0 || !landsOn(this.player.physics, car)) return undefined;
    this.player.bounceOff();
    return derbyHarm(ROOF, 0, 0, 0, car.spec.crash.damage);
  }
  pushed({ what, number, slide, harm }: PushMessage, counts = false) {
    const bot = this.bots[number];
    if (!bot) return;
    if (what === 'bot') bot.car.pushAside(slide);
    if (counts) this.harm(bot, harm);
  }
}
const whereItIs = ({ seat, damage, car }: Bot): BotAt => ({
  ...{ id: seat.id, damage, x: car.x, y: car.y, z: car.z, yaw: car.yaw },
  vx: Math.sin(car.yaw) * car.speed,
  vz: Math.cos(car.yaw) * car.speed,
});
