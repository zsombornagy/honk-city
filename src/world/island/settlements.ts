import * as THREE from 'three';
import { Batch } from '../../graphics/batch';
import { handMaterial } from '../../graphics/clockHands';
import { dissolve, sample } from '../../graphics/dissolve';
import { roomMaterial } from '../../graphics/rooms';
import { type SurfaceKind, surface } from '../../graphics/textures';
import { PAVING } from '../blockGrounds';
import { BUILDINGS } from '../buildings';
import { Architect } from '../buildings/architect';
import { drawFar, FAR } from '../buildings/far';
import { HUB } from '../buildings/farm';
import { signMesh } from '../buildings/sign';
import { type Collider, ROOF, turnedBox } from '../colliders';
import { glass, metal, plain } from '../materials';
import { type Building, doorPath, land, planCountry, TOWN_WALL } from '../plan';
import { wallBetween } from './bridges';
import { pathMesh } from './pathMesh';
import { DRAWN } from './terrain';

/** Houses are built in groups: one group for every square of this size. */
const GROUP = 36;
/** Groups are built when they come nearer than this, and taken down again a little further away. */
export const BUILD = 250;
const LEAVE = 330;
/** Seconds in which the details of a house appear on it, or disappear again. */
const FADE = 0.5;
/** What houses are made of, and the ways to their doors. */
const WALLS: SurfaceKind[] = ['brick', 'plaster', 'panel', 'office', 'siding', 'stucco', 'bricks', 'tiles', 'sand'];

interface Group {
  x: number;
  z: number;
  houses: Building[];
  /** The work on it, and how many of its houses are done. */
  work?: { architect: Architect; done: number };
  built?: THREE.Object3D;
}

/**
 * Real houses take the place of their simple shapes, or the other way round, a few groups at a time: what comes along in the meantime waits
 * for the next turn. There are only two sorts of dissolving materials, those that come and those that go.
 */
class Fade {
  private readonly share = { value: 0 };
  private readonly copies = new Map<THREE.Material, THREE.Material>();
  private waiting: THREE.Object3D[] = [];
  private moving: { mesh: THREE.Mesh; material: THREE.Material }[] = [];
  private groups: THREE.Object3D[] = [];
  private time = 0;

  /** `coming` is 1 for houses that appear and 0 for those that go; `done` hears of each group. */
  constructor(
    private readonly coming: 0 | 1,
    private readonly done: (group: THREE.Object3D) => void = () => {},
  ) {}
  add(group: THREE.Object3D) {
    if (this.coming) group.visible = false;
    this.waiting.push(group);
  }
  /** Somebody else takes care of it from now on. Says whether anybody has seen it yet. */
  forget(group: THREE.Object3D): boolean {
    if (this.groups.includes(group)) this.finish();
    const seen = !this.waiting.includes(group);
    this.waiting = this.waiting.filter((g) => g !== group);
    return seen;
  }
  update(dt: number) {
    if (!this.groups.length) {
      if (!this.waiting.length) return;
      this.begin();
    }
    this.time += dt;
    const t = Math.min(1, this.time / FADE);
    this.share.value = this.coming ? t : 1 - t;
    if (t === 1) this.finish();
  }
  private begin() {
    this.time = 0;
    this.groups = this.waiting;
    this.waiting = [];
    for (const g of this.groups) {
      g.visible = true;
      g.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const material = mesh.material as THREE.Material;
        this.moving.push({ mesh, material });
        mesh.material = this.copy(material, !!mesh.userData.own);
      });
    }
  }
  /** A sign has a picture of its own, so its copy is only for this once. */
  private copy(material: THREE.Material, own: boolean) {
    const known = this.copies.get(material);
    if (known) return known;
    const copy = dissolve(material, { share: this.share });
    if (!own) this.copies.set(material, copy);
    return copy;
  }
  /** Something small of every sort that will ever fade. */
  samples(materials: readonly THREE.Material[]): THREE.Mesh[] {
    return materials.map((m) => sample(this.copy(m, false)));
  }
  /** Everything as it should be, at once. */
  finish() {
    for (const { mesh, material } of this.moving) {
      if (mesh.userData.own) (mesh.material as THREE.Material).dispose();
      mesh.material = material;
    }
    this.moving = [];
    const all = this.groups;
    this.groups = [];
    for (const g of all) this.done(g);
  }
}

