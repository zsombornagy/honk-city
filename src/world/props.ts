import * as THREE from 'three';
import { Batch } from '../graphics/batch';
import { dissolve, dissolveShadow } from '../graphics/dissolve';
import type { MovingBody } from './motion';
import { CITY_HALF, KERB, type Prop, type PropKind } from './plan';
import { PROPS } from './propKinds';
import { dropMaterial } from './water';

const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });

/** Things on the island are drawn in groups: one for every square of this size, in metres. */
const PART = 200;
/** Between these distances they disappear. */
const FAR = { within: [240, 300] as const },
  standing = dissolve(material, FAR),
  shadow = dissolveShadow(FAR);
const RETURNS = { after: 25, away: 70 };

interface Item {
  kind: PropKind;
  index: number;
  mesh: THREE.InstancedMesh;
  home: Prop;
  /** Height of the ground there. */
  floor: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  q: THREE.Quaternion;
  axis: THREE.Vector3;
  spin: number;
  state: 'home' | 'flying' | 'lying';
  time: number;
  /** The player has sent it flying, and not somebody else who plays along. Only then it counts. */
  mine: boolean;
}

export function duckMesh(): THREE.Mesh {
  const b = new Batch();
  PROPS.duck.draw(b);
  return b.mesh(material)!;
}
/** Paints something darker than it was made, or as it was made with 1. In headlights at night light yellow is only a white spot. */
export function shade({ geometry }: THREE.Mesh, part: number) {
  const { color } = geometry.attributes,
    { part: now = 1, made = Float32Array.from(color.array) } = geometry.userData;
  if (now === part) return;
  Object.assign(geometry.userData, { part, made });
  for (let i = 0; i < made.length; i++) color.array[i] = made[i] * part;
  color.needsUpdate = true;
}

/** Things out in the country stand so much over their `y`, because the land is drawn a little higher than wheels feel it. */
export const STANDS = 0.1;

/** Everything in the street that can be knocked over. It all comes back when nobody is looking. */
export class Props {
  readonly group = new THREE.Group();
  private items: Item[] = [];
  private readonly parts: { mesh: THREE.Object3D; x: number; z: number; sight: number }[] = [];
  private jets: { x: number; y: number; z: number; t: number }[] = [];
  private spray: THREE.Points;
  onKnock: (kind: PropKind, speed: number) => void = () => {};
  /** It does not stand in its place any more, whoever has hit it. */
  onGone: (from: Prop) => void = () => {};
  /** Rises whenever a street lamp falls or stands again. */
  lampChanges = 0;

