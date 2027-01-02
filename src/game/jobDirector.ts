import * as THREE from 'three';
import { clamp, pick } from '../core/math';
import { clockText, metresText } from '../core/text';
import { MARKER_RADIUS, Marker } from '../effects';
import { suggestion } from '../rules/goals';
import {
  type Arrival,
  type Course,
  JOBS,
  Job,
  type JobDefinition,
  keepSlides,
  MEDAL_ICONS,
  type Medal,
  medalFor,
  medalTime,
  type Stop,
  slideMedal,
} from '../rules/jobs';
import { RingStay, SLOW } from '../rules/ringStay';
import {
  AIRPORT,
  BOARDING,
  directionOf,
  HONK_CITY,
  land,
  MAP_NAME,
  type Point,
  RAILWAY,
  STADIUM,
  STADIUM_RING,
} from '../world/plan';
import { duckMesh, shade } from '../world/props';
import type { GameContext } from './context';
import { type Kerbside, Passengers, TO_PAVEMENT } from './passengers';
import type { PlayerCar } from './playerCar';

/** Seconds in a ring until something happens. Long enough to see it fill up. */
const STOP_SECONDS = 0.9;
/** Seconds of water until a fire is out. */
const HOSE_SECONDS = 2.6;
/** How close to drive to something without stopping. */
const GATE_RADIUS = 4.2;
/** A pin on the map lies in the middle of the road, and nobody has to hit it exactly. */
const PIN_REACHED = 12;
/** Metres on a sign: nobody counts single ones. */
/** How much of its yellow the duck keeps when the car has its lights on: close to the car, and 60 m away. */
const DUCK_IN_HEADLIGHTS = [0.2, 0.6];
const roundMetres = (m: number) => Math.round(m / 10) * 10;

/** Where the arrow may lead: a ring, or a place to find. */
export interface Destination extends Point {
  icon: string;
  name: string;
  marker?: Marker;
  /** Height of the road, for a pin: another road may cross above or below. */
  y?: number;
  /** Put on the map by the player. It goes away when the car is there. */
  pin?: boolean;
}
/** A ring in the street where something begins: a job, or the garage when there is no job. */
export interface StartPoint extends Destination {
  job?: JobDefinition;
  /** Leads into a plane or a train. */
  board?: () => void;
  about: string;
  marker: Marker;
  /** Stays at the edge of the map when it is far away. */
  alwaysOnMap: boolean;
  /** There are several of this kind, and the list of things to do only has the nearest. */
  oneOf?: 'station';
  /** False after a visit, until the car has left the ring. */
  armed: boolean;
}

/**
 * Runs the jobs in the street: rings to start them, what happens at each stop, passengers, pay, and what the
 * player is told. The rules of each job are in rules/jobs.
 */
