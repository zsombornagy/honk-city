import * as THREE from 'three';
import { Batch } from '../world/batch';
import type { BodyKind, CarSpec } from './specs';

/** Side views as [z, y] points: nose at the front (+z). The body is the lower part, the cabin the glass. */
const PROFILES: Record<BodyKind, { body: [number, number][]; cabin: [number, number][] }> = {
  bean: {
    body: [[-1.7, 0.35], [-1.78, 0.75], [-1.55, 1.02], [0.75, 1.0], [1.5, 0.82], [1.75, 0.6], [1.72, 0.32]],
    cabin: [[-1.45, 1.0], [-1.1, 1.62], [0.15, 1.66], [0.85, 0.98]],
  },
  pickup: {
    body: [[-2.3, 0.5], [-2.32, 1.1], [0.95, 1.12], [2.1, 1.05], [2.3, 0.85], [2.3, 0.5]],
    cabin: [[-0.55, 1.1], [-0.4, 1.82], [0.6, 1.82], [1.1, 1.1]],
  },
  icecream: {
    body: [[-2.25, 0.4], [-2.28, 2.3], [-2.1, 2.45], [1.05, 2.45], [1.2, 1.35], [2.1, 1.1], [2.28, 0.8], [2.25, 0.4]],
    cabin: [[0.7, 1.35], [0.7, 2.25], [1.12, 2.25], [1.5, 1.3]],
  },
  rocket: {
    body: [[-2.1, 0.32], [-2.15, 0.85], [-1.2, 0.88], [0.7, 0.72], [1.9, 0.5], [2.15, 0.36], [2.1, 0.24]],
    cabin: [[-1.35, 0.84], [-0.7, 1.2], [0.05, 1.18], [0.95, 0.66]],
  },
  monster: {
    body: [[-2.2, 1.35], [-2.25, 1.95], [0.8, 1.98], [2, 1.9], [2.25, 1.65], [2.2, 1.35]],
    cabin: [[-1.3, 1.95], [-0.95, 2.7], [0.4, 2.7], [1, 1.95]],
  },
};

const glass = new THREE.MeshStandardMaterial({ color: 0x27384a, roughness: 0.15, metalness: 0.3 });
const detail = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });

function side(points: [number, number][], width: number, bevel: number): THREE.BufferGeometry {
  const s = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  const w = width - bevel * 2;
  // The shape is drawn in (z, y) and pulled along x.
  return new THREE.ExtrudeGeometry(s, { depth: w, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 })
    .translate(0, 0, -w / 2).rotateY(-Math.PI / 2);
}

function wheelGeometry(r: number, w: number): THREE.BufferGeometry {
  const b = new Batch();
  b.add(new THREE.CylinderGeometry(r, r, w, 18), 0x26262b, 0, 0, 0, 0, 0, Math.PI / 2);
  b.add(new THREE.CylinderGeometry(r * 0.58, r * 0.58, w + 0.03, 12), 0xdfe3e8, 0, 0, 0, 0, 0, Math.PI / 2);
  for (let i = 0; i < 3; i++) b.add(new THREE.BoxGeometry(w + 0.05, r * 1, r * 0.16), 0x7c8590, 0, 0, 0, (i * Math.PI) / 3);
  return b.geometry()!;
}

export class CarMesh {
  readonly root = new THREE.Group();
  /** Leans and squats, the wheels stay on the road. */
  readonly body = new THREE.Group();
  private wheels: { hub: THREE.Group; spin: THREE.Mesh; front: boolean }[] = [];
  private brakes: THREE.MeshStandardMaterial;
  private paint: THREE.MeshStandardMaterial;
  private antenna?: THREE.Object3D;
  private lean = 0;

