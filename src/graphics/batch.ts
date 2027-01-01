import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TILE } from './textures';

const color = new THREE.Color();
const Z = new THREE.Matrix4(),
  TURN = new THREE.Euler();
/** Houses are made of thousands of boxes. All of them are this one, pulled into another size. */
const BOX = new THREE.BoxGeometry(1, 1, 1);

function boxShape(w: number, h: number, d: number): THREE.BufferGeometry {
  const g = movable(BOX),
    at = g.attributes.position.array;
  for (let i = 0; i < at.length; i += 3) {
    at[i] *= w;
    at[i + 1] *= h;
    at[i + 2] *= d;
  }
  return g;
}

/**
 * A copy that can be moved: whoever has made a shape may use it again somewhere else. `clone` would first make a whole new shape
 * of the same kind, and there are a hundred thousand of them in the city.
 */
function movable(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  // Only these two change when a shape is moved.
  for (const [name, a] of Object.entries(geo.attributes))
    g.setAttribute(name, name === 'position' || name === 'normal' ? (a.clone() as THREE.BufferAttribute) : a);
  g.setIndex(geo.index);
  return g;
}

/** Paints a geometry in one colour; `own` when nobody else has it. The triangles keep sharing their corners, because the graphics card works on every corner. */
export function paint(geo: THREE.BufferGeometry, hex: number, own = false): THREE.BufferGeometry {
  const g = geo.index && !own ? movable(geo) : geo;
  const n = g.attributes.position.count;
  color.set(hex);
  const c = new Float32Array(n * 3),
    { r, g: green, b } = color;
  for (let i = 0; i < c.length; i += 3) {
    c[i] = r;
    c[i + 1] = green;
    c[i + 2] = b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}

/** Less high than this, it is a slab on the ground and no wall. */
const LOW = 1,
  /** So far under the top there is neither shade nor rain. */
  FAR_UP = 100;

/** Melts shapes with the same attributes into one. Only walls have `ends`, counted from 1: 0 says that this is none. */
function melt(parts: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry(),
    cornersOf = (g: THREE.BufferGeometry) => g.attributes.position.count,
    corners = parts.reduce((sum, g) => sum + cornersOf(g), 0),
    names = Object.keys(parts[0].attributes).filter((name) => name !== 'ends'),
    index = new (corners > 65535 ? Uint32Array : Uint16Array)(
      parts.reduce((sum, g) => sum + (g.index?.count ?? cornersOf(g)), 0),
    );
  for (const name of names) {
    const { itemSize } = parts[0].attributes[name],
      all = new Float32Array(corners * itemSize);
    let at = 0;
    for (const g of parts) {
      const a = g.attributes[name];
      if (a?.itemSize !== itemSize) throw new Error(`One of the shapes has no fitting "${name}"`);
      all.set(a.array, at);
      at += a.array.length;
    }
    out.setAttribute(name, new THREE.BufferAttribute(all, itemSize));
  }
  if (parts.some((g) => g.attributes.ends)) {
    const all = new Float32Array(corners * 2);
    let at = 0;
    for (const g of parts) {
      if (g.attributes.ends) all.set(g.attributes.ends.array, at);
      at += cornersOf(g) * 2;
    }
    out.setAttribute('ends', new THREE.BufferAttribute(all, 2));
  }
  let at = 0,
    first = 0;
  for (const g of parts) {
    const n = g.index?.count ?? cornersOf(g);
    for (let i = 0; i < n; i++) index[at++] = first + (g.index ? g.index.array[i] : i);
    first += cornersOf(g);
  }
  out.setIndex(new THREE.BufferAttribute(index, 1));
  return out;
}

/** Collects painted shapes and turns them into a single mesh, so a whole block is one draw call. */
export class Batch {
  private parts: THREE.BufferGeometry[] = [];
  /** Applied to everything that is added: where the current building stands. */
  at = new THREE.Matrix4();
  /** Height of the ground at the house that is being built. Walls without a house, such as the piers of a bridge, have none. */
  foot?: number;

  origin(x: number, y: number, z: number, yaw = 0) {
    this.at.makeRotationY(yaw).setPosition(x, y, z);
    return this;
  }
  add(geo: THREE.BufferGeometry, hex: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    return this.put(paint(geo, hex), x, y, z, rx, ry, rz);
  }
  private put(g: THREE.BufferGeometry, x: number, y: number, z: number, rx: number, ry: number, rz: number) {
    // Both moves in one, because every corner is moved.
    g.applyMatrix4(
      Z.makeRotationFromEuler(TURN.set(rx, ry, rz))
        .setPosition(x, y, z)
        .premultiply(this.at),
    );
    this.parts.push(g);
    return this;
  }
  /** A shape that is painted already, and in its place. */
  ready(g: THREE.BufferGeometry) {
    this.parts.push(g);
    return this;
  }
  /** A box standing on y. */
  box(hex: number, w: number, h: number, d: number, x = 0, y = 0, z = 0, ry = 0) {
    return this.put(paint(boxShape(w, h, d), hex, true), x, y + h / 2, z, 0, ry, 0);
  }
  /** A box with round edges, standing on y. It has nine times the triangles of a plain one. */
  soft(hex: number, w: number, h: number, d: number, x = 0, y = 0, z = 0, r = 0.03, ry = 0) {
    return this.add(
      new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.1, h / 2.1, d / 2.1)),
      hex,
      x,
      y + h / 2,
      z,
      0,
      ry,
    );
  }
  /** Turned like on a lathe: [radius, height] from the bottom to the top. */
  turned(hex: number, points: [number, number][], x = 0, y = 0, z = 0, sides = 20) {
    return this.add(
      new THREE.LatheGeometry(
        points.map(([px, py]) => new THREE.Vector2(px, py)),
        sides,
      ),
      hex,
      x,
      y,
      z,
    );
  }
  cylinder(hex: number, r1: number, r2: number, h: number, x = 0, y = 0, z = 0, sides = 12) {
    return this.add(new THREE.CylinderGeometry(r1, r2, h, sides), hex, x, y + h / 2, z);
  }
  ball(hex: number, r: number, x = 0, y = 0, z = 0, detail = 12) {
    return this.add(new THREE.SphereGeometry(r, detail, Math.ceil(detail * 0.7)), hex, x, y, z);
  }
  /** A rough little ball of twenty triangles, for things that come in hundreds. */
  bead(hex: number, r: number, x: number, y: number, z: number) {
    return this.add(new THREE.IcosahedronGeometry(r, 0), hex, x, y, z);
  }
  /** A box whose surface repeats: `cell` metres per picture, or whole pictures when `fit` is given. */
  wall(hex: number, w: number, h: number, d: number, x = 0, y = 0, z = 0, cell = TILE, fit?: number) {
    const g = new THREE.BoxGeometry(w, h, d),
      uv = g.attributes.uv,
      n = g.attributes.normal;
    // Two windows and two floors per picture.
    const count = (v: number) => (fit ? Math.max(1, Math.round(v / fit)) / 2 : v / cell);
    for (let i = 0; i < uv.count; i++) {
      const side = Math.abs(n.getX(i)) > 0.5,
        flat = Math.abs(n.getY(i)) > 0.5;
      uv.setXY(i, uv.getX(i) * count(side ? d : w), uv.getY(i) * (flat ? count(d) : count(h)));
    }
    if (h > LOW && this.foot !== undefined) this.measure(g, h, y, this.foot);
    return this.add(g, hex, x, y + h / 2, z);
  }
  /**
   * Tells every corner of a wall how high it is over the ground of its house, and how far under the top of the wall: rain and dirt go by that.
   * `y` is its lower edge where the work is, and that may be a roof.
   */
  private measure(g: THREE.BufferGeometry, h: number, y: number, foot: number) {
    const at = g.attributes.position,
      from = this.at.elements[13] + y - foot,
      ends = new Float32Array(at.count * 2);
    for (let i = 0; i < at.count; i++) ends.set([at.getY(i) + h / 2 + from + 1, h / 2 - at.getY(i) + 1], i * 2);
    g.setAttribute('ends', new THREE.BufferAttribute(ends, 2));
    this.latest = g;
  }
  /** The latest wall. */
  private latest?: THREE.BufferGeometry;
  /** A gable stands on the latest wall, on the two sides that look along x where the work is. Nothing sticks out there: the wall goes on. */
  goesOnUp() {
    const { normal, ends } = this.latest?.attributes ?? {};
    if (!ends) return;
    const [x, , z] = this.at.elements;
    for (let i = 0; i < ends.count; i++)
      if (Math.abs(normal.getX(i) * x + normal.getZ(i) * z) > 0.9) ends.setY(i, FAR_UP);
  }
  /** Lies on the ground: the picture is laid over it from above. */
  ground(hex: number, geo: THREE.BufferGeometry, x = 0, y = 0, z = 0, cell = TILE) {
    const at = geo.attributes.position,
      uv = geo.attributes.uv;
    for (let i = 0; i < at.count; i++) uv.setXY(i, (at.getX(i) + x) / cell, (at.getZ(i) + z) / cell);
    return this.add(geo, hex, x, y, z);
  }
  /** A finished shape that brings its own colours. */
  shape(geo: THREE.BufferGeometry) {
    this.parts.push((geo.index ? movable(geo) : geo).applyMatrix4(this.at));
    return this;
  }
  /** A flat shape from its corners, counter-clockwise seen from outside. The first two are its lower edge. */
  poly(hex: number, points: [number, number, number][], cell = TILE) {
    const v = points.map((p) => new THREE.Vector3(...p)),
      e = v[1].clone().sub(v[0]).normalize();
    const normal = e.clone().cross(v[2].clone().sub(v[0])).normalize(),
      up = normal.clone().cross(e);
    const pos: number[] = [],
      nor: number[] = [],
      uv: number[] = [];
    for (let i = 1; i < v.length - 1; i++)
      for (const p of [v[0], v[i], v[i + 1]]) {
        const d = p.clone().sub(v[0]);
        pos.push(p.x, p.y, p.z);
        nor.push(normal.x, normal.y, normal.z);
        uv.push(d.dot(e) / cell, d.dot(up) / cell);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return this.add(g, hex);
  }
  /** Moves the shapes whose middle passes the test into a batch of their own. */
  take(test: (x: number, y: number, z: number) => boolean): Batch {
    const taken = new Batch(),
      middle = new THREE.Vector3();
    this.parts = this.parts.filter((g) => {
      g.computeBoundingBox();
      g.boundingBox!.getCenter(middle);
      if (!test(middle.x, middle.y, middle.z)) return true;
      taken.parts.push(g);
      return false;
    });
    return taken;
  }
  geometry(): THREE.BufferGeometry | undefined {
    if (!this.parts.length) return undefined;
    const g = melt(this.parts);
    for (const p of this.parts) p.dispose();
    this.parts = [];
    return g;
  }
  mesh(material: THREE.Material, shadow = true): THREE.Mesh | undefined {
    const g = this.geometry();
    if (!g) return undefined;
    const m = new THREE.Mesh(g, material);
    m.castShadow = shadow;
    m.receiveShadow = true;
    return m;
  }
}

export function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
export const FONT = '"Fredoka", system-ui, sans-serif';
