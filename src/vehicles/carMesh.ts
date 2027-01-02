import * as THREE from 'three';
import { Batch } from '../graphics/batch';
import { axlesOf, carParts } from './carParts';
import { CAR_CATALOG, type CarSpec, type Seat } from './catalog';
import { Cockpit } from './cockpit';
import { cutStripes, cutThings, type Extras, makeExtras } from './extras';
import { lampSpots } from './lampSpots';
import { closed } from './loft';
import type { Surroundings } from './looseMotion';
import {
  brakeMaterial,
  dark,
  detail,
  glass,
  LINING,
  type Lining,
  lamps,
  PAINT_FINISH,
  plateMaterial,
  shiny,
  underneath,
} from './materials';
import { NO_PAINT } from './splats';
import { stretchedZ } from './stretch';
import { type Crash, type Extra, type Ride, Wreck } from './wreck';
import type { PieceId } from './wreckParts';
import { wreckParts } from './wreckParts';

export interface CarMotion {
  speed: number;
  /** How fast the wheels turn, if that is not the speed of the car. */
  wheels?: number;
  steer: number;
  braking: boolean;
  /** Which indicators blink: 1 left, -1 right. */
  indicates?: -1 | 0 | 1;
  yawRate?: number;
  /** In the air. */
  high?: boolean;
}

const MOTION = new THREE.Vector3();
/** A stick with a ball at the top, the same for every car that has one. */
let stick: THREE.BufferGeometry | undefined;
const antennaShape = () => {
  stick ??= new Batch()
    .cylinder(0x222222, 0.008, 0.014, 0.6, 0, 0, 0, 6)
    .ball(0xf2553d, 0.07, 0, 0.62, 0, 14)
    .geometry()!;
  return stick;
};

/** Seconds for once on and off, as every indicator does. */
const BLINK = 0.72;
const ORANGE = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff6a00).multiplyScalar(1.25) });
/** One shape for the lamps of all cars. */
const SIGNAL = new THREE.SphereGeometry(0.1, 10, 7).scale(1, 0.75, 0.6);

/** One car on the road: shared shapes, its own paint, wheels that turn, a wreck after a crash, and an inside when it is needed. */
export class CarMesh {
  readonly root = new THREE.Group();
  /** Leans and squats, the wheels stay on the road. */
  readonly body = new THREE.Group();
  private wheels: { hub: THREE.Group; spin: THREE.Group; front: boolean }[] = [];
  private brakes = brakeMaterial();
  private paint: THREE.MeshPhysicalMaterial;
  private antenna?: THREE.Object3D;
  /** Of the antenna. */
  private bend = 0;
  /** The side of the lost wheel. */
  private lean = 0;
  /** Everything that a crash replaces with shapes that can break. */
  private readonly whole: THREE.Object3D[] = [];
  private readonly extras: Extra[] = [];
  /** Only there from the first crash until the repair. */
  wreck?: Wreck;
  /** The wheel that fell off, and how far the car leans to that corner. */
  private lost?: THREE.Group;
  private sag = 0;
  private sitting = false;
  private readonly lining: Lining[] = [];
  private readonly outside: THREE.Object3D[] = [];
  private readonly interior: THREE.Mesh;
  /** The inside with somebody at the wheel. All cars of a kind share it. */
  private readonly taken: THREE.BufferGeometry;
  private empty?: THREE.BufferGeometry;
  private readonly spot: THREE.Mesh;
  private readonly seat: Seat;
  /** What was put onto it in the tuning shop. */
  private readonly extra?: Extras;
  /** Something on the roof that turns. */
  private readonly spins?: THREE.Object3D;
  private inside?: Cockpit;