/** The towns and villages of the big island: simple shapes from far away, real houses near by. */
export class Settlements {
  readonly group = new THREE.Group();
  private readonly groups: Group[] = [];
  private readonly blades: THREE.Object3D[] = [];
  private readonly coming = new Fade(1);
  private readonly going = new Fade(0, (group) => this.remove(group));
  private last = 0;

  *build(): Generator<number> {
    const { buildings, squares } = planCountry(),
      groups = new Map<string, Group>(),
      far = new Map<string, Architect>();
    for (const b of buildings) {
      const i = Math.floor(b.x / GROUP),
        j = Math.floor(b.z / GROUP),
        key = `${i},${j}`,
        g = groups.get(key) ?? { x: (i + 0.5) * GROUP, z: (j + 0.5) * GROUP, houses: [] };
      groups.set(key, g);
      g.houses.push(b);
      if (b.kind === 'windmill') this.blades.push(this.makeBlades(b));
      const part = `${Math.floor(b.x / 300)},${Math.floor(b.z / 300)}`,
        architect = far.get(part) ?? new Architect();
      far.set(part, architect);
      if (!drawFar(architect, b)) architect.build(b, BUILDINGS[b.kind]);
    }
    this.groups.push(...groups.values());
    yield 0.3;
    for (const a of far.values()) {
      this.group.add(...a.meshes());
      yield 0.6;
    }
    this.addFeet(buildings);
    const pavings = new Batch(),
      lawns = new Batch();
    for (const s of squares) {
      // Not in the middle of the market, because the land lies lower under the lane there.
      const y = land.drawn(s.x + (s.round ? 20 : 0), s.z) + DRAWN;
      if (s.kind === 'grass') lawns.wall(0x83ab5c, s.w, 0.4, s.d, s.x, y - 0.28, s.z);
      else if (s.round)
        pavings.ground(0xb5a994, new THREE.CylinderGeometry(s.w / 2, s.w / 2, 0.4, 40), s.x, y - 0.14, s.z);
      else pavings.wall(PAVING, s.w, 0.4, s.d, s.x, y - 0.32, s.z);
    }
    if (squares.length)
      this.group.add(pavings.mesh(surface('paving'), false)!, lawns.mesh(surface('grass'), false)!, ...townWall());
    yield 1;
  }

  /** Walls under houses on a slope. They are so simple that they can stay when the houses are taken down. */
  private addFeet(buildings: readonly Building[]) {
    const parts = new Map<string, Batch>();
    for (const { x, y = 0, z, w, d, yaw = 0, foot } of buildings) {
      if (!foot) continue;
      const key = `${Math.floor(x / 600)},${Math.floor(z / 600)}`,
        b = parts.get(key) ?? new Batch();
      parts.set(key, b);
      b.at.makeRotationY(yaw).setPosition(x, y - foot, z);
      b.box(0x99938a, w + 0.04, foot + 0.02, d + 0.04);
    }
    for (const b of parts.values()) this.group.add(b.mesh(plain)!);
  }
  private makeBlades(b: Building) {
    const f = new Batch();
    for (let i = 0; i < 4; i++) {
      f.at.makeRotationZ((i * Math.PI) / 2);
      f.box(0x6b4a34, 0.22, 8, 0.2, 0, 0.3, 0);
      f.box(0xf2ead8, 1.5, 6.4, 0.06, 0.85, 1.5, 0.05);
      for (let k = 0; k < 9; k++) f.box(0x7a5a40, 1.6, 0.08, 0.1, 0.82, 1.5 + k * 0.8, 0.06);
    }
    f.at.identity();
    f.ball(0x6b4a34, 0.5, 0, 0, 0.15, 10);
    const mesh = f.mesh(plain)!,
      yaw = b.yaw ?? 0;
    mesh.position.set(b.x + Math.sin(yaw) * HUB.out, b.y! + b.h + HUB.up, b.z + Math.cos(yaw) * HUB.out);
    mesh.rotation.set(0, yaw, 0, 'YXZ');
    this.group.add(mesh);
    return mesh;
  }

