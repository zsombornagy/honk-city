import type * as THREE from 'three';
import type { CarSpec } from '../vehicles/catalog';
import type { CountryTraffic } from '../world/countryTraffic';
import { type MovingBody, wholeOf } from '../world/motion';
import type { Traffic } from '../world/traffic';
import { type Paintable, PaintGun } from './paintGun';
import type { PlayerCar } from './playerCar';
import type { PoliceSystem } from './policeSystem';
import type { Rides } from './rides';
import type { ThiefSystem } from './thiefSystem';
import type { Together } from './together/together';

type At = { x: number; y: number; z: number };
interface Everybody {
  readonly player: PlayerCar;
  readonly traffic: Traffic;
  readonly countryTraffic: CountryTraffic;
  readonly police: PoliceSystem;
  readonly thief: ThiefSystem;
  readonly together: Together;
  readonly rides?: Rides;
}
/** All cars of the world, whoever drives them, as the different parts of the game want to know them. */
export class Neighbours {
  constructor(private readonly all: Everybody) {}

  /** Those that drive calmly on the roads. */
  private get calm() {
    return [...this.all.traffic.cars, ...this.all.countryTraffic.cars];
  }
  private get pursuit() {
    return [...this.all.police.police.cars, this.all.thief.thief.car];
  }
  /** Cars that do not stop for anybody. */
  get reckless(): At[] {
    const { rides, together } = this.all,
      cars: At[] = [...this.pursuit.filter((c) => c.visible), ...together.reckless];
    // In the train the player bumps them.
    return rides && !rides.train.aboard ? [...cars, rides.train.nose] : cars;
  }
  /** Everything that gets paint on it: other players, and every car. */
  get paintable(): Paintable[] {
    const car = ({ x, y, z }: At, thing: THREE.Object3D): Paintable => ({
      target: { x, y: PaintGun.middle(y) - 0.5, z, r: 2.5, plain: true },
      thing,
    });
    return [
      ...this.all.together.paintable,
      ...[...this.calm, ...this.pursuit]
        .filter((c) => c.mesh.root.visible && c.mesh.root.parent)
        .map((c) => car(c, c.mesh.root)),
    ];
  }
  /** Every car near by that stands on the ground here, from bumper to bumper: people walk around them. */
  get inTheWay(): MovingBody[] {
    const { player, together } = this.all,
      { physics, spec, ride } = player,
      all = together.nearCars.map((o) => o.whole),
      add = (car: CarSpec, { x, y, z, yaw }: At & { yaw: number }) =>
        all.push(wholeOf(car, { x, y, z, yaw, vx: 0, vz: 0 }));
    if (!ride) add(spec, physics);
    for (const d of this.calm) if (d.mesh.root.visible) add(d.mesh.spec, d);
    // They do not stay on the road, so their speed counts as well.
    for (const c of [...this.pursuit, ...together.reckless])
      if (c.visible) all.push(wholeOf(c.spec, { ...c, vx: Math.sin(c.yaw) * c.speed, vz: Math.cos(c.yaw) * c.speed }));
    return all;
  }
}