  constructor(readonly spec: CarSpec, color: number) {
    const { body, cabin } = PROFILES[spec.id];
    const w = spec.width, half = spec.length / 2;
    this.paint = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.1 });
    const lift = spec.id === 'monster' ? 1.35 : spec.id === 'pickup' ? 0.5 : 0.32;

    const parts = new Batch(), bump = spec.id === 'bean' ? 0.12 : 0.02;
    const mid = (body[1][1] + lift) / 2 + (spec.id === 'icecream' ? -0.35 : 0);
    for (const s of [-1, 1]) {
      parts.add(new THREE.CylinderGeometry(0.17, 0.17, 0.1, 14), 0xfff6cf, s * w * 0.33, mid + (spec.id === 'rocket' ? -0.1 : 0.05), half + (spec.id === 'bean' ? 0.14 : 0.05), Math.PI / 2);
      parts.box(0x222228, 0.24, 0.16, 0.2, s * (w / 2 + 0.1), body[1][1] + 0.05, 0.55);
    }
    parts.box(0x2b2b31, w * 0.96, 0.18, 0.2, 0, lift, half + bump).box(0x2b2b31, w * 0.96, 0.18, 0.2, 0, lift, -half - bump);
    parts.box(0xf4f4f4, 0.6, 0.16, 0.04, 0, lift + 0.02, half + bump + 0.11).box(0xf4f4f4, 0.6, 0.16, 0.04, 0, lift + 0.02, -half - bump - 0.11);
    this.extras(parts, w, half);

    this.brakes = new THREE.MeshStandardMaterial({ color: 0xc02020, emissive: 0xff2010, emissiveIntensity: 0.1 });
    for (const s of [-1, 1]) {
      const light = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.08), this.brakes);
      light.position.set(s * w * 0.36, mid + 0.1, -half - (spec.id === 'bean' ? 0.2 : 0.1));
      this.body.add(light);
    }
    const shell = new THREE.Mesh(side(body, w, spec.id === 'bean' ? 0.2 : 0.09), this.paint);
    const top = new THREE.Mesh(side(cabin, w * 0.84, spec.id === 'bean' ? 0.12 : 0.06), glass);
    const roofPoints = [...cabin].sort((a, b) => b[1] - a[1]).slice(0, 2);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 0.82, 0.09, Math.abs(roofPoints[0][0] - roofPoints[1][0]) + 0.12), this.paint);
    roof.position.set(0, roofPoints[0][1] + 0.08, (roofPoints[0][0] + roofPoints[1][0]) / 2);
    this.body.add(shell, top, parts.mesh(detail)!);
    if (spec.id !== 'icecream') this.body.add(roof);
    this.body.traverse((o) => { o.castShadow = true; });

    const geo = wheelGeometry(spec.wheelRadius, spec.id === 'monster' ? 0.75 : 0.28);
    for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const hub = new THREE.Group(), spin = new THREE.Mesh(geo, detail);
      spin.castShadow = true;
      hub.position.set(sx * (w / 2 - (spec.id === 'monster' ? 0.1 : 0.08)), spec.wheelRadius, sz * half * 0.64);
      hub.add(spin);
      this.wheels.push({ hub, spin, front: sz > 0 });
      this.root.add(hub);
    }
    this.root.add(this.body);
  }

  private extras(p: Batch, w: number, half: number) {
    switch (this.spec.id) {
      case 'bean': {
        // A springy antenna with a ball, it wobbles while driving.
        const a = new Batch();
        a.cylinder(0x333333, 0.02, 0.03, 0.9, 0, 0, 0, 5).ball(0xffd23e, 0.13, 0, 0.95, 0, 10);
        this.antenna = a.mesh(detail)!;
        this.antenna.position.set(0, 1.68, -0.9);
        this.body.add(this.antenna);
        break;
      }
      case 'pickup':
        p.box(0x2b2b31, w * 0.8, 0.06, 1.5, 0, 1.13, -1.45);
        p.add(new THREE.TorusGeometry(0.33, 0.14, 8, 16), 0x26262b, 0, 1.32, -1.4, Math.PI / 2);
        p.cylinder(0xdfe3e8, 0.04, 0.04, 0.85, -w * 0.38, 1.1, -0.62, 6).cylinder(0xdfe3e8, 0.04, 0.04, 0.85, w * 0.38, 1.1, -0.62, 6);
        p.box(0xdfe3e8, w * 0.8, 0.08, 0.08, 0, 1.92, -0.62);
        break;
      case 'icecream':
        p.add(new THREE.ConeGeometry(0.42, 1.1, 14), 0xe0a458, 0, 3, -0.4, Math.PI);
        p.ball(0xffb3cf, 0.48, 0, 3.6, -0.4, 14).ball(0xfff3d6, 0.38, 0, 4.1, -0.4, 14).ball(0xe0322e, 0.13, 0, 4.5, -0.4, 8);
        for (const s of [-1, 1]) {
          p.box(0x35506a, 0.06, 0.8, 1.6, s * (w / 2 + 0.01), 1.3, -0.6).box(0xffffff, 0.5, 0.07, 1.8, s * (w / 2 + 0.2), 2.15, -0.6);
          p.box(0xff8db8, 0.05, 0.22, 3.2, s * (w / 2 + 0.01), 0.85, -0.5);
        }
        break;
      case 'rocket':
        for (const s of [-1, 1]) p.box(0x2b2b31, 0.08, 0.4, 0.3, s * 0.65, 0.82, -half + 0.25);
        p.box(0xffffff, w * 0.98, 0.08, 0.5, 0, 1.2, -half + 0.2);
        for (const s of [-0.22, 0.22]) p.cylinder(0x9aa0a8, 0.11, 0.11, 0.2, s, 0.36, -half - 0.02, 10);
        break;
      case 'monster':
        p.box(0x3a3a42, 0.5, 0.5, 3.2, 0, 0.85, 0).box(0x3a3a42, w * 0.8, 0.2, 0.2, 0, 0.8, half * 0.64).box(0x3a3a42, w * 0.8, 0.2, 0.2, 0, 0.8, -half * 0.64);
        for (const x of [-0.75, -0.25, 0.25, 0.75]) p.cylinder(0xfff6cf, 0.16, 0.16, 0.14, x, 2.8, 0.2, 10);
        for (let i = 0; i < 5; i++) p.add(new THREE.ConeGeometry(0.12, 0.4, 6), 0xffffff, -0.8 + i * 0.4, 1.35, half + 0.08, Math.PI);
        break;
    }
  }

  setColor(hex: number) { this.paint.color.set(hex); }

  update(speed: number, steer: number, braking: boolean, dt: number, time: number) {
    for (const { hub, spin, front } of this.wheels) {
      spin.rotation.x += (speed / this.spec.wheelRadius) * dt;
      if (front) hub.rotation.y = -steer * 0.5;
    }
    this.brakes.emissiveIntensity = braking ? 2.2 : 0.1;
    if (this.antenna) {
      this.lean += (-speed * 0.02 - this.lean) * Math.min(1, dt * 5);
      this.antenna.rotation.x = this.lean + Math.sin(time * 17) * Math.min(0.12, Math.abs(speed) * 0.02);
      this.antenna.rotation.z = Math.sin(time * 13) * 0.05;
    }
  }

  dispose() {
    this.root.removeFromParent();
    this.root.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  }
}