  /** Builds one house per call, and everything that is closer than `atOnce` when somebody was put there. */
  /** See `sample`. */
  samples(): THREE.Mesh[] {
    const sign = signMesh('', 8, 1, '#fff').material as THREE.Material;
    return this.coming.samples([...WALLS.map(surface), plain, metal, glass, roomMaterial(), handMaterial(), sign]);
  }
  update(camera: THREE.Vector3, time: number, atOnce: number) {
    for (const [i, m] of this.blades.entries()) m.rotation.z = time * 0.7 + i * 1.3;
    const dt = Math.max(0, time - this.last);
    this.last = time;
    this.coming.update(dt);
    this.going.update(dt);
    let next: Group | undefined,
      least = BUILD;
    for (const g of this.groups) {
      const d = Math.hypot(g.x - camera.x, g.z - camera.z);
      if (d > LEAVE && (g.built || g.work)) this.takeDown(g, atOnce > 0);
      if (g.built) continue;
      if (d < atOnce) while (!g.built) this.work(g, true);
      else if (d < least) {
        least = d;
        next = g;
      }
    }
    if (next) this.work(next);
  }
  private work(g: Group, atOnce = false) {
    g.work ??= { architect: new Architect(), done: 0 };
    const { work } = g,
      b = g.houses[work.done];
    if (b) {
      if (FAR[b.kind]) work.architect.build(b, BUILDINGS[b.kind]);
      work.done++;
      return;
    }
    // Putting all their parts together is the work of one more picture.
    g.built = new THREE.Group();
    for (const m of work.architect.meshes()) g.built.add(m);
    const ways = pathMesh(g.houses.map((h) => doorPath(h, planCountry().squares)).filter((p) => !!p));
    if (ways) g.built.add(ways);
    g.work = undefined;
    this.group.add(g.built);
    if (!atOnce) this.coming.add(g.built);
  }
  /** `atOnce` when somebody was put somewhere else: nobody is here any more to see it go. */
  private takeDown(g: Group, atOnce: boolean) {
    if (g.built) {
      if (this.coming.forget(g.built) && !atOnce) this.going.add(g.built);
      else this.remove(g.built);
    }
    g.built = g.work = undefined;
  }
  private remove(group: THREE.Object3D) {
    this.group.remove(group);
    group.traverse((o) => {
      const { geometry, material, userData } = o as THREE.Mesh;
      geometry?.dispose();
      if (!userData.own) return;
      userData.own.dispose();
      (material as THREE.Material).dispose();
    });
  }
}

/** Pieces of the old wall between the gates: the angles where they begin and end. */
function wallPieces(): [number, number][] {
  const gates = planCountry()
    .gates.map((g) => ({ a: (g.angle + Math.PI * 2) % (Math.PI * 2), half: g.half / TOWN_WALL.radius }))
    .sort((p, q) => p.a - q.a);
  return gates.map((g, i) => {
    const next = gates[(i + 1) % gates.length];
    return [g.a + g.half, next.a - next.half + (i === gates.length - 1 ? Math.PI * 2 : 0)];
  });
}
const onWall = (a: number, r = TOWN_WALL.radius) => ({
  x: TOWN_WALL.x + Math.sin(a) * r,
  z: TOWN_WALL.z + Math.cos(a) * r,
});
const STEP = 0.06;

