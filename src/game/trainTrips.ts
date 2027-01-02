import { clamp } from '../core/math';
import { metresText } from '../core/text';
import { Marker } from '../effects/marker';
import { STEAM } from '../effects/puffs';
import { type Delivery, Freight, GOODS, type Goods, goalOf, wantedAt } from '../rules/freight';
import type { MapPin } from '../ui/mapPins';
import { Train } from '../vehicles/train';
import { TrainDriver } from '../vehicles/trainDriver';
import type { LevelCrossings } from '../world/island/levelCrossings';
import { RAIL_TOP } from '../world/island/tracks';
import { circlesOf } from '../world/motion';
import { aheadOnTrack, besideTrack, type CarOnRails, PLATFORM, RAILWAY, railsBefore } from '../world/plan';
import type { GameContext } from './context';
import { FreightYard } from './freightYard';
import { type Kerbside, Passengers } from './passengers';
import type { PlayerCar } from './playerCar';
import type { Trips } from './rides';

/** Coins for everybody who gets out, for standing exactly on the mark, and for a whole round. */
export const FARE = 4,
  EXACT_COINS = 5,
  ROUND_COINS = 40;
/** So many metres from the mark the doors open, and this close is exact. */
const DOORS = 7,
  EXACT = 1.4;
/** Seconds that the train has to stand before the doors open. */
const STANDS = 0.5;
/** Metres past the mark after which the station is missed. */
const MISSED = 16;
/** Metres between two breaths of the engine, and between two gaps in the rails. */
const BREATH = 2.45,
  GAP = 14;
/** One hears and sees the train from so far away. */
const HEARD = 170,
  STEAM_SEEN = 320;
/** Seconds between two strokes of a bell. */
const BELL = 0.42;
/** The driver looks so many metres ahead for cars on the rails, and leaves so much room in front of them. */
const LOOKS = 150,
  ROOM = 2.5;

/** What the train has to do with, apart from the player. */
export interface TrainWorld {
  crossings: LevelCrossings;
  /** Other cars that may stand on the rails. */
  cars: () => readonly CarOnRails[];
}

