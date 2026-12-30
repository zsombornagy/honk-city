import * as THREE from 'three';
import { Batch } from '../../graphics/batch';
import { patch, swap } from '../../graphics/shaders';
import { surface } from '../../graphics/textures';
import { signMesh } from '../buildings/sign';
import type { Collider } from '../colliders';
import { glass, metal, plain } from '../materials';
import { AIRPORT, AIRPORT_HOUSES, PARKED_PLANE, RUNWAY, TARMAC } from '../plan';

const { y: FLOOR, name: NAME } = AIRPORT,
  { terminal, tower, hangar } = AIRPORT_HOUSES;
/** The asphalt lies over the drawn ground, and the paint over the asphalt. */
const TOP = FLOOR + 0.1;
const WHITE = 0xf2efe6,
  YELLOW = 0xf2c230,
  CONCRETE = 0xb9b5aa;

/** Lies flat on something and is always drawn on top of it, also from far above. */
const flat = (material: THREE.MeshStandardMaterial, layer: number) => {
  material.polygonOffset = true;
  material.polygonOffsetFactor = material.polygonOffsetUnits = -2 * layer;
  return material;
};
const sheet = (w: number, d: number) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);

function ground(): THREE.Object3D[] {
  const asphalt = new Batch(),
    paint = new Batch();
  for (const { x, z, w, d } of TARMAC) asphalt.ground(0x6b6a6b, sheet(w, d), x, TOP, z);
  const line = (x: number, z: number, w: number, d: number, color = WHITE) =>
    paint.add(sheet(w, d), color, x, TOP + 0.01, z);
  const { x, z, w, d } = RUNWAY,
    west = x - w / 2,
    east = x + w / 2;
  for (const s of [-1, 1]) line(x, z + s * (d / 2 - 0.8), w - 4, 0.45);
  for (let at = west + 42; at < east - 40; at += 18) line(at, z, 9, 0.5);
  // Piano keys at both ends, and two blocks where one should come down
  for (const [end, way] of [
    [west, 1],
    [east, -1],
  ]) {
    for (let k = -4; k <= 4; k++) if (k) line(end + way * 12, z + k * 2.3, 16, 1.2);
    for (const s of [-1, 1]) line(end + way * 70, z + s * 5, 18, 3);
  }
  // The way from the houses to the runway
  const { x: px, z: pz } = PARKED_PLANE;
  line(TARMAC[1].x, (pz + z) / 2 + 2, 0.35, z - pz - 4, YELLOW);
  line((px + TARMAC[1].x) / 2, pz, TARMAC[1].x - px, 0.35, YELLOW);
  const a = asphalt.mesh(flat(surface('asphalt').clone(), 1), false)!,
    p = paint.mesh(flat(plain.clone(), 2), false)!;
  return [a, p];
}
/** Small lamps along the runway, which one sees from far away at night. */
function lamps(): THREE.Object3D {
  const b = new Batch(),
    { x, z, w, d } = RUNWAY;
  for (let at = -w / 2; at <= w / 2; at += 23)
    for (const s of [-1, 1]) {
      const end = Math.abs(at) > w / 2 - 1;
      b.cylinder(end ? 0xff5040 : 0xffe9b0, 0.22, 0.26, 0.35, x + at, FLOOR, z + s * (d / 2 + 0.8), 8);
    }
  return b.mesh(
    patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), 'runway-lamps', (shader) => {
      shader.fragmentShader = swap(
        shader.fragmentShader,
        '#include <emissivemap_fragment>',
        'totalEmissiveRadiance += diffuseColor.rgb * (0.25 + 5.0 * townLamps);',
      );
    }),
    false,
  )!;
}