function townWall(): THREE.Object3D[] {
  const { radius, thick, height } = TOWN_WALL,
    stone = new Batch(),
    roofs = new Architect(),
    y = land.drawn(TOWN_WALL.x, TOWN_WALL.z),
    GREY = 0xb3a78f;
  const tower = (a: number, r: number, h: number) => {
    const p = onWall(a);
    stone.origin(p.x, y - 1, p.z);
    const g = new THREE.CylinderGeometry(r, r * 1.08, h + 1, 18, 1, true),
      uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * r * 6.283) / 3.2, (uv.getY(i) * h) / 3.2);
    stone.add(g, GREY, 0, (h + 1) / 2, 0).cylinder(0xc4b9a2, r + 0.35, r + 0.3, 0.5, 0, h + 0.8, 0, 18);
    for (let i = 0; i < 3; i++)
      stone.box(0x2c2a28, 0.3, 1.3, 0.3, Math.sin(a + i * 2.1) * r, h * 0.6, Math.cos(a + i * 2.1) * r, a + i * 2.1);
    stone.origin(0, 0, 0);
    roofs
      .get('tiles')
      .origin(p.x, y, p.z)
      .add(new THREE.ConeGeometry(r + 0.7, r * 1.7, 18), 0x9a4632, 0, h + 0.3 + r * 0.85, 0);
  };
  for (const [from, to] of wallPieces()) {
    const n = Math.round((to - from) / STEP);
    for (let i = 0; i < n; i++) {
      const a = from + ((to - from) * (i + 0.5)) / n,
        long = ((to - from) / n) * radius,
        p = onWall(a);
      stone.origin(p.x, y - 1, p.z, a);
      stone
        .wall(GREY, long + 0.12, height + 1, thick * 2, 0, 0, 0, 3.2)
        .box(0xc4b9a2, long + 0.14, 0.25, thick * 2 + 0.4, 0, height + 1);
      for (let k = 0; k < 4; k++)
        stone.wall(0xb9ae98, long / 7, 0.9, 0.45, (k - 1.5) * (long / 4), height + 1.2, thick - 0.1, 3.2);
    }
    const towers = Math.max(1, Math.round((to - from) / 0.62));
    for (let i = 1; i < towers; i++) tower(from + ((to - from) * i) / towers, 2.6, height + 3);
    tower(from + 0.012, 2.4, height + 5);
    tower(to - 0.012, 2.4, height + 5);
  }
  // An arch over every gate, with a flag
  for (const g of planCountry().gates) {
    const p = onWall(g.angle);
    stone.origin(p.x, y, p.z, g.angle);
    stone.wall(GREY, g.half * 2 + 1, 2.4, 2.2, 0, 6.2, 0, 3.2).box(0xc4b9a2, g.half * 2 + 1.2, 0.3, 2.7, 0, 8.6);
    for (const s of [-1, 1])
      stone.add(new THREE.BoxGeometry(2.6, 0.9, 2), GREY, s * (g.half - 0.9), 6, 0, 0, 0, s * -0.7);
    for (let k = -3; k <= 3; k++) stone.box(0xb9ae98, 0.8, 0.9, 0.5, k * 1.6, 8.9, 0.9);
    // The arms of the town: a loaf of bread
    stone
      .box(0xf0e6cf, 2.2, 2, 0.2, 0, 6.5, 1.15)
      .box(0xb8402e, 2.4, 0.25, 0.24, 0, 6.4, 1.16)
      .ball(0xb87a3c, 0.62, 0, 7.6, 1.2, 10);
    stone.origin(0, 0, 0);
  }
  return [stone.mesh(surface('stucco'))!, ...roofs.meshes()];
}

/** The towers of the gates with their roofs, in metres. */
const GATE_TOWER = 15;
export function settlementColliders(): Collider[] {
  const all: Collider[] = [],
    { buildings, gates } = planCountry();
  for (const b of buildings) {
    const high = (b.y ?? 0) + b.h + ROOF,
      round = b.kind === 'windmill' || b.kind === 'statue';
    if (round) all.push({ x: b.x, z: b.z, hw: b.w / 2, hd: b.w / 2, r: b.w / 2, high });
    else if (b.kind === 'fuel') {
      // One drives through between the pumps.
      const at = (x: number, z: number, w: number, d: number) => {
        const yaw = b.yaw ?? 0,
          c = Math.cos(yaw),
          s = Math.sin(yaw);
        all.push({ ...turnedBox(b.x + x * c + z * s, b.z - x * s + z * c, w, d, yaw), high });
      };
      at(0, -b.d / 2 + 2, b.w * 0.7, 4);
      for (const s of [-1, 1]) at(s * b.w * 0.18, b.d * 0.2, 1.5, 3);
      for (const s of [-1, 1]) at(s * b.w * 0.32, b.d * 0.2, 0.4, 0.4);
    } else all.push({ ...turnedBox(b.x, b.z, b.w, b.d, b.yaw ?? 0), high });
  }
  for (const [from, to] of wallPieces()) {
    const n = Math.round((to - from) / STEP);
    for (let i = 0; i < n; i++) {
      const a = onWall(from + ((to - from) * i) / n),
        b = onWall(from + ((to - from) * (i + 1)) / n);
      all.push(
        wallBetween(a.x, a.z, b.x, b.z, TOWN_WALL.thick, undefined, land.drawn(a.x, a.z) + TOWN_WALL.height + 1),
      );
    }
  }
  for (const g of gates)
    for (const s of [-1, 1]) {
      const p = onWall(g.angle + s * (g.half / TOWN_WALL.radius + 0.012));
      all.push({ x: p.x, z: p.z, hw: 2.5, hd: 2.5, r: 2.5, high: land.drawn(TOWN_WALL.x, TOWN_WALL.z) + GATE_TOWER });
    }
  return all;
}
