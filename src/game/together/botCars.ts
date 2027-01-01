import { type BotsMessage, type PushMessage, short } from '../../link/messages';
import { Track } from '../../link/track';
import { type BallState, TEAMS } from '../../rules/ball';
import { ballMove, shouldJump } from '../../rules/ballPlayer';
import type { CarId } from '../../vehicles/catalog';
import type { MovingBody } from '../../world/motion';
import { FIELD, keepOnField, kickOff, type Point } from '../../world/plan';
import type { GameContext } from '../context';
import type { PlayerCar } from '../playerCar';
import { RoadCar } from '../pursuit/roadCar';

/** Seconds between two messages, without news after which they are gone, and between two bumps that are told. */
const EVERY = 1 / 30,
  GONE = 1.5,
  PAUSE = 0.4,
  /** And between two jumps. */
  RESTS = 2;
const MODELS: readonly CarId[] = ['bean', 'goat'],
  PAINT = [0xf2553d, 0x2f8fd0] as const;

interface Bot {
  car: RoadCar;
  team: 0 | 1;
  slot: number;
  track: Track;
  pause: number;
  /** Seconds until it may jump again. */
  rests: number;
}
/** What they have to know. */
export interface BotWorld {
  leads: boolean;
  /** Everybody stands at the kick-off. */
  waits: boolean;
  ball: BallState;
  /** Where the people are, by their team. */
  people: readonly (Point & { team: 0 | 1; speed: number })[];
  /** Cars of people on other computers: nobody drives through them. */
  others: readonly MovingBody[];
}

/**
 * Cars that the computer drives in the stadium when there are not enough people. The computer that leads the world drives them, and the others see them,
 * as it is with the police. When another one takes the lead it goes on from where it has seen them.
 */
export class BotCars {
  private bots: Bot[] = [];
  private places = '';
  private came = -Infinity;
  /** Who has sent the last news. */
  private from = -1;
  private sent = -Infinity;

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
  ) {}
  /** Those places in the two teams are theirs: every other one is a team. */
  fill(places: readonly number[]) {
    if (String(places) === this.places) return;
    this.clear();
    this.places = String(places);
    for (const [i, place] of places.entries()) {
      const team = (place % 2) as 0 | 1,
        car = new RoadCar(MODELS[i % MODELS.length], PAINT[team]);
      this.game.stage.scene.add(car.mesh.root);
      this.bots.push({ car, team, slot: Math.floor(place / 2), track: new Track(), pause: 0, rests: 0 });
      this.toTheStart(this.bots[i]);
    }
  }
  clear() {
    for (const { car } of this.bots) {
      car.mesh.root.removeFromParent();
      car.mesh.dispose();
    }
    this.bots = [];
    this.places = '';
  }
  private toTheStart({ car, team, slot }: Bot) {
    const { x, y, z, yaw } = kickOff(team, slot);
    car.place(x, z, yaw, y);
    car.mesh.root.position.set(x, y + 0.08, z);
    car.mesh.root.rotation.set(0, yaw, 0, 'YXZ');
  }
  /** For the ball and for the map. */
  get cars() {
    return this.bots.map(({ car, team }) => ({
      ...{ x: car.x, y: car.y, z: car.z, yaw: car.yaw, r: car.spec.width * 0.6 },
      vx: Math.sin(car.yaw) * car.speed,
      vy: car.rising,
      vz: Math.cos(car.yaw) * car.speed,
      icon: TEAMS[team].icon,
    }));
  }

  update(dt: number, now: number, world: BotWorld): BotsMessage | undefined {
    if (!this.bots.length || dt <= 0) return undefined;
    if (!world.leads) {
      this.follow(dt, now);
      return undefined;
    }
    const { ground, obstacles, time } = this.game;
    for (const bot of this.bots) {
      const { car, team } = bot;
      if (world.waits) {
        this.toTheStart(bot);
        continue;
      }
      const mates = [
          // Whoever stands still and looks on does not want the ball.
          ...world.people.filter((p) => p.team === team && p.speed > 1.5),
          ...this.bots.filter((b) => b !== bot && b.team === team).map((b) => b.car),
        ],
        { to, speed } = ballMove(car, world.ball, team, mates);
      // Not the whole game: its `traffic` is something else than what a driver has to mind.
      car.drive(to, speed, dt, { ground, obstacles }, time);
      const fx = Math.sin(car.yaw) * car.speed,
        fz = Math.cos(car.yaw) * car.speed;
      if (bot.rests <= 0 && shouldJump({ x: car.x, z: car.z, vx: fx, vz: fz }, world.ball) && car.jump())
        bot.rests = RESTS;
      bot.rests -= dt;
      if (car.y > FIELD.y + 0.3) car.hold((c) => keepOnField(c, car.spec));
      car.giveWay(world.others);
    }
    for (const [i, a] of this.bots.entries()) for (const b of this.bots.slice(i + 1)) a.car.part(b.car);
    if (now - this.sent < EVERY) return undefined;
    this.sent = now;
    return {
      kind: 'bots',
      t: short(now, 3),
      cars: this.bots.map(({ car }) => [car.x, car.y, car.z, car.yaw, car.speed, car.turning].map((v) => short(v, 3))),
    };
  }
  receive(from: number, { t, cars }: BotsMessage, now: number) {
    // Every computer has a clock of its own: with the old one the news of the next leader would all seem to be late.
    if (from !== this.from) for (const bot of this.bots) bot.track = new Track();
    this.from = from;
    this.came = now;
    for (const [i, row] of cars.entries()) {
      const [x, y, z, yaw, speed, turn] = row;
      this.bots[i]?.track.receive(
        { t, x, y, z, vx: Math.sin(yaw) * speed, vy: 0, vz: Math.cos(yaw) * speed, yaw, turn },
        now,
      );
      if (this.bots[i]) this.bots[i].car.speed = speed;
    }
  }
  private follow(dt: number, now: number) {
    for (const { car, track } of this.bots) {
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
  /** After the own car has moved. Returns what the computer that drives them has to hear. */
  bump(dt: number, leader: number | undefined, leads: boolean): PushMessage[] {
    if (this.player.ride) return [];
    const pushes: PushMessage[] = [];
    for (const [i, bot] of this.bots.entries()) {
      bot.pause -= dt;
      const dizzy = bot.car.dizzy;
      bot.car.dizzy = 0;
      const hit = bot.car.touch(this.player.chaseBody),
        bumped = bot.car.dizzy > 0;
      if (!bumped) bot.car.dizzy = dizzy;
      if (!hit) continue;
      this.player.hitChaser(hit, 0.35, false);
      if (!bumped || leads || leader === undefined || bot.pause > 0) continue;
      bot.pause = PAUSE;
      pushes.push({ kind: 'push', to: leader, what: 'bot', number: i, slide: bot.car.slide.map((v) => short(v)) });
    }
    return pushes;
  }
  pushed({ number, slide }: PushMessage) {
    this.bots[number]?.car.pushAside(slide);
  }
}