  constructor(
    readonly spec: CarSpec,
    color: number,
  ) {
    this.paint = new THREE.MeshPhysicalMaterial({ color, ...PAINT_FINISH });
    const p = carParts(spec),
      skin = [this.paint, glass, dark];
    const put = (g: THREE.BufferGeometry | undefined, m: THREE.Material | THREE.Material[], shadow = false) => {
      if (!g) return;
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = shadow;
      mesh.receiveShadow = shadow;
      this.whole.push(mesh);
      this.body.add(mesh);
    };
    put(p.shell && closed(p.shell), skin, true);
    put(p.cabin && closed(p.cabin), skin, true);
    put(p.painted, this.paint);
    put(p.detail, detail, true);
    this.seat = p.seat;
    // The same shell seen from within: pillars, roof and doors. Glass is left out.
    for (const g of [p.shell, p.cabin])
      if (g) {
        const m = new THREE.Mesh(closed(g), LINING);
        this.lining.push({ mesh: m, open: g });
        this.body.add(m);
      }
    if (p.windows) {
      const m = new THREE.Mesh(p.windows, shiny);
      this.outside.push(m);
      this.body.add(m);
    }
    put(p.shiny, shiny);
    put(p.lamps, lamps());
    put(p.brakes, this.brakes);
    put(p.plates, plateMaterial());
    this.interior = new THREE.Mesh(p.interior, detail);
    this.body.add(this.interior);
    this.taken = p.interior;
    this.spot = new THREE.Mesh(new THREE.PlaneGeometry(spec.width * 1.75, spec.length * 1.6), underneath());
    this.spot.name = NO_PAINT;
    this.spot.rotation.x = -Math.PI / 2;
    this.spot.position.y = 0.025;
    this.root.add(this.spot);

    const extras = makeExtras(spec, p, this.paint);
    // Not with the whole car: a wing and a hat are still there after a crash. Stripes get dents, so the wreck has its own.
    for (const o of extras?.body ?? []) this.body.add(o);
    this.extra = extras;
    for (const o of extras?.road ?? []) this.root.add(o);
    this.spins = extras?.spins;
    const { wheels, antenna } = CAR_CATALOG[spec.id],
      x = spec.width / 2 - wheels.inset;
    for (const sx of [-1, 1])
      for (const z of axlesOf(spec)) {
        const hub = new THREE.Group(),
          spin = new THREE.Group(),
          tyre = new THREE.Mesh(p.wheel, detail);
        tyre.castShadow = true;
        spin.add(tyre, new THREE.Mesh(p.rim, extras?.rims ?? shiny));
        if (extras?.tyre) spin.add(new THREE.Mesh(extras.tyre, detail));
        hub.position.set(sx * x, spec.wheelRadius, z);
        hub.add(spin);
        this.wheels.push({ hub, spin, front: z > 0 });
        this.root.add(hub);
      }
    if (antenna) {
      // It swings while driving.
      this.antenna = new THREE.Mesh(antennaShape(), detail);
      this.antenna.castShadow = this.antenna.receiveShadow = true;
      const [ax, ay, az] = antenna;
      this.antenna.position.set(ax, ay, stretchedZ(az, spec.stretch, p.dough));
      this.body.add(this.antenna);
    }
    this.tilt.z = this.body.position.y = spec.lift ?? 0;
    this.root.add(this.body);
  }