export class JobDirector {
  readonly startPoints: StartPoint[];
  current?: Job;
  /** All rings that can be seen at the moment. */
  get rings(): Marker[] {
    return [...this.startPoints.map((p) => p.marker), this.target].filter((m) => m.group.visible);
  }
  /** Where the arrow leads without a job, chosen in the list of things to do. */
  destination?: Destination;
  /** No rings: in a chase against the clock nobody may hide in the garage or behind a siren, and in a plane there are none. */
  closed = false;
  /** The way to the next stop in metres, for the texts. The navigator knows it. */
  distance: () => number = () => 0;
  /** The same to one place, or nothing as long as the way there is not known. */
  wayTo: (place: Point) => number | undefined = () => undefined;
  /** Somebody drove into the ring of the airport, or into that of a railway station. */
  onPlane: () => void = () => {};
  onTrain: (station: number) => void = () => {};
  /** Somebody drove into the ring in front of the stadium. */
  onStadium: () => void = () => {};
  /** Somebody drove into the ring of the garage. */
  onGarage: () => void = () => {};
  /** A job begins, moves on to its next stop, or ends. */
  onChange: (job: Job | undefined) => void = () => {};
  private readonly passengers: Passengers;
  readonly target = new Marker('📦', 0xf2553d);
  private readonly duck = duckMesh();
  /** Height of the road where it sits. */
  private duckFloor = 0;
  private chatPause = 0;

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
  ) {
    const { layout, stage } = game,
      garage = layout.garage.stop;
    const { taxiStand } = layout;
    this.passengers = new Passengers(
      HONK_CITY
        ? { x: taxiStand.x, y: 0, z: taxiStand.z - TO_PAVEMENT, dx: 0, dz: 1 }
        : this.kerbside({ spot: taxiStand, task: 'pickup' }),
    );
    this.startPoints = [
      ...JOBS.map((job): StartPoint => {
        const { x, z } = job.startsAt(layout),
          { icon, name, about, color, alwaysOnMap = false } = job;
        return {
          job,
          icon,
          name,
          about,
          x,
          z,
          alwaysOnMap,
          armed: true,
          marker: new Marker(icon, color).set(x, z, this.level(job.startsAt(layout)), game.ground),
        };
      }),
      {
        icon: '🔧',
        name: 'Greasy Garage',
        about: 'New cars, paint and horns.',
        x: garage.x,
        z: garage.z,
        alwaysOnMap: true,
        armed: true,
        marker: new Marker('🔧', 0x4aa8ff).set(garage.x, garage.z, this.level(garage), game.ground),
      },
      ...(HONK_CITY
        ? [
            {
              icon: '✈️',
              name: AIRPORT.name,
              about: 'Leave the car here and fly around the island.',
              x: BOARDING.x,
              z: BOARDING.z,
              alwaysOnMap: false,
              armed: true,
              board: () => this.onPlane(),
              marker: new Marker('✈️', 0x5ad0ff).set(BOARDING.x, BOARDING.z, BOARDING.y, game.ground),
            },
            {
              icon: '⚽',
              name: STADIUM.name,
              about: 'Two teams, two goals, one big ball. Against the computer, or with others.',
              x: STADIUM_RING.x,
              z: STADIUM_RING.z,
              alwaysOnMap: false,
              armed: true,
              board: () => this.onStadium(),
              marker: new Marker('⚽', 0x7ed957).set(STADIUM_RING.x, STADIUM_RING.z, STADIUM_RING.y, game.ground),
            },
            ...RAILWAY!.stations.map(
              ({ name, ring }, number): StartPoint => ({
                icon: '🚉',
                name: `${name} Station`,
                about: 'Leave the car here and drive the train around the island.',
                x: ring.x,
                z: ring.z,
                alwaysOnMap: false,
                armed: true,
                oneOf: 'station',
                board: () => this.onTrain(number),
                marker: new Marker('🚂', 0xffa24a).set(ring.x, ring.z, ring.y, game.ground),
              }),
            ),
          ]
        : []),
    ];
    this.duck.visible = false;
    this.duck.scale.setScalar(1.7);
    stage.scene.add(
      this.passengers.group,
      this.target.group,
      this.duck,
      ...this.startPoints.map((p) => p.marker.group),
    );
    player.bumped.on((speed, broken) => this.bump(speed, broken));
  }

  /** Where the player should drive now. */
  get next(): Point | undefined {
    if (this.current) return this.current.stop.spot;
    // A ring that was chosen before the chase waits until it is over.
    return this.closed && this.destination?.marker ? undefined : this.destination;
  }

  private near(p: Point & { y?: number }, radius = MARKER_RADIUS + 0.6, floor = 6) {
    const c = this.player.physics;
    // Not from the hill above when it is in a tunnel
    return Math.hypot(p.x - c.x, p.z - c.z) < radius && (p.y === undefined || Math.abs(p.y - c.y) < floor);
  }
  /** Height of the road at a stop. */
  private level({ x, y, z }: Point & { y?: number }): number {
    const { ground } = this.game;
    return y ?? (ground.hilly(x, z) ? ground.height(x, z) : 0);
  }
  /** The pavement next to a stop, or the edge of a country road. */
  private kerbside({ spot, building }: Stop): Kerbside {
    if (building && building.yaw === undefined) {
      const [dx, dz] = directionOf(building.facing);
      return { x: spot.x - dx * TO_PAVEMENT, y: 0, z: spot.z - dz * TO_PAVEMENT, dx, dz };
    }
    // Beside the lane, on the side of the house
    const yaw = spot.yaw === undefined ? (building?.yaw ?? Math.PI / 2) : spot.yaw + Math.PI / 2,
      dx = Math.sin(yaw),
      dz = Math.cos(yaw),
      out = (land.roads.near(spot.x, spot.z)?.road.half ?? 5) * 0.52 + 1.3,
      x = spot.x - dx * out,
      z = spot.z - dz * out;
    return { x, y: this.game.ground.height(x, z), z, dx, dz };
  }

  // ---- Every frame ------------------------------------------------------------------------------

  /** `begins`: a job can begin here now. Not behind a menu, because the car happens to stand in a ring. */
  update(dt: number, speed: number, begins = true) {
    const { hud, save, effects } = this.game,
      job = this.current,
      start = this.ringOfAStart(begins),
      stops = job && job.stop.task !== 'through' && job.stop.task !== 'ram',
      here = stops && this.stay.holds(job.stop, this.metresTo(job.stop.spot), MARKER_RADIUS) ? job.stop : start,
      hosing = here === job?.stop && job?.stop.task === 'hose',
      before = this.filled;
    // Outside of every ring the last one goes on draining, and is as large as before.
    if (here) {
      this.needed = hosing ? HOSE_SECONDS : STOP_SECONDS;
      this.filling = here === start ? start.marker : this.target;
    } else if (!this.standing) this.filling = undefined;
    const full = this.stay.update(dt, here, speed, this.needed);
    this.spraying = hosing && this.standing > 0.3 && speed < SLOW;
    // A little scale, up to the moment when it is full
    if (here && Math.floor(this.filled * 4) > Math.floor(before * 4)) this.game.sound.fills(this.filled);
    if (full && here === start) {
      this.begin(start!);
      return;
    }
    if (job) {
      job.update(dt);
      const { task, spot } = job.stop;
      if (task === 'through') {
        if (this.near(spot, job.definition.gateRadius ?? GATE_RADIUS)) this.arrive(job);
      } else if (full) {
        this.pop(this.target);
        this.arrive(job);
      } else if (task === 'hose')
        effects.fire.power = clamp(1.1 - (this.filling === this.target ? this.filled : 0), 0.05, 1);
      if (this.current) this.showProgress(job);
      this.chat(job, dt);
    } else if (this.destination?.pin && this.near(this.destination, PIN_REACHED, 4)) {
      this.destination = undefined;
      this.game.sound.coin(1);
      hud.toast('📍 Here we are!', 'This is where you put the pin.', true, 3);
    } else if (this.closed) {
      // The police say how the chase goes, in the same place.
    } else if (this.destination) {
      hud.showJob(
        `${this.destination.icon} ${this.destination.name}`,
        `${metresText(roundMetres(this.distance()))}${this.destination.marker ? ' · stop in the glowing ring' : ' to go'}`,
      );
    } else {
      const goal = suggestion(save, HONK_CITY);
      if (goal) {
        const [n, max] = goal.progress(save);
        hud.showJob('Free driving', `${goal.icon} ${goal.title}  (${Math.min(n, max)}/${max})`);
      } else hud.showJob('Free driving', `🏆 You did everything! You rule ${MAP_NAME}.`);
    }
    this.useHose(this.spraying, dt);
  }
  /** Seconds in a ring that count, and how full it is, 0..1. */
  get standing() {
    return this.stay.seconds;
  }
  private get filled() {
    return Math.min(1, this.stay.seconds / this.needed);
  }
  private readonly stay = new RingStay();
  private needed = STOP_SECONDS;
  /** The water of the fire engine is on. */
  private spraying = false;
  /** The ring that fills up now. */
  private filling?: Marker;
  /** Metres to the middle of a ring. Endless from the hill above when that is in a tunnel. */
  private metresTo(p: Point & { y?: number }) {
    const c = this.player.physics;
    return p.y !== undefined && Math.abs(p.y - c.y) > 6 ? Infinity : Math.hypot(p.x - c.x, p.z - c.z);
  }
  /** Where something could begin now. Rings of jobs are only there without a job; the garage is always open. */
  private ringOfAStart(begins: boolean): StartPoint | undefined {
    let here: StartPoint | undefined;
    for (const p of this.startPoints) {
      p.marker.group.visible = !this.closed && (!this.current || !(p.job || p.board));
      const metres = this.metresTo(p);
      if (RingStay.left(metres, MARKER_RADIUS)) p.armed = true;
      else if (!this.stay.holds(p, metres, MARKER_RADIUS)) continue;
      // Whoever is caught in a ring did not come for the job.
      else if (this.closed) p.armed = false;
      else if (p.armed && begins && p.marker.group.visible) here = p;
    }
    return here;
  }
  private begin(p: StartPoint) {
    p.armed = false;
    if (this.destination === p) this.destination = undefined;
    this.pop(p.marker);
    if (p.job) this.start(p.job);
    else if (p.board) p.board();
    else this.onGarage();
  }
  /** The ring is full: a wave of its light runs outwards. */
  private pop({ group, color }: Marker) {
    this.game.effects.wave.start(group.position, MARKER_RADIUS * group.scale.x, color);
  }
  private useHose(spraying: boolean, dt: number) {
    const {
        effects: { hose, fire },
        sound,
        stage,
        time,
      } = this.game,
      c = this.player.physics;
    hose.mesh.visible = false;
    if (spraying) hose.spray(new THREE.Vector3(c.x, c.y + this.player.spec.hoseHeight, c.z), fire.center, time);
    sound.level('hose', spraying ? 0.6 : 0, dt);
    sound.level(
      'fire',
      fire.group.visible ? 0.8 * clamp(1.2 - fire.center.distanceTo(stage.camera.position) / 45, 0, 1) * fire.power : 0,
      dt,
    );
  }
  /** Moving pictures, also while nobody plays. */
  animate(dt: number, time: number) {
    if (this.duck.visible) {
      this.duck.rotation.y = time * 1.4;
      this.duck.position.y = this.duckFloor + Math.abs(Math.sin(time * 5)) * 0.5;
    }
    const eye = this.game.stage.camera.position;
    for (const m of [...this.startPoints.map((p) => p.marker), this.target])
      m.update(time, m === this.filling ? this.filled : 0, eye);
    this.passengers.update(dt, time, this.player.physics);
  }
  /** The ring at the next stop. It follows a stop that moves. */
  placeTarget() {
    if (this.current) {
      const { spot } = this.current.stop;
      this.target.set(spot.x, spot.z, this.level(spot), this.game.ground);
    } else this.target.group.visible = false;
  }

  /** The hour has changed, perhaps while the game stands still. */
  light(lamps: number) {
    if (!this.duck.visible) return;
    const [near, far] = DUCK_IN_HEADLIGHTS,
      part = clamp((this.metresTo(this.duck.position) - 15) / 45, 0, 1);
    const lit = near + (far - near) * part,
      // The lamps come on slowly, and long before they are at their full strength the yellow is too bright.
      on = clamp(lamps * 8, 0, 1);
    // In steps, because every one paints it again
    shade(this.duck, Math.round((1 + (lit - 1) * on) * 20) / 20);
  }

  // ---- From the start to the end ----------------------------------------------------------------

  start(definition: JobDefinition) {
    const { layout, save, sound, hud } = this.game;
    const job = new Job(definition, {
      layout,
      from: this.player.physics,
      level: definition.level?.(save.stats),
    });
    this.current = job;
    this.destination = undefined;
    sound.fanfare();
    const { title, text } = definition.announce(job);
    hud.toast(title, text, true, 4.5);
    if (job.riders) {
      this.passengers.enterFromTaxiSign(job.riders);
      sound.door();
      this.chatPause = 6;
    }
    this.target.group.visible = true;
    this.prepareStop(job);
  }
  /** Sets the scene at the next stop: somebody waits, a house burns, a duck sits on the road. */
  private prepareStop(job: Job) {
    const { definition, stop } = job,
      { icon, size = 1, beam = true } = definition.marker(stop);
    this.target.show(icon, size, beam);
    if (stop.task === 'pickup') this.passengers.wait(this.kerbside(stop), definition.riderSize);
    if (stop.task === 'hose') this.game.effects.fire.light(stop.building!);
    this.duck.visible = definition.shows === 'duck';
    if (this.duck.visible) {
      this.duckFloor = this.level(stop.spot);
      this.duck.position.set(stop.spot.x, this.duckFloor, stop.spot.z);
    }
    this.onChange(job);
  }

  arrive(job: Job) {
    const { save, sound } = this.game,
      { definition } = job,
      ridersBefore = job.riders;
    const arrival = job.arrive(),
      { stop } = arrival,
      left = ridersBefore - job.riders;
    this.showThanks(arrival);
    if (stop.task === 'pickup') {
      sound.door();
      this.passengers.enter();
      this.chatPause = 5;
    } else if (arrival.pay && !definition.course) this.pay(job, arrival);
    else sound.coin(job.index);
    if (stop.task === 'hose') this.putOutFire();
    if (stop.task === 'dropoff') {
      this.passengers.leave(left, this.kerbside(stop), definition.riderSize);
      sound.door();
    }
    if (stop.task !== 'pickup') definition.count?.(save.stats, { stop, perfect: arrival.perfect, riders: left });
    if (arrival.done) this.finish(job, arrival);
    else this.prepareStop(job);
    this.game.store();
  }
  private showThanks({ say, stop }: Arrival) {
    if (!say) return;
    const { x, y, z } = this.kerbside(stop);
    this.game.hud.say(say, new THREE.Vector3(x, y + 3, z), 3.5);
  }
  private pay({ definition }: Job, { pay, tip, stars, done }: Arrival) {
    const { save, sound, hud } = this.game,
      { thanks, shows } = definition;
    save.money += pay + tip;
    sound.coin(stars);
    if (shows === 'duck') sound.horn('duck', 0.7);
    // The last stop and the whole job are one message: two amounts at once look like two rewards.
    if (done) return;
    hud.toast(
      `${thanks ?? '⭐'.repeat(stars)} +${pay + tip} coins`,
      thanks ? '' : tip ? `with a tip of ${tip}` : 'no tip this time',
    );
  }
  private putOutFire() {
    const { fire, puffs } = this.game.effects;
    fire.group.visible = false;
    for (let i = 0; i < 14; i++)
      puffs.add(fire.center.x + (i % 5) - 2, fire.floor + 1 + (i % 4), fire.center.z + (i % 3) - 1, 2);
  }

  private finish(job: Job, { pay, tip }: Arrival) {
    const { definition } = job,
      { save, sound } = this.game;
    definition.countFinished?.(save.stats);
    if (definition.course) this.finishRace(job, definition.course);
    sound.cheer();
    const last = pay + tip,
      tipped = tip ? `with a tip of ${tip}` : '';
    this.end(
      definition.finished,
      job.earned,
      job.earned > last && last ? `the last stop ${last}${tip ? `, ${tipped}` : ''}` : tipped,
    );
  }
  private finishRace(job: Job, course: Course) {
    if (course.points) {
      this.finishSlides(job, course, course.points);
      return;
    }
    const { save, progress, hud } = this.game,
      { medal, time } = job,
      best = progress.times[course.id],
      record = !best || time < best;
    save.stats.races++;
    save.money += job.earned;
    progress.medals[course.id] = Math.max(progress.medals[course.id] ?? 0, medal);
    if (record) progress.times[course.id] = time;
    const next =
      medal < 3 &&
      `${medal ? 'The next medal is' : 'Bronze is'} under ${clockText(medalTime(course, job.length, (medal + 1) as Medal) + job.extra)}`;
    hud.toast(
      `${MEDAL_ICONS[medal] || '🏁'} ${clockText(time)}${record && best ? ' Your best time!' : ''}`,
      next || 'Gold!',
      true,
      5,
    );
  }
  private finishSlides(job: Job, course: Course, needs: readonly number[]) {
    const { save, progress, hud } = this.game,
      { medal } = job,
      got = keepSlides(job, save.stats),
      best = progress.points[course.id] ?? 0;
    save.money += job.earned;
    progress.medals[course.id] = Math.max(progress.medals[course.id] ?? 0, medal);
    progress.points[course.id] = Math.max(best, got);
    hud.toast(
      `${MEDAL_ICONS[medal] || '🌀'} ${got} points${best && got > best ? ' Your best!' : ''}`,
      medal === 3 ? 'Gold!' : `${medal ? 'The next medal is' : 'Bronze is'} for ${needs[2 - medal]}`,
      true,
      5,
    );
  }
  /** Finished or given up. */
  end(text: string, earned = 0, details = '') {
    const { effects, hud, sound } = this.game;
    if (earned) {
      sound.fanfare();
      hud.toast(`🎉 ${text}`, `You earned ${earned} coins${details && ` · ${details}`}`, true, 4.5);
    } else hud.toast(text);
    this.current = undefined;
    // Many jobs end where they start: only a new visit starts another round.
    for (const p of this.startPoints) if (!RingStay.left(this.metresTo(p), MARKER_RADIUS)) p.armed = false;
    this.target.group.visible = effects.fire.group.visible = this.duck.visible = false;
    this.passengers.sendHome();
    this.passengers.fillTaxiSign();
    this.onChange(undefined);
  }

  // ---- What the player hears and reads ----------------------------------------------------------

  private bump(speed: number, broken: boolean) {
    const job = this.current,
      fragile = job?.definition.fragile;
    job?.bump(speed);
    if (!job || !fragile || broken || speed <= 5) return;
    this.game.hud.toast(job.fragile ? fragile.warning : '💥 Ouch!', '', false, 1.4);
  }
  private chat(job: Job, dt: number) {
    const { chat } = job.definition;
    if (!job.riders || !chat) return;
    this.chatPause -= dt;
    if (this.chatPause >= 0) return;
    this.chatPause = 11 + Math.random() * 8;
    const c = this.player.physics,
      { hud, save, stage } = this.game;
    // From the seat next to the driver, or beside the car: above it, the text would cover the next crossing.
    const right = this.player.spec.width / 2 + 0.5;
    hud.say(pick(chat), new THREE.Vector3(), 3.4, () => {
      const { matrixWorld } = stage.camera;
      if (save.view === 'inside') return { at: new THREE.Vector3(0.5, -0.12, -1).applyMatrix4(matrixWorld) };
      const at = new THREE.Vector3().setFromMatrixColumn(matrixWorld, 0).multiplyScalar(right).add(c);
      return { at: at.setY(c.y + 1.3), beside: true };
    });
  }
  private showProgress(job: Job) {
    const { hud } = this.game,
      { definition, stop } = job,
      title = definition.title(job);
    if (definition.course) {
      hud.showJob(title, this.raceText(job, definition.course));
      return;
    }
    hud.showJob(title, this.stopText(stop), {
      time: job.left / (job.limit + job.extra),
      care: job.care,
      icon: job.fragile ? definition.fragile!.icon : undefined,
    });
  }
  private raceText(job: Job, course: Course) {
    if (course.points) {
      const got = job.points + job.sliding,
        next = slideMedal(course, got) + 1;
      return `${Math.round(got / 10) * 10} points${next > 3 ? ` · ${MEDAL_ICONS[3]}` : ` · ${MEDAL_ICONS[next]} for ${course.points[3 - next]}`}`;
    }
    const medal = medalFor(course, job.length, job.time - job.extra);
    return `${clockText(job.time)} · ${medal ? `${MEDAL_ICONS[medal]} until ${clockText(medalTime(course, job.length, medal) + job.extra)}` : 'keep going!'}`;
  }
  private stopText({ task, spot }: Stop) {
    if (task === 'hose' && this.spraying) return 'Hold still, the water is on!';
    return `${task === 'ram' || task === 'through' ? '' : `${spot.label} · `}${metresText(roundMetres(this.distance()))}`;
  }
}
