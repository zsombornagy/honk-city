import type { PoliceState } from '../../link/messages';
import { Track } from '../../link/track';
import type { GameContext } from '../context';
import type { PlayerCar } from '../playerCar';
import { PoliceCar } from '../pursuit/policeCar';

/** Seconds without news after which police cars are gone: whoever they chase has opened a menu, or got away. */
const GONE = 1;
/** Seconds between two bumps of the same car that are told. */
const PAUSE = 0.4;

interface Squad {
  cars: { car: PoliceCar; track: Track; pause: number }[];
  state: PoliceState;
  came: number;
}

/**
 * The police that chase somebody else. Their computer drives them. Here one sees and hears them, and can get in their way:
 * whoever rams one of them helps a friend.
 */
export class OthersPolice {
  private readonly squads = new Map<number, Squad>();
  /** A car of this player's police was hit so hard that it slides away. */
  onPush: (to: number, number: number, slide: number[]) => void = () => {};

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
  ) {}

  receive(from: number, state: PoliceState, now: number) {
    let squad = this.squads.get(from);
    if (!squad) {
      const cars = state.cars.map(() => ({ car: new PoliceCar(), track: new Track(), pause: 0 }));
      squad = { cars, state, came: now };
      for (const { car } of cars) {
        car.visible = false;
        this.game.stage.scene.add(car.mesh.root);
      }
      this.squads.set(from, squad);
    }
    if (state.t < squad.state.t) return;
    squad.state = state;
    squad.came = now;
    state.cars.forEach(([x, y, z, yaw, speed, turn], i) => {
      const c = squad.cars[i];
      if (!c || turn === undefined) return;
      const vx = Math.sin(yaw) * speed,
        vz = Math.cos(yaw) * speed;
      c.track.receive({ t: state.t, x, y, z, vx, vy: 0, vz, yaw, turn }, now);
    });
  }
  forget(from: number) {
    for (const { car } of this.squads.get(from)?.cars ?? []) car.mesh.dispose();
    this.squads.delete(from);
  }
  clear() {
    for (const from of [...this.squads.keys()]) this.forget(from);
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

  update(dt: number, now: number) {
    const { time } = this.game;
    for (const { cars, state, came } of this.squads.values())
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
  /** After the own car has moved. */
  bump(dt: number) {
    if (this.player.ride) return;
    for (const [from, { cars }] of this.squads)
      cars.forEach((c, i) => {
        c.pause -= dt;
        if (!c.car.visible) return;
        c.car.dizzy = 0;
        const hit = c.car.touch(this.player.chaseBody);
        if (!hit) return;
        this.player.hitChaser(hit, 0.35, false);
        if (c.car.dizzy <= 0 || c.pause > 0) return;
        c.pause = PAUSE;
        this.onPush(from, i, c.car.slide);
      });
  }
}
