import * as THREE from 'three';
import { Batch } from '../graphics/batch';
import { KERB, type Layout, type PropKind } from './layout';
import type { CarLike } from './people';

const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });

/** Size of each thing, how much of the car's speed it takes, and how it looks. */
const KINDS: Record<PropKind, { r: number; heavy: number; draw: (b: Batch) => void }> = {
  cone: { r: 0.35, heavy: 0, draw: (b) => b.box(0xff6a2b, 0.7, 0.08, 0.7).cylinder(0xff6a2b, 0.07, 0.27, 0.8, 0, 0.08).cylinder(0xffffff, 0.15, 0.2, 0.2, 0, 0.38) },
  bin: { r: 0.45, heavy: 0.03, draw: (b) => b.cylinder(0x3f8f5f, 0.4, 0.34, 1).cylinder(0x2f6f49, 0.44, 0.44, 0.12, 0, 1).box(0xffffff, 0.3, 0.3, 0.02, 0, 0.45, 0.39) },
  hydrant: { r: 0.35, heavy: 0.06, draw: (b) => b.cylinder(0xe23d32, 0.2, 0.24, 0.75).ball(0xe23d32, 0.22, 0, 0.78, 0).cylinder(0xf5c542, 0.09, 0.09, 0.12, 0, 0.95).add(new THREE.CylinderGeometry(0.1, 0.1, 0.62, 8), 0xf5c542, 0, 0.52, 0, 0, 0, Math.PI / 2) },
  lamp: { r: 0.25, heavy: 0.1, draw: (b) => b.cylinder(0x3c4a5c, 0.09, 0.14, 5.4, 0, 0, 0, 8).box(0x3c4a5c, 0.12, 0.12, 1.9, 0, 5.3, 0.85).box(0xfff1b8, 0.34, 0.14, 0.7, 0, 5.2, 1.6) },
  mailbox: { r: 0.4, heavy: 0.03, draw: (b) => b.box(0xd8402f, 0.7, 1.1, 0.6, 0, 0.12).add(new THREE.CylinderGeometry(0.35, 0.35, 0.6, 14), 0xd8402f, 0, 1.22, 0, Math.PI / 2).box(0x2b2b31, 0.45, 0.08, 0.02, 0, 0.95, 0.31) },
  bench: { r: 0.75, heavy: 0.05, draw: (b) => b.box(0xb5753f, 1.9, 0.1, 0.55, 0, 0.45).box(0xb5753f, 1.9, 0.5, 0.08, 0, 0.6, -0.27).box(0x3c4a5c, 0.1, 0.45, 0.5, -0.75).box(0x3c4a5c, 0.1, 0.45, 0.5, 0.75) },
  crate: { r: 0.55, heavy: 0.02, draw: (b) => b.box(0xc98f4e, 1, 1, 1).box(0x9a6833, 1.04, 0.14, 1.04).box(0x9a6833, 1.04, 0.14, 1.04, 0, 0.87) },
  pin: { r: 0.42, heavy: 0, draw: (b) => b.add(new THREE.LatheGeometry([[0, 0], [0.24, 0], [0.36, 0.5], [0.3, 0.95], [0.14, 1.35], [0.13, 1.5], [0.2, 1.75], [0.14, 1.98], [0, 2.04]].map(([x, y]) => new THREE.Vector2(x, y)), 18), 0xfdfdf8).cylinder(0xd8402f, 0.155, 0.17, 0.09, 0, 1.3).cylinder(0xd8402f, 0.155, 0.15, 0.07, 0, 1.45) },
  duck: { r: 0.4, heavy: 0, draw: (b) => b.add(new THREE.SphereGeometry(0.42, 12, 9).scale(1, 0.75, 1.25), 0xffd23e, 0, 0.32, 0).ball(0xffd23e, 0.27, 0, 0.82, 0.3).add(new THREE.ConeGeometry(0.11, 0.26, 8), 0xff8a2b, 0, 0.78, 0.62, Math.PI / 2).ball(0x222222, 0.045, 0.12, 0.9, 0.51, 6).ball(0x222222, 0.045, -0.12, 0.9, 0.51, 6) },
};

interface Item {
  kind: PropKind; index: number; mesh: THREE.InstancedMesh;
  home: { x: number; z: number; yaw: number };
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  q: THREE.Quaternion; axis: THREE.Vector3; spin: number;
  state: 'home' | 'flying' | 'lying'; time: number;
}

export function duckMesh(): THREE.Mesh {
  const b = new Batch();
  KINDS.duck.draw(b);
  return b.mesh(material)!;
}

/** Everything in the street that can be knocked over. It all comes back when nobody is looking. */
export class Props {
  readonly group = new THREE.Group();
  private items: Item[] = [];
  private jets: { x: number; z: number; t: number }[] = [];
  private spray: THREE.Points;
  onKnock: (kind: PropKind, speed: number) => void = () => {};

