import * as THREE from 'three';
import { Batch } from '../graphics/batch';
import { axlesOf, carParts } from './carParts';
import { CAR_CATALOG, type CarSpec, type Seat } from './catalog';
import { Cockpit } from './cockpit';
import { Dents } from './dents';
import { dark, detail, edges, glass, headliner, lamps, nothing, plateMaterial, shiny } from './materials';

/** One car on the road: shared shapes, its own paint, wheels that turn, dents, and an inside when it is needed. */
export class CarMesh {
  readonly root = new THREE.Group();
  /** Leans and squats, the wheels stay on the road. */
  readonly body = new THREE.Group();
  private wheels: { hub: THREE.Group; spin: THREE.Group; front: boolean }[] = [];
  private brakes = new THREE.MeshStandardMaterial({
    color: 0xa01018,
    emissive: 0xff1808,
    emissiveIntensity: 0.15,
    roughness: 0.15,
  });
  private paint: THREE.MeshPhysicalMaterial;
  private antenna?: THREE.Object3D;
  private lean = 0;
  readonly dents = new Dents(this.body, (o) => o === this.antenna);
  /** A broken car has a crooked wheel. */
  broken = false;
  private readonly lining: THREE.Object3D[] = [];
  private readonly outside: THREE.Object3D[] = [];
  private readonly seat: Seat;
  private inside?: Cockpit;

  constructor(
    readonly spec: CarSpec,
    color: number,
  ) {
    this.paint = new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.42,
      metalness: 0.15,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
    });
    const p = carParts(spec),
      skin = [this.paint, glass, dark];
    const put = (g: THREE.BufferGeometry | undefined, m: THREE.Material | THREE.Material[], shadow = false) => {
      if (!g) return;
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = shadow;
      mesh.receiveShadow = shadow;
      this.body.add(mesh);
    };
    put(p.shell, skin, true);
    put(p.cabin, skin, true);
    put(p.painted, this.paint);
    put(p.detail, detail, true);
    this.seat = p.seat;
    // The same shell seen from within: pillars, roof and doors. Glass is left out.
    for (const g of [p.shell, p.cabin])
      if (g) {
        const m = new THREE.Mesh(g, [headliner, nothing, edges]);
        m.visible = false;
        this.lining.push(m);
        this.body.add(m);
      }
    if (p.windows) {
      const m = new THREE.Mesh(p.windows, shiny);
      this.outside.push(m);
      this.body.add(m);
    }
    put(p.shiny, shiny);
    put(p.lamps, lamps);
    put(p.brakes, this.brakes);
    put(p.plates, plateMaterial());

    const { wheels, antenna } = CAR_CATALOG[spec.id],
      x = spec.width / 2 - wheels.inset;
    for (const sx of [-1, 1])
      for (const z of axlesOf(spec)) {
        const hub = new THREE.Group(),
          spin = new THREE.Group(),
          tyre = new THREE.Mesh(p.wheel, detail);
        tyre.castShadow = true;
        spin.add(tyre, new THREE.Mesh(p.rim, shiny));
        hub.position.set(sx * x, spec.wheelRadius, z);
        hub.add(spin);
        this.wheels.push({ hub, spin, front: z > 0 });
        this.root.add(hub);
      }
    if (antenna) {
      // With a ball at the top; it swings while driving.
      const a = new Batch();
      a.cylinder(0x222222, 0.008, 0.014, 0.6, 0, 0, 0, 6).ball(0xf2553d, 0.07, 0, 0.62, 0, 14);
      this.antenna = a.mesh(detail)!;
      this.antenna.position.set(...antenna);
      this.body.add(this.antenna);
    }
    this.root.add(this.body);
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
    if (on || this.inside) this.cockpit.group.visible = on;
    for (const m of this.lining) m.visible = on;
    for (const m of this.outside) m.visible = !on;
    if (this.antenna) this.antenna.visible = !on;
  }

  setColor(hex: number) {
    this.paint.color.set(hex);
  }

  update(speed: number, steer: number, braking: boolean, dt: number, time: number) {
    for (const { hub, spin, front } of this.wheels) {
      spin.rotation.x += (speed / this.spec.wheelRadius) * dt;
      if (front) hub.rotation.y = -steer * 0.5;
    }
    this.wheels[3].hub.rotation.z = this.broken
      ? 0.42 + Math.sin(time * 11) * Math.min(0.12, Math.abs(speed) * 0.03)
      : 0;
    this.brakes.emissiveIntensity = braking ? 2.2 : 0.15;
    if (this.antenna) {
      this.lean += (-speed * 0.02 - this.lean) * Math.min(1, dt * 5);
      this.antenna.rotation.x = this.lean + Math.sin(time * 17) * Math.min(0.12, Math.abs(speed) * 0.02);
      this.antenna.rotation.z = Math.sin(time * 13) * 0.05;
    }
  }

  /** The shapes are shared with other cars, only the paint belongs to this one. */
  dispose() {
    this.root.removeFromParent();
    this.dents.repair();
    this.inside?.dispose();
    this.paint.dispose();
    this.brakes.dispose();
  }
}