  /** Somebody parks it, and nobody sits at the wheel. */
  set driverless(yes: boolean) {
    if (yes && !this.empty) {
      const { attributes, index, userData } = this.taken;
      this.empty = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(attributes)) this.empty.setAttribute(name, a);
      this.empty.setIndex(index);
      this.empty.setDrawRange(0, userData.empty);
    }
    this.interior.geometry = yes && this.empty ? this.empty : this.taken;
  }
  /** The inside is only built when somebody wants to sit there. */
  get cockpit(): Cockpit {
    if (!this.inside) {
      this.inside = new Cockpit(this.spec, this.seat, this.paint);
      this.inside.group.visible = false;
      this.body.add(this.inside.group);
    }
    return this.inside;
  }
  sitInside(on: boolean) {
    this.sitting = on;
    if (on || this.inside) this.cockpit.group.visible = on;
    this.showParts();
    if (this.antenna) this.antenna.visible = !on;
  }
  private showParts() {
    const { sitting, wreck } = this;
    for (const m of this.whole) m.visible = !wreck;
    // The windows are clear, so the inside of the roof is also seen from outside.
    for (const { mesh, open } of this.lining) {
      mesh.visible = !wreck;
      mesh.geometry = sitting ? open : closed(open);
    }
    // Whoever drove a broken car has got out.
    this.interior.visible = !sitting && !wreck?.broken;
    // From inside one sees what is on the bonnet as well.
    const { body = [], stripes, loose = [], duck } = this.extra ?? {};
    // A wreck has its own of what is painted or screwed on.
    for (const o of body)
      o.visible = !(wreck && (o === stripes || (o instanceof THREE.Mesh && loose.includes(o.geometry))));
    if (duck) {
      if (sitting && !duck.inside) duck.mesh.visible = false;
      duck.mesh.scale.y = (sitting && duck.inside) || 1;
    }
    for (const m of this.outside) m.visible = !sitting && !wreck;
    wreck?.sitInside(sitting);
  }

  /** Something extra on the body, such as the stripes of a police car. With `piece` it sits on a door and goes with it. */
  decorate(shape: THREE.BufferGeometry, material: THREE.Material, piece?: PieceId) {
    this.extras.push({ shape, material, piece });
    const mesh = new THREE.Mesh(shape, material);
    mesh.castShadow = mesh.receiveShadow = true;
    this.whole.push(mesh);
    this.body.add(mesh);
  }

  setColor(hex: number) {
    this.paint.color.set(hex);
    this.wreck?.setColor(this.paint.color);
  }

  // ---- Crashes ----------------------------------------------------------------------------------

  get broken() {
    return this.wreck?.broken ?? false;
  }
  /** `vx`, `vz` is how fast the car was: what falls off flies on. */
  crash(crash: Crash, vx: number, vz: number, around: Surroundings) {
    if (!this.wreck) {
      const { stripes, loose = [], duck } = this.extra ?? {},
        { pieces } = wreckParts(this.spec),
        painted = stripes
          ? cutStripes(stripes.geometry, pieces).map((s) => ({ ...s, material: stripes.material, painted: true }))
          : [],
        // The engine is drawn from its own foot, and a wreck knows only the car.
        screwed = loose.flatMap((g) => {
          const engine = duck && g === duck.mesh.geometry;
          return cutThings(engine ? g.clone().translate(0, duck.base, 0) : g, pieces).map((s) => ({
            ...s,
            material: detail,
            duck: engine ? { base: duck.base, inside: duck.inside } : undefined,
          }));
        });
      this.wreck = new Wreck(this.spec, this.paint, this.brakes, around, [...this.extras, ...painted, ...screwed]);
      this.body.add(this.wreck.group);
      this.showParts();
    }
    this.wreck.hit(crash, MOTION.set(vx, 0, vz));
  }
  /** Now it does not go any more: doors, bonnet and boot fly open, and a back wheel rolls away. */
  breakDown(left: number, vx: number, vz: number) {
    const { wreck, spec } = this;
    if (!wreck || wreck.broken) return;
    const side = left < 0 ? -1 : 1,
      { hub, spin } = this.wheels.find((w) => !w.front && Math.sign(w.hub.position.x) === side)!;
    wreck.breakDown(side, MOTION.set(vx, 0, vz));
    this.showParts();
    this.root.updateWorldMatrix(true, true);
    const loose = new THREE.Group();
    spin.matrixWorld.decompose(loose.position, loose.quaternion, loose.scale);
    loose.add(...spin.children.map((c) => c.clone()));
    hub.visible = false;
    this.lost = hub;
    wreck.wheelHome = spin.matrixWorld;
    wreck.loseWheel(loose, side, spec.wheelRadius, CAR_CATALOG[spec.id].wheels.width, MOTION);
  }
  /** As good as new. */
  repair() {
    this.wreck?.dispose();
    this.wreck = undefined;
    if (this.lost) this.lost.visible = true;
    this.lost = undefined;
    this.showParts();
  }

  update(
    { speed, wheels = speed, steer, braking, yawRate = 0, high = false, indicates = 0 }: CarMotion,
    dt: number,
    time: number,
  ) {
    const broken = this.broken;
    this.wheels.forEach(({ hub, spin, front }, i) => {
      spin.rotation.x += (wheels / this.spec.wheelRadius) * dt;
      if (front) hub.rotation.y = -steer * 0.5;
      // The wheels of a wreck point in all directions.
      const side = Math.sign(hub.position.x);
      hub.rotation.z = broken
        ? side * (front ? 0.42 : 0.24) + Math.sin(time * 11 + i) * Math.min(0.1, Math.abs(speed) * 0.03)
        : 0;
      if (broken && front) hub.rotation.y = side * 0.35;
    });
    // Without a wheel the car rests on its corner.
    const corner = this.lost && Math.sign(this.lost.position.x);
    if (corner) this.lean = corner;
    this.sag += ((corner ? 1 : 0) - this.sag) * Math.min(1, dt * 9);
    const drop = this.sag * this.spec.wheelRadius;
    this.tilt.set(-drop * 0.13, -this.lean * drop * 0.36, (this.spec.lift ?? 0) - drop * 0.22);
    // The wind turns it, and a little of it is always there.
    if (this.spins) this.spins.rotation.y += (1.5 + Math.abs(speed) * 1.1) * dt;
    this.wreck?.update(dt, { speed, yawRate, time } satisfies Ride);
    // A wreck warns the others.
    const blink = broken && Math.sin(time * 9) > 0;
    this.brakes.emissiveIntensity = braking && !broken ? 3 : blink ? 3.5 : 0.25;
    this.indicate(broken ? 0 : indicates, time);
    // In the air nothing is dark below the car.
    this.spot.visible = !high;
    if (this.antenna) {
      this.bend += (-speed * 0.02 - this.bend) * Math.min(1, dt * 5);
      this.antenna.rotation.x = this.bend + Math.sin(time * 17) * Math.min(0.12, Math.abs(speed) * 0.02);
      this.antenna.rotation.z = Math.sin(time * 13) * 0.05 + (broken ? 0.9 : 0);
    }
  }
  private signals?: Record<-1 | 1, THREE.Group>;
  /** Made for the first time when somebody turns: most cars that are built never do. */
  private indicate(side: -1 | 0 | 1, time: number) {
    if (!side && !this.signals) return;
    this.signals ??= { 1: this.signal(1), [-1]: this.signal(-1) };
    const on = time % BLINK < BLINK * 0.55;
    for (const s of [-1, 1] as const) this.signals[s].visible = on && s === side;
  }
  private signal(side: -1 | 1) {
    const { head, tail } = lampSpots(this.spec),
      both = new THREE.Group();
    for (const [{ side: x, y, z }, end] of [
      [head, 1],
      [tail, -1],
    ] as const) {
      const lamp = new THREE.Mesh(SIGNAL, ORANGE);
      lamp.name = NO_PAINT;
      lamp.position.set(side * (x + 0.15), y - 0.03, z + end * 0.02);
      both.add(lamp);
    }
    this.body.add(both);
    return both;
  }
  /** How a wreck hangs on its corner: turn around x and z, and height. */
  readonly tilt = new THREE.Vector3();

  /** The shapes are shared with other cars, only the paint belongs to this one. */
  dispose() {
    this.root.removeFromParent();
    this.wreck?.dispose();
    this.inside?.dispose();
    this.spot.geometry.dispose();
    this.paint.dispose();
    this.brakes.dispose();
    this.extra?.dispose();
  }
}