  /** `ground` is where a thing out in the country comes to rest: on the land or on the water. In Honk City everything is flat. */
  constructor(
    props: readonly Prop[],
    private readonly ground?: (x: number, z: number, y: number) => number,
  ) {
    for (const kind of Object.keys(PROPS) as PropKind[]) {
      const b = new Batch(),
        parts = new Map<string, Prop[]>();
      PROPS[kind].draw(b);
      const shape = b.geometry()!;
      for (const p of props) {
        if (p.kind !== kind) continue;
        const key = p.y === undefined ? 'city' : `${Math.floor(p.x / PART)},${Math.floor(p.z / PART)}`;
        parts.set(key, [...(parts.get(key) ?? []), p]);
      }
      for (const [key, list] of parts) this.addPart(kind, shape, list, key === 'city');
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(240 * 3), 3));
    this.spray = new THREE.Points(g, dropMaterial(0.32));
    this.spray.frustumCulled = false;
    this.group.add(this.spray);
  }
  private addPart(kind: PropKind, shape: THREE.BufferGeometry, list: Prop[], city: boolean) {
    const mesh = new THREE.InstancedMesh(shape, standing, list.length);
    mesh.customDepthMaterial = shadow;
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    this.parts.push({
      mesh,
      x: city ? 0 : (Math.floor(list[0].x / PART) + 0.5) * PART,
      z: city ? 0 : (Math.floor(list[0].z / PART) + 0.5) * PART,
      sight: (city ? CITY_HALF : PART / 2) + FAR.within[1],
    });
    list.forEach((p, index) => {
      const item: Item = {
        kind,
        index,
        mesh,
        home: p,
        floor: p.y ?? 0,
        x: p.x,
        y: KERB,
        z: p.z,
        vx: 0,
        vy: 0,
        vz: 0,
        q: new THREE.Quaternion(),
        axis: new THREE.Vector3(1, 0, 0),
        spin: 0,
        state: 'home',
        time: 0,
        mine: true,
      };
      this.putBack(item);
      this.items.push(item);
    });
  }
  /** Only the things of towns near by are drawn. */
  show(eye: { x: number; z: number }) {
    for (const p of this.parts) p.mesh.visible = Math.max(Math.abs(p.x - eye.x), Math.abs(p.z - eye.z)) < p.sight;
  }

  /** Where the things of one kind stand that nobody has knocked over. */
  standing(kind: PropKind) {
    return this.items.filter((i) => i.kind === kind && i.state === 'home').map((i) => i.home);
  }
  /** Puts everything of one kind back in its place. */
  reset(kind: PropKind) {
    for (const i of this.items) if (i.kind === kind) this.putBack(i);
  }
  private putBack(i: Item) {
    i.floor = i.home.y ?? 0;
    i.x = i.home.x;
    i.y = i.floor + (i.home.y === undefined ? KERB + 0.06 : STANDS);
    i.z = i.home.z;
    i.vx = i.vy = i.vz = i.spin = 0;
    i.q.setFromAxisAngle(UP, i.home.yaw);
    i.state = 'home';
    if (i.kind === 'lamp') this.lampChanges++;
    this.write(i);
  }
  private write(i: Item) {
    i.mesh.setMatrixAt(i.index, M.compose(P.set(i.x, i.y, i.z), i.q, ONE));
    i.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Returns how much of its speed the car keeps. `others` are cars of other players near by. */
  update(dt: number, car: MovingBody, others: readonly MovingBody[] = []): number {
    let keep = 1;
    const speed = Math.hypot(car.vx, car.vz);
    for (const i of this.items) {
      const dx = i.x - car.x,
        dz = i.z - car.z,
        d = Math.hypot(dx, dz),
        k = PROPS[i.kind];
      if (i.state !== 'flying' && d < k.radius + car.r && Math.abs(car.y - i.floor) < 1.6 && speed > 1) {
        if (i.state === 'home') {
          this.onKnock(i.kind, speed);
          if (k.sprays) this.jets.push({ x: i.x, y: i.floor, z: i.z, t: 0 });
          keep *= 1 - k.slows;
        }
        this.launch(i, car, speed, true);
      }
      for (const o of others) {
        const fast = Math.hypot(o.vx, o.vz);
        if (i.state === 'flying' || fast <= 1 || Math.abs(o.y - i.floor) >= 1.6) continue;
        if (Math.hypot(i.x - o.x, i.z - o.z) >= k.radius + o.r) continue;
        if (i.state === 'home' && k.sprays) this.jets.push({ x: i.x, y: i.floor, z: i.z, t: 0 });
        this.launch(i, o, fast, false);
      }
      if (i.state === 'flying') {
        i.time += dt;
        if (k.topples && i.time < 1.5) this.tumble(i);
        i.vy -= 16 * dt;
        i.x += i.vx * dt;
        i.y += i.vy * dt;
        i.z += i.vz * dt;
        i.q.premultiply(Q.setFromAxisAngle(i.axis, i.spin * dt));
        if (i.home.y !== undefined && this.ground) i.floor = this.ground(i.x, i.z, i.y);
        const floor = i.floor + 0.25;
        if (i.y < floor) {
          i.y = floor;
          i.vy = Math.abs(i.vy) > 1.5 ? Math.abs(i.vy) * 0.4 : 0;
          const f = Math.exp(-4 * dt) * (i.vy ? 0.75 : 1);
          i.vx *= f;
          i.vz *= f;
          i.spin *= f;
        }
        if (i.y === floor && i.vy === 0 && Math.hypot(i.vx, i.vz) < 0.3) {
          i.state = 'lying';
          i.time = 0;
        }
        this.write(i);
      } else if (i.state === 'lying') {
        i.time += dt;
        const { after, away } = k.returns ?? RETURNS;
        if (i.time > after && d > away) this.putBack(i);
      }
    }
    this.water(dt);
    return keep;
  }

  /** It flies away from a car that has hit it. */
  private launch(i: Item, car: MovingBody, speed: number, mine: boolean) {
    if (i.state === 'home') this.onGone(i.home);
    const dx = i.x - car.x,
      dz = i.z - car.z,
      n = Math.max(Math.hypot(dx, dz), 0.1),
      k = PROPS[i.kind];
    i.vx = car.vx * 1.05 + (dx / n) * (1.5 + speed * 0.2);
    i.vz = car.vz * 1.05 + (dz / n) * (1.5 + speed * 0.2);
    i.vy = Math.min(9, 1.5 + speed * 0.28) * (k.lift ?? 1);
    i.axis.set(i.vz, (Math.random() - 0.5) * speed, -i.vx).normalize();
    i.spin = Math.min(14, 2 + speed * 0.5) * (k.spin ?? 1);
    i.state = 'flying';
    i.time = 0;
    i.mine = mine;
    if (i.kind === 'lamp') this.lampChanges++;
  }

  /** A flying pin takes the pins next to it along. */
  private tumble(i: Item) {
    const v = Math.hypot(i.vx, i.vz);
    if (v < 1.5) return;
    for (const o of this.items) {
      if (o.kind !== i.kind || o.state !== 'home') continue;
      const dx = o.x - i.x,
        dz = o.z - i.z,
        d = Math.hypot(dx, dz) || 0.1;
      if (d > 0.8 || i.y > i.floor + 1.5) continue;
      if (i.mine) this.onKnock(o.kind, v);
      Object.assign(o, {
        vx: i.vx * 0.55 + (dx / d) * v * 0.45,
        vz: i.vz * 0.55 + (dz / d) * v * 0.45,
        vy: 1.5 + v * 0.15,
        spin: 3 + v * 0.4,
        state: 'flying',
        time: 0,
        mine: i.mine,
      });
      o.axis.set(o.vz, 0.2, -o.vx).normalize();
    }
  }

  private water(dt: number) {
    for (const j of this.jets) j.t += dt;
    this.jets = this.jets.filter((j) => j.t < 14).slice(-3);
    const p = this.spray.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const j = this.jets[i % 3];
      if (!j) {
        p.setXYZ(i, 0, -50, 0);
        continue;
      }
      const t = (j.t * 0.9 + i * 0.137) % 1.3,
        a = i * 2.4,
        strength = Math.min(1, (14 - j.t) / 3);
      p.setXYZ(
        i,
        j.x + Math.cos(a) * t * 1.6,
        j.y + Math.max(0, (9 * t - 7.2 * t * t) * strength),
        j.z + Math.sin(a) * t * 1.6,
      );
    }
    p.needsUpdate = true;
  }
}
const M = new THREE.Matrix4(),
  P = new THREE.Vector3(),
  Q = new THREE.Quaternion(),
  ONE = new THREE.Vector3(1, 1, 1),
  UP = new THREE.Vector3(0, 1, 0);