function houses(): THREE.Object3D[] {
  const solid = new Batch(),
    steel = new Batch(),
    panes = new Batch(),
    signs: THREE.Object3D[] = [];
  const sign = (text: string, w: number, h: number, back: string, x: number, y: number, z: number, yaw: number) => {
    const s = signMesh(text, w, h, back);
    s.position.set(x, y, z);
    s.rotation.y = yaw;
    signs.push(s);
  };

  // The terminal: a long hall of glass under a roof that swings up like a wing
  {
    const { x, z, w, d, h } = terminal;
    for (const b of [solid, panes, steel]) b.origin(x, FLOOR, z);
    solid.box(CONCRETE, w + 1, 0.25, d + 1).box(WHITE, w, h - 0.6, d - 0.6, 0, 0.2, -0.3);
    panes.box(0x9fc4d8, w - 2, h - 2.4, 0.2, 0, 0.9, d / 2 - 0.55);
    for (let k = -4; k <= 4; k++) steel.box(0xe8e4da, 0.25, h - 1, 0.5, (k * (w - 2)) / 8, 0.25, d / 2 - 0.4);
    solid.add(new THREE.BoxGeometry(w + 4, 0.45, d + 5), 0xd23a2c, 0, h + 0.45, 0.8, -0.09);
    solid.box(WHITE, w + 4.05, 0.2, 0.3, 0, h + 1.05, d / 2 + 3.2);
    sign(NAME.toUpperCase(), 17, 2, '#1f4f7a', x, FLOOR + h - 0.9, z + d / 2 + 0.05, 0);
  }
  // The hangar: half a tube, open to the asphalt in the east
  {
    const { x, z, w, d, h } = hangar,
      r = d / 2;
    for (const b of [solid, steel]) b.origin(x, FLOOR, z);
    const shell = (out: number, side: THREE.Side, color: number, long: number, at: number) => {
      const g = new THREE.CylinderGeometry(out, out, long, 32, 1, true, 0, Math.PI)
        .rotateZ(Math.PI / 2)
        .scale(1, h / r, 1);
      if (side === THREE.BackSide) {
        // Seen from inside: every triangle the other way around
        const index = g.index!;
        for (let i = 0; i < index.count; i += 3) {
          const a = index.getX(i);
          index.setX(i, index.getX(i + 1));
          index.setX(i + 1, a);
        }
        g.computeVertexNormals();
      }
      return steel.add(g, color, at, 0, 0);
    };
    shell(r, THREE.FrontSide, 0x9fb0bb, w, 0);
    shell(r - 0.3, THREE.BackSide, 0x8c98a0, w, 0);
    shell(r + 0.12, THREE.FrontSide, 0xd23a2c, 1.2, w / 2 - 0.6);
    solid.box(0x8f8a80, w, 0.12, d - 0.6);
    solid.add(
      new THREE.CircleGeometry(r - 0.1, 32, 0, Math.PI).rotateY(Math.PI / 2).scale(1, h / r, 1),
      0x7d8890,
      -w / 2 + 0.2,
      0,
      0,
    );
    solid.add(
      new THREE.CircleGeometry(r - 0.1, 32, 0, Math.PI).rotateY(-Math.PI / 2).scale(1, h / r, 1),
      0x9fb0bb,
      -w / 2,
      0,
      0,
    );
    // Things that somebody left inside
    solid
      .box(0xb5793c, 2, 1.6, 2, -8, 0.1, -9)
      .box(0xc98a4a, 1.6, 1.3, 1.6, -8, 1.7, -8.8)
      .cylinder(0x2f6fb0, 0.6, 0.6, 1.7, -8, 0.1, 9)
      .cylinder(0xd9a02e, 0.6, 0.6, 1.7, -6.6, 0.1, 10);
    sign('LOOPS & OOPS', 9, 1.5, '#d23a2c', x + w / 2 + 0.15, FLOOR + h - 1.8, z, Math.PI / 2);
  }
  // The tower
  {
    const { x, z, h } = tower;
    for (const b of [solid, panes, steel]) b.origin(x, FLOOR, z);
    solid
      .cylinder(WHITE, 2.1, 2.7, h - 5, 0, 0, 0, 16)
      .cylinder(0xd23a2c, 2.36, 2.42, 1.4, 0, h - 11, 0, 16)
      .cylinder(CONCRETE, 4.2, 2.6, 1.1, 0, h - 5.4, 0, 16)
      .cylinder(WHITE, 4.5, 4.3, 0.5, 0, h - 1.1, 0, 16)
      .cylinder(0xd23a2c, 1.2, 3.8, 0.7, 0, h - 0.6, 0, 16);
    panes.cylinder(0x86b4c8, 4.1, 3.5, 3.2, 0, h - 4.3, 0, 16);
    steel.cylinder(0x9aa2a8, 0.05, 0.09, 4.4, 0.4, h, 0, 8).cylinder(0x9aa2a8, 0.05, 0.05, 2.2, -0.7, h, 0.3, 8);
    solid.ball(0xff4030, 0.2, 0.4, h + 4.4, 0, 10);
  }
  return [solid.mesh(plain)!, steel.mesh(metal)!, panes.mesh(glass)!, ...signs];
}

/** Shows where the wind comes from. */
function windsock() {
  const pole = new Batch().cylinder(0xe8e4da, 0.07, 0.1, 6, 0, 0, 0, 10).mesh(metal)!,
    b = new Batch();
  for (let i = 0; i < 5; i++)
    b.add(
      new THREE.CylinderGeometry(0.52 - i * 0.07, 0.59 - i * 0.07, 0.75, 14, 1, true),
      i % 2 ? WHITE : 0xf07020,
      0,
      0,
      0.4 + i * 0.75,
      Math.PI / 2,
    );
  const sock = b.mesh(Object.assign(plain.clone(), { side: THREE.DoubleSide }))!;
  sock.position.y = 5.7;
  pole.add(sock);
  pole.position.set(RUNWAY.x - 130, FLOOR, RUNWAY.z - 20);
  return { pole, sock };
}

/** The airport by the sea: runway, terminal, tower and hangar. The plane itself belongs to the game. */
export class Airport {
  readonly group = new THREE.Group();
  private readonly wind = windsock();

  constructor() {
    this.group.add(...ground(), lamps(), ...houses(), this.wind.pole);
  }
  update(time: number) {
    const { sock } = this.wind;
    sock.rotation.set(0.12 + Math.sin(time * 2.3) * 0.07, 1 + Math.sin(time * 0.4) * 0.5, 0);
  }
}

export function airportWalls(): Collider[] {
  const box = (x: number, z: number, w: number, d: number, h: number): Collider => ({
    x,
    z,
    hw: w / 2,
    hd: d / 2,
    high: FLOOR + h,
  });
  const { x, z, w, d, h } = hangar;
  return [
    box(terminal.x, terminal.z, terminal.w, terminal.d, terminal.h + 1.5),
    { ...box(tower.x, tower.z, 5.4, 5.4, tower.h), r: 2.7 },
    // Three walls: one can drive in.
    box(x - w / 2 + 0.3, z, 0.6, d, h),
    box(x, z - d / 2 + 0.4, w, 0.8, h * 0.7),
    box(x, z + d / 2 - 0.4, w, 0.8, h * 0.7),
  ];
}