  constructor(layout: Layout) {
    for (const kind of Object.keys(KINDS) as PropKind[]) {
      const list = layout.props.filter((p) => p.kind === kind), b = new Batch();
      KINDS[kind].draw(b);
      const mesh = new THREE.InstancedMesh(b.geometry()!, material, list.length);
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      list.forEach((p, index) => {
        const item: Item = { kind, index, mesh, home: p, x: p.x, y: KERB, z: p.z, vx: 0, vy: 0, vz: 0, q: new THREE.Quaternion(), axis: new THREE.Vector3(1, 0, 0), spin: 0, state: 'home', time: 0 };
        this.reset(item);
        this.items.push(item);
      });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(240 * 3), 3));
    this.spray = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xd8f3ff, size: 0.4, transparent: true, opacity: 0.8 }));
    this.spray.frustumCulled = false;
    this.group.add(this.spray);
  }

  private reset(i: Item) {
    i.x = i.home.x; i.y = KERB + 0.06; i.z = i.home.z;
    i.vx = i.vy = i.vz = i.spin = 0;
    i.q.setFromAxisAngle(UP, i.home.yaw);
    i.state = 'home';
    this.write(i);
  }
  private write(i: Item) {
    i.mesh.setMatrixAt(i.index, M.compose(P.set(i.x, i.y, i.z), i.q, ONE));
    i.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Returns how much of its speed the car keeps. */
  update(dt: number, car: CarLike): number {
    let keep = 1;
    const speed = Math.hypot(car.vx, car.vz);
    for (const i of this.items) {
      const dx = i.x - car.x, dz = i.z - car.z, d = Math.hypot(dx, dz), k = KINDS[i.kind];
      if (i.state !== 'flying' && d < k.r + car.r && car.y < 1.6 && speed > 1) {
        if (i.state === 'home') {
          this.onKnock(i.kind, speed);
          if (i.kind === 'hydrant') this.jets.push({ x: i.x, z: i.z, t: 0 });
          keep *= 1 - k.heavy;
        }
        const n = Math.max(d, 0.1);
        i.vx = car.vx * 1.05 + (dx / n) * (1.5 + speed * 0.2);
        i.vz = car.vz * 1.05 + (dz / n) * (1.5 + speed * 0.2);
        i.vy = Math.min(9, 1.5 + speed * 0.28) * (i.kind === 'lamp' ? 0.5 : 1);
        i.axis.set(i.vz, (Math.random() - 0.5) * speed, -i.vx).normalize();
        i.spin = Math.min(14, 2 + speed * 0.5) * (i.kind === 'lamp' ? 0.3 : 1);
        i.state = 'flying'; i.time = 0;
      }
      if (i.state === 'flying') {
        i.time += dt;
        if (i.kind === 'pin' && i.time < 1.5) this.tumble(i);
        i.vy -= 16 * dt;
        i.x += i.vx * dt; i.y += i.vy * dt; i.z += i.vz * dt;
        i.q.premultiply(Q.setFromAxisAngle(i.axis, i.spin * dt));
        if (i.y < 0.25) {
          i.y = 0.25;
          i.vy = Math.abs(i.vy) > 1.5 ? Math.abs(i.vy) * 0.4 : 0;
          const f = Math.exp(-4 * dt) * (i.vy ? 0.75 : 1);
          i.vx *= f; i.vz *= f; i.spin *= f;
        }
        if (i.y === 0.25 && i.vy === 0 && Math.hypot(i.vx, i.vz) < 0.3) { i.state = 'lying'; i.time = 0; }
        this.write(i);
      } else if (i.state === 'lying') {
        i.time += dt;
        if (i.time > (i.kind === 'pin' ? 8 : 25) && d > (i.kind === 'pin' ? 32 : 70)) this.reset(i);
      }
    }
    this.water(dt);
    return keep;
  }

  /** A flying pin takes the pins next to it along. */
  private tumble(i: Item) {
    const v = Math.hypot(i.vx, i.vz);
    if (v < 1.5) return;
    for (const o of this.items) {
      if (o.kind !== 'pin' || o.state !== 'home') continue;
      const dx = o.x - i.x, dz = o.z - i.z, d = Math.hypot(dx, dz) || 0.1;
      if (d > 0.8 || i.y > 1.5) continue;
      this.onKnock('pin', v);
      Object.assign(o, { vx: i.vx * 0.55 + (dx / d) * v * 0.45, vz: i.vz * 0.55 + (dz / d) * v * 0.45, vy: 1.5 + v * 0.15, spin: 3 + v * 0.4, state: 'flying', time: 0 });
      o.axis.set(o.vz, 0.2, -o.vx).normalize();
    }
  }

  private water(dt: number) {
    for (const j of this.jets) j.t += dt;
    this.jets = this.jets.filter((j) => j.t < 14).slice(-3);
    const p = this.spray.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const j = this.jets[i % 3];
      if (!j) { p.setXYZ(i, 0, -50, 0); continue; }
      const t = (j.t * 0.9 + i * 0.137) % 1.3, a = i * 2.4, strength = Math.min(1, (14 - j.t) / 3);
      p.setXYZ(i, j.x + Math.cos(a) * t * 1.6, Math.max(0, (9 * t - 7.2 * t * t) * strength), j.z + Math.sin(a) * t * 1.6);
    }
    p.needsUpdate = true;
  }
}
const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