/** The Kettle Express goes around the island all day. A driver stops at stations, and whoever sits in it takes over. */
export class TrainTrips implements Trips {
  readonly train: Train;
  private readonly driver: TrainDriver;
  private readonly mark = new Marker('🚉', 0xffc43a);
  private readonly people = new Passengers();
  /** What lies on the goods waggon. */
  readonly freight = new Freight();
  private readonly yard: FreightYard;
  /** The number of the next station. */
  private at = 1;
  private inside = 3;
  private waiting = 0;
  /** Stations in a row since the player got in. */
  private row = 0;
  private standing = 0;
  private bellIn = 0;
  private wispIn = 0;
  /** Another computer moves it: somebody else is the driver, or has the traffic of all players. */
  elsewhere = false;

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
    private readonly world: TrainWorld,
  ) {
    const { track, stations } = RAILWAY!;
    this.train = new Train({ length: track.length, at: RAILWAY!.at }, RAIL_TOP);
    this.driver = new TrainDriver(
      this.train.pose,
      stations.map((s) => s.stop),
    );
    this.train.pose.place(stations[0].stop);
    this.driver.takeOver();
    this.yard = new FreightYard(this.freight, this.train, (x, z) => {
      const v = this.loudness(x, z, 90);
      if (v > 0) game.sound.surprise('clack', v);
    });
    game.stage.scene.add(this.train.root, this.mark.group, this.people.group, this.yard.root);
    this.mark.group.visible = false;
    // Solid for everybody but those who sit in it
    game.obstacles.moving.push((x, z, r, y) => (this.aboard ? undefined : this.train.hit(x, z, r, y)));
    world.crossings.onPush = (x, _y, z) => {
      const v = this.loudness(x, z, 60);
      if (v > 0) game.sound.surprise('clack', v);
    };
    this.prepareStation();
  }
  get ride() {
    return this.train;
  }
  get aboard() {
    return this.player.ride === this.train;
  }
  get next() {
    return RAILWAY!.stations[this.at];
  }
  get pins(): MapPin[] {
    const { x, z } = this.train.pose;
    if (!this.aboard) return [{ x, z, icon: '🚂', far: false }];
    return RAILWAY!.stations.map((s) => ({
      x: s.ring.x,
      z: s.ring.z,
      icon: '🚉',
      far: s === this.next,
      goal: s === this.next,
    }));
  }
  /** What drives along in front of the train. */
  get nose() {
    const { x, y, z, yaw } = this.train.pose,
      ahead = this.train.nose - 1.5;
    return { x: x + Math.sin(yaw) * ahead, y, z: z + Math.cos(yaw) * ahead };
  }

  /** The car stands in the ring of a station. The train is there at once, and nobody has to wait for it. */
  board(number: number) {
    const { sound, hud } = this.game,
      { stations } = RAILWAY!;
    this.train.pose.place(stations[number].stop);
    this.player.board(this.train);
    this.at = (number + 1) % stations.length;
    this.row = this.standing = 0;
    this.inside = 3;
    this.freight.clear();
    this.freight.load(number);
    this.wasFast = 0;
    this.prepareStation();
    this.placeMark();
    sound.door();
    this.whistle();
    hud.toast('🚂 You drive the Kettle Express!', 'Gas: go. Brake: stop. The rails do the steering.', true, 6);
  }
  /** The car has been brought to the nearest station, because there is no road beside the rails. */
  leave() {
    const { track, stations } = RAILWAY!,
      { s } = this.train.pose,
      far = (to: number) => Math.min(aheadOnTrack(track, s, to), aheadOnTrack(track, to, s)),
      station = stations.reduce((a, b) => (far(b.s) < far(a.s) ? b : a)),
      { x, y, z, yaw } = station.car;
    this.player.leaveRide(x, z, yaw, y);
    this.mark.group.visible = false;
    this.driver.takeOver();
    this.game.sound.door();
    this.game.hud.toast('🚗 Back in the car', `It was waiting at ${station.name} Station.`);
  }
  /** Who drives it now? The driver goes on from wherever the train is. */
  setElsewhere(on: boolean) {
    if (on === this.elsewhere) return;
    this.elsewhere = on;
    if (!on) this.driver.takeOver(this.train.pose.speed ? 0 : 4);
  }
  whistle(volume = 1) {
    this.game.sound.whistle(volume, 0.62);
  }

  // ---- Stations ---------------------------------------------------------------------------------

  /** A place on the platform of the next station. */
  private platform(along: number): Kerbside {
    const { s, side } = this.next,
      { x, y, z, yaw } = besideTrack(RAILWAY!.track, s + along, side * 4.1);
    // From there to the train
    return { x, y: y + PLATFORM.high - 0.15, z, dx: Math.cos(yaw) * side, dz: -Math.sin(yaw) * side };
  }
  private prepareStation() {
    this.people.sendHome();
    this.waiting = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < this.waiting; i++) this.people.wait(this.platform(-17 + i * 6.5 + Math.random() * 3));
  }
  private placeMark() {
    const { x, y, z } = RAILWAY!.at(this.next.stop);
    this.mark.set(x, z, y, this.game.ground);
    this.mark.group.visible = this.aboard;
  }
  /** Metres to the mark; less than nothing when the train is past it. */
  private get toMark() {
    const { track } = RAILWAY!,
      d = aheadOnTrack(track, this.train.pose.s, this.next.stop);
    return d > track.length / 2 ? d - track.length : d;
  }
  /** The doors open: some get out, and everybody who waits gets in. */
  private openDoors(off: number) {
    const { sound } = this.game,
      out = Math.min(this.inside, 1 + Math.floor(Math.random() * 4)),
      { coaches } = this.train,
      { side } = this.next;
    this.people.enter((from) => {
      const { x, z, yaw } = coaches.reduce((a, b) =>
        Math.hypot(b.x - from.x, b.z - from.z) < Math.hypot(a.x - from.x, a.z - from.z) ? b : a,
      );
      return { x: x - Math.cos(yaw) * side, z: z + Math.sin(yaw) * side };
    });
    this.people.leave(out, this.platform(-6));
    this.inside += this.waiting - out;
    if (this.loudness(this.next.ring.x, this.next.ring.z, 90) > 0) sound.door();
    // When somebody drives it on another computer, that one says what happens to the goods.
    const mine = this.aboard || !this.elsewhere,
      delivery = mine ? this.freight.unload(this.at) : undefined,
      loaded = mine ? this.freight.load(this.at) : undefined;
    if (this.aboard) this.pay(out, off, loaded, delivery);
    this.at = (this.at + 1) % RAILWAY!.stations.length;
    this.prepareStation();
    this.placeMark();
  }
  private pay(out: number, off: number, loaded?: Goods, delivery?: Delivery) {
    const { save, sound, hud } = this.game,
      { stats } = save,
      exact = off < EXACT,
      coins = out * FARE + (exact ? EXACT_COINS : 0) + (delivery?.coins ?? 0),
      told = [
        exact && 'Exactly on the mark!',
        delivery
          ? `${delivery.goods.icon} ${delivery.word}`
          : `${out} ${out === 1 ? 'passenger gets' : 'passengers get'} out.`,
        loaded && `New: ${loaded.icon} ${loaded.name} for ${this.goalName}.`,
      ];
    save.money += coins;
    stats.trainStops++;
    if (delivery) stats.loads++;
    this.row++;
    sound.coin(exact ? 3 : 1);
    hud.toast(`${this.next.icon} ${this.next.name}! +${coins} coins`, told.filter(Boolean).join(' '), false, 5);
    if (this.row === RAILWAY!.stations.length) {
      this.row = 0;
      stats.trainRounds++;
      save.money += ROUND_COINS;
      sound.fanfare();
      sound.cheer();
      hud.toast('🏅 Once around the island, and every station!', `+${ROUND_COINS} coins`, true, 5);
    }
    this.game.store();
  }

  /** Where the goods go that were loaded here. */
  private get goalName() {
    return RAILWAY!.stations[goalOf(this.at)].name;
  }

  // ---- Every frame ------------------------------------------------------------------------------

  update(dt: number) {
    const { train, world, game } = this,
      { pose } = train;
    if (!this.aboard) {
      if (this.elsewhere) train.glide(dt);
      else train.step(this.driver.drive(this.freeRails(), dt), dt);
      train.show(pose, 0);
    }
    this.carryFreight(dt);
    const far = this.toMark,
      off = Math.abs(far);
    this.standing = off < DOORS && Math.abs(pose.speed) < 0.15 ? this.standing + dt : 0;
    if (this.standing > STANDS) {
      this.standing = 0;
      this.openDoors(off);
    } else if (far < -MISSED && far > -MISSED * 6) {
      if (this.aboard) {
        this.row = 0;
        game.hud.toast(`👋 They wave at you in ${this.next.name}`, 'Brake a little sooner at the next station.');
      }
      this.at = (this.at + 1) % RAILWAY!.stations.length;
      this.prepareStation();
      this.placeMark();
    }
    const middle = train.coaches[1];
    this.people.update(dt, game.time, middle);
    this.mark.update(game.time, this.standing / STANDS, game.stage.camera.position);
    world.crossings.update(
      dt,
      game.time,
      { s: pose.s, speed: pose.speed, front: train.nose, tail: train.tail },
      this.aboard ? [] : circlesOf(this.player.outline),
    );
    this.sing(dt);
    if (this.aboard) this.tell(this.toMark);
  }
  private wasFast = 0;
  private carryFreight(dt: number) {
    const { freight, train, aboard, player } = this,
      { speed } = train.pose;
    // Only whoever plays can break eggs. The driver has done this for forty years.
    if (aboard && dt > 0) freight.ride(dt, Math.max(0, (Math.abs(this.wasFast) - Math.abs(speed)) / dt));
    this.wasFast = speed;
    train.pose.strength = aboard ? freight.strength : 1;
    this.yard.update(dt, player.physics);
  }
  /** Empty rails in front of the engine, in metres. */
  private freeRails(): number {
    const { player } = this,
      { pose, nose } = this.train,
      before = (car: CarOnRails) =>
        Math.hypot(car.x - pose.x, car.z - pose.z) < LOOKS ? railsBefore(pose.s, car) - nose - ROOM : Infinity,
      { x, y, z, yaw } = player.physics,
      { length, width } = player.spec,
      // The plane is no car, and flies away by itself.
      mine = player.ride ? Infinity : before({ x, y, z, yaw, length, width });
    if (this.driver.warns(mine)) this.whistle(this.loudness(pose.x, pose.z));
    return Math.max(0, Math.min(mine, ...this.world.cars().map(before)));
  }
  /** What the driver reads. */
  private tell(far: number) {
    const { hud, input } = this.game,
      { speed } = this.train.pose,
      metres = Math.max(0, Math.round(far / 5) * 5),
      // With a soft foot on the brake
      soon = far > 0 && speed ** 2 / 5 > far,
      wanted = wantedAt(this.at),
      unload = this.freight.has(wanted) ? ` · unload ${GOODS[wanted].icon}` : '';
    this.train.dial = `${metres} m`;
    this.train.hurry = soon;
    hud.showJob(
      `${this.next.icon} Next stop: ${this.next.name}${unload}`,
      far < 0
        ? 'A little too far. Brake once more to go back.'
        : soon
          ? `${metresText(metres)} · 🛑 Brake now!`
          : this.row
            ? `${metresText(metres)} · ${this.freight.text}`
            : `${metresText(metres)} · stop in the glowing ring · ${input.wayOut}: back into the car`,
    );
  }

  // ---- What one hears and sees of it --------------------------------------------------------------

  /** 1 next to it, 0 out of earshot. */
  private loudness(x: number, z: number, reach = HEARD) {
    const c = this.player.physics;
    return this.aboard ? 1 : clamp(1 - Math.hypot(x - c.x, z - c.z) / reach, 0, 1) ** 2;
  }
  private rolled = 0;
  private sing(dt: number) {
    const { sound, effects } = this.game,
      { train, player } = this,
      { x, z, speed, throttle } = train.pose,
      far = Math.hypot(x - player.physics.x, z - player.physics.z),
      loud = this.loudness(x, z) * (this.game.save.view === 'inside' ? 0.8 : 1),
      before = this.rolled,
      passed = (every: number) => Math.floor(train.rolled / every) !== Math.floor(before / every);
    this.rolled = train.rolled;
    const steam = (size: number) => {
      if (far > STEAM_SEEN) return;
      const { x, y, z } = train.chimney;
      // Whoever drives has the steam between the eyes and the rails, and a big cloud would hide them.
      if (this.aboard) size *= this.game.save.view === 'inside' ? 0.45 : 0.6;
      effects.puffs.add(x, y, z, size, STEAM, 1.7);
    };
    if (speed && passed(BREATH)) {
      const strong = Math.floor(train.rolled / BREATH) % 2 === 0;
      if (loud > 0.01) sound.chuff(loud * (0.1 + 0.32 * throttle), strong);
      if (strong || Math.abs(speed) < 12) steam(0.6 + throttle * 0.5);
    }
    if (speed && passed(GAP) && loud > 0.01) sound.railGap(loud * clamp(Math.abs(speed) / 12, 0.2, 1));
    // An engine that stands breathes as well.
    this.wispIn -= dt;
    if (!speed && this.wispIn < 0) {
      this.wispIn = 0.7;
      steam(0.5);
    }
    this.bellIn -= dt;
    if (this.bellIn < 0) {
      this.bellIn = BELL;
      const c = player.physics,
        bell = clamp(1 - this.world.crossings.bell(c.x, c.z) / 90, 0, 1) ** 2;
      if (bell > 0.01) sound.bell(bell);
    }
  }
}
