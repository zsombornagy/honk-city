import { type PoliceState, type PushMessage, short } from '../../link/messages';
import { Track } from '../../link/track';
import type { GameContext } from '../context';
import type { PlayerCar } from '../playerCar';
import { Helicopter } from '../pursuit/helicopter';
import type { Police } from '../pursuit/police';
import { PoliceCar } from '../pursuit/policeCar';
import { Spikes } from '../pursuit/roadBlock';

/** Seconds without news after which police cars are gone: whoever they chase has opened a menu, or got away. */
const GONE = 1;
/** Seconds between two bumps of the same car that are told. */
const PAUSE = 0.4;

/** The own police, for the others. */
export function policeNews({ active, arrest, cars, block, helicopter }: Police, now: number): PoliceState {
  return {
    kind: 'police',
    t: now,
    howls: active && !arrest,
    // The last number is the turn. Police steer so nervously that a guess with it would be worse than without.
    cars: cars.map((c) => (c.visible ? [c.x, c.y, c.z, c.yaw, c.speed, 0].map((v) => short(v, 3)) : [])),
    spikes: block.spikes.at.map((v) => short(v, 3)),
    flyer: helicopter.news.map((v) => short(v, 3)),
  };
}

interface Squad {
  cars: { car: PoliceCar; track: Track; pause: number }[];
  state: PoliceState;
  came: number;
  /** Made when somebody is wanted that much. */
  spikes?: Spikes;
  helicopter?: Helicopter;
}

/**
 * The police that chase somebody else. Their computer drives them. Here one sees and hears them, and can get in their way:
 * whoever rams one of them helps a friend.
 */
export class OthersPolice {
  private readonly squads = new Map<number, Squad>();

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
  ) {}

  receive(from: number, state: PoliceState, now: number) {
    let squad = this.squads.get(from);
    if (squad && state.t < squad.state.t) return;
    if (!squad) {
      squad = { cars: [], state, came: now };
      this.squads.set(from, squad);
    }
    while (squad.cars.length < state.cars.length) {
      const car = new PoliceCar();
      car.visible = false;
      this.game.stage.scene.add(car.mesh.root);
      squad.cars.push({ car, track: new Track(), pause: 0 });
    }
    squad.state = state;
    squad.came = now;
    state.cars.forEach((row, i) => {
      if (!row.length) return;
      const [x, y, z, yaw, speed, turn] = row;
      const vx = Math.sin(yaw) * speed,
        vz = Math.cos(yaw) * speed;
      squad.cars[i].track.receive({ t: state.t, x, y, z, vx, vy: 0, vz, yaw, turn }, now);
    });
  }
  forget(from: number) {
    const squad = this.squads.get(from);
    for (const { car } of squad?.cars ?? []) car.dispose();
    squad?.spikes?.mesh.removeFromParent();
    squad?.helicopter?.group.removeFromParent();
    this.squads.delete(from);
  }

  /** Everybody that can be seen. */
  get cars(): PoliceCar[] {
    return [...this.squads.values()].flatMap((s) => s.cars.filter(({ car }) => car.visible).map(({ car }) => car));
  }
  /** Metres to the nearest siren. */
  get siren(): number {
    const { x, z } = this.player.physics;
    return Math.min(
      Infinity,
      ...[...this.squads.values()]
        .filter((s) => s.state.howls)
        .flatMap((s) => s.cars.filter(({ car }) => car.visible).map(({ car }) => Math.hypot(car.x - x, car.z - z))),
    );
  }

  /** Every helicopter that is in the air for somebody else. */
  get flyers(): Helicopter[] {
    return [...this.squads.values()].flatMap(({ helicopter }) => (helicopter?.visible ? [helicopter] : []));
  }

  update(dt: number, now: number) {
    const { time } = this.game;
    for (const squad of this.squads.values()) {
      const { cars, state, came } = squad;
      this.showMore(squad, now - came < GONE, dt);
      cars.forEach(({ car, track }, i) => {
        const there = now - came < GONE && !!state.cars[i]?.length && track.known;
        if (car.visible !== there) car.visible = there;
        if (!there) return;
        Object.assign(car, track.at(now), { speed: state.cars[i][4] });
        car.mesh.root.position.set(car.x, car.y + 0.08, car.z);
        car.mesh.root.rotation.set(0, car.yaw, 0, 'YXZ');
        car.mesh.update({ speed: car.speed, steer: 0, braking: false }, dt, time);
        car.flash(time + i);
      });
    }
  }
  /** What is there besides cars. */
  private showMore(squad: Squad, there: boolean, dt: number) {
    const { spikes, flyer } = squad.state,
      { stage, ground, time } = this.game;
    if (spikes.length && !squad.spikes) {
      squad.spikes = new Spikes();
      stage.scene.add(squad.spikes.mesh);
    }
    squad.spikes?.lay(there ? spikes : []);
    if (flyer.length && !squad.helicopter) {
      squad.helicopter = new Helicopter();
      stage.scene.add(squad.helicopter.group);
    }
    if (there && flyer.length) squad.helicopter!.follow(flyer, ground.height(flyer[4] ?? 0, flyer[5] ?? 0), dt, time);
    else squad.helicopter?.leave();
  }
  /** After the own car has moved. Returns what the owners of these cars have to hear. */
  bump(dt: number): PushMessage[] {
    const pushes: PushMessage[] = [];
    if (this.player.ride) return pushes;
    for (const [from, { cars, spikes }] of this.squads) {
      // Spikes do not ask for whom they were laid.
      if (spikes?.crossed(this.player.chaseBody) && this.player.puncture())
        this.game.hud.toast('💨 Flat tyres!', '', true, 2);
      cars.forEach((c, i) => {
        c.pause -= dt;
        if (!c.car.visible) return;
        c.car.dizzy = 0;
        const hit = c.car.touch(this.player.chaseBody);
        if (!hit) return;
        this.player.hitChaser(hit, 0.35, false);
        if (c.car.dizzy <= 0 || c.pause > 0) return;
        c.pause = PAUSE;
        pushes.push({
          kind: 'push',
          to: from,
          what: 'police',
          number: i,
          slide: c.car.slide.map((v) => short(v)),
          harm: 0,
        });
      });
    }
    return pushes;
  }
}
