import * as THREE from 'three';
import { Batch } from '../graphics/batch';
import { carParts, drawCar, mirrorAt } from './carParts';
import { CAR_CATALOG, type CarSpec } from './catalog';
import { CHROME } from './catalog/colors';
import { drawSeats } from './interior';
import { GLASS, pebble } from './loft';
import { apart, type Dough, longer, longerThings, plainOf, shapeName, stretchedZ } from './stretch';

export type PieceId =
  'bonnet' | 'boot' | 'doorLeft' | 'doorRight' | 'bumperFront' | 'bumperBack' | 'mirrorLeft' | 'mirrorRight';
/** Which pane: a crash on that side breaks it. */
export type Side = 'front' | 'back' | 'left' | 'right';

/** Shapes of one piece, sorted by material. */
export interface Shapes {
  /** Body and cabin, with paint, glass and plastic as groups. */
  skins: THREE.BufferGeometry[];
  painted?: THREE.BufferGeometry;
  detail?: THREE.BufferGeometry;
  shiny?: THREE.BufferGeometry;
  plates?: THREE.BufferGeometry;
  /** Panes that are drawn from outside only. */
  windows?: THREE.BufferGeometry;
  lamps?: THREE.BufferGeometry;
  brakes?: THREE.BufferGeometry;
}
/** A piece that can come loose: it turns around `hinge`. Everything is in the space of the car. */
export interface PieceShapes extends Shapes {
  hinge: THREE.Vector3;
  axis: THREE.Vector3;
  /** How far it opens when it is loose, and when the car is broken. */
  loose: number;
  open: number;
  /** Middle, and the thin direction: that is how it lies on the road. */
  middle: THREE.Vector3;
  thin: THREE.Vector3;
}
export interface WreckParts {
  /** What stays on the wheels. */
  rest: Shapes;
  panes: { side: Side; shape: THREE.BufferGeometry }[];
  pieces: Partial<Record<PieceId, PieceShapes>>;
  /** Engine, seats and what else can be seen through the holes. */
  innards: THREE.BufferGeometry;
}

type FaceTest = (x: number, y: number, z: number, material: number) => boolean;
const cache = new Map<string, WreckParts>();
const MIDDLE = new THREE.Vector3(),
  CORNER = new THREE.Vector3();

/** Cuts the faces that pass the test out of a skin. Both halves keep their corners in the same place. */
function cut(g: THREE.BufferGeometry, test: FaceTest): [taken: THREE.BufferGeometry, rest: THREE.BufferGeometry] {
  const from = g.attributes.position as THREE.BufferAttribute,
    index = g.index!;
  const halves = [true, false].map(() => ({
    corners: new Map<number, number>(),
    pos: [] as number[],
    faces: [] as number[],
    groups: [] as [number, number, number][],
  }));
  for (const { start, count, materialIndex = 0 } of g.groups) {
    const before = halves.map((h) => h.faces.length);
    for (let i = start; i < start + count; ) {
      // Two triangles that make a square stay together, otherwise the edge looks like a saw.
      const at = (k: number) => index.getX(i + k),
        square = i + 6 <= start + count && at(0) === at(3) && (at(2) === at(4) || at(1) === at(5)),
        ids = Array.from({ length: square ? 6 : 3 }, (_, k) => at(k));
      i += ids.length;
      MIDDLE.set(0, 0, 0);
      for (const id of ids) MIDDLE.add(CORNER.fromBufferAttribute(from, id));
      MIDDLE.divideScalar(ids.length);
      const h = halves[test(MIDDLE.x, MIDDLE.y, MIDDLE.z, materialIndex) ? 0 : 1];
      for (const id of ids) {
        let own = h.corners.get(id);
        if (own === undefined) {
          own = h.corners.size;
          h.corners.set(id, own);
          h.pos.push(from.getX(id), from.getY(id), from.getZ(id));
        }
        h.faces.push(own);
      }
    }
    halves.forEach((h, k) => {
      if (h.faces.length > before[k]) h.groups.push([before[k], h.faces.length - before[k], materialIndex]);
    });
  }
  return halves.map((h) => {
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(h.pos, 3));
    // Soot and scratches darken the corners later.
    out.setAttribute('color', new THREE.Float32BufferAttribute(new Array(h.pos.length).fill(1), 3));
    // Cracks in the glass: a flat picture from the side that the corner is on.
    out.setIndex(h.faces);
    for (const [start, count, material] of h.groups) out.addGroup(start, count, material);
    out.computeVertexNormals();
    const n = out.attributes.normal,
      uv: number[] = [];
    for (let i = 0; i < h.pos.length / 3; i++)
      uv.push((Math.abs(n.getX(i)) > 0.6 ? h.pos[i * 3 + 2] : h.pos[i * 3]) * 0.8, h.pos[i * 3 + 1] * 0.8);
    out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return out;
  }) as [THREE.BufferGeometry, THREE.BufferGeometry];
}
const filled = (g: THREE.BufferGeometry) => g.index!.count > 0;

/** The same car as in `carParts`, sawn into the pieces that a crash tears off. Made once for every kind of car. */
/** The pieces of a limousine: every place along the car moves as the whole car does. */
function longWreck(
  { rest, panes, pieces, innards }: WreckParts,
  more: number,
  dough: Dough,
  /** Behind the seats, and in front of the luggage. */
  middle: number,
): WreckParts {
  const shapes = <T extends Shapes>(all: T): T =>
      Object.fromEntries(
        Object.entries(all).map(([name, g]) => [
          name,
          Array.isArray(g)
            ? g.map((one) => longer(one, more, dough))
            : g instanceof THREE.BufferGeometry
              ? longerThings(g, more, dough)
              : g,
        ]),
      ) as T,
    moved = ({ x, y, z }: THREE.Vector3) => new THREE.Vector3(x, y, stretchedZ(z, more, dough));
  return {
    rest: shapes(rest),
    panes: panes.map(({ side, shape }) => ({ side, shape: longer(shape, more, dough) })),
    pieces: Object.fromEntries(
      Object.entries(pieces).map(([id, p]) => [id, { ...shapes(p), hinge: moved(p.hinge), middle: moved(p.middle) }]),
    ),
    innards: apart(innards, more, middle),
  };
}
export function wreckParts(spec: CarSpec): WreckParts {
  const name = shapeName(spec),
    known = cache.get(name);
  if (known) return known;
  if (spec.stretch) {
    const plain = plainOf(spec),
      long = longWreck(wreckParts(plain), spec.stretch, carParts(spec).dough!, carParts(plain).seat.eye[2] - 0.6);
    cache.set(name, long);
    return long;
  }
  const { panels, body, cabin, mirrors } = CAR_CATALOG[spec.id],
    car = drawCar(spec),
    { top, width, front, back } = car;
  const [doorBack, doorFront] = panels.door,
    bumperTop = body.sill + 0.3;
  let shell = car.shell,
    frame = car.cabin;

  /** Takes faces of the body and shapes from the batches. */
  const piece = (
    shape: Omit<PieceShapes, keyof Shapes | 'middle'>,
    batches: (x: number, y: number, z: number) => boolean,
    ofShell?: FaceTest,
    ofCabin?: FaceTest,
  ): PieceShapes => {
    const skins: THREE.BufferGeometry[] = [];
    if (ofShell) {
      const [taken, rest] = cut(shell, ofShell);
      if (filled(taken)) skins.push(taken);
      shell = rest;
    }
    if (ofCabin && frame) {
      const [taken, rest] = cut(frame, ofCabin);
      if (filled(taken)) skins.push(taken);
      frame = rest;
    }
    const painted = car.painted.take(batches).geometry();
    // The painted batch carries no colour of its own.
    if (painted) (painted.attributes.color.array as Float32Array).fill(1);
    const shapes: Shapes = {
      skins,
      painted,
      detail: car.detail.take(batches).geometry(),
      shiny: car.shiny.take(batches).geometry(),
      plates: car.plates.take(batches).geometry(),
      windows: car.windows.take(batches).geometry(),
      lamps: car.lamps.take(batches).geometry(),
      brakes: car.brakes.take(batches).geometry(),
    };
    const box = new THREE.Box3();
    for (const g of [...skins, painted, shapes.detail, shapes.shiny])
      if (g) box.union(new THREE.Box3().setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute));
    return { ...shape, ...shapes, middle: box.getCenter(new THREE.Vector3()) };
  };

  const X = new THREE.Vector3(1, 0, 0),
    Y = new THREE.Vector3(0, 1, 0),
    Z = new THREE.Vector3(0, 0, 1);
  const pieces: WreckParts['pieces'] = {};
  // Along the windows, 0 at the front: the cabin is slanted, so a door is not cut at one z.
  const along = (y: number, z: number) => {
    if (!cabin) return -1;
    const h = (y - top(z)) / (cabin.high.y - top(z)),
      a = cabin.low.front + (cabin.high.front - cabin.low.front) * h,
      b = cabin.low.back + (cabin.high.back - cabin.low.back) * h;
    return h < 0.97 ? (a - z) / (a - b) : -1;
  };
  const doorWindow = cabin ? cabin.windows[0][1] + 0.022 : 0;
  // Before the doors, because the mirrors sit on them.
  for (const [id, s] of [
    ['mirrorLeft', 1],
    ['mirrorRight', -1],
  ] as const) {
    const { x: mx, y: my, z: mz } = mirrorAt(spec);
    pieces[id] = piece(
      {
        hinge: new THREE.Vector3(s * mx, my - 0.05, mz),
        axis: Z.clone().multiplyScalar(-s),
        loose: 1.2,
        open: 1.3,
        thin: Z,
      },
      (x, y, z) => x * s > mx && Math.abs(z - mz) < 0.12 && Math.abs(y - my) < mirrors.height,
    );
  }
  for (const [id, s] of [
    ['doorLeft', 1],
    ['doorRight', -1],
  ] as const) {
    const w = width(doorFront);
    pieces[id] = piece(
      {
        hinge: new THREE.Vector3(s * w, 0.8, doorFront - 0.02),
        axis: Y.clone().multiplyScalar(-s),
        loose: 0.5,
        open: 1.1,
        thin: X,
      },
      (x, y, z) => x * s > w * 0.93 && y > body.sill + 0.12 && z > doorBack && z < doorFront,
      (x, y, z) =>
        x * s > width(z) * 0.7 &&
        z > doorBack &&
        z < doorFront &&
        y > body.sill + 0.09 &&
        y < top(z) - body.radius * 0.5,
      (x, y, z) => {
        const f = along(y, z);
        return x * s > cabin!.high.w * 0.86 && f > 0.03 && f < doorWindow;
      },
    );
  }
  for (const [id, z0, s] of [
    ['bumperFront', front, 1],
    ['bumperBack', back, -1],
  ] as const) {
    const y = body.sill + 0.12;
    pieces[id] = piece(
      { hinge: new THREE.Vector3(s * 0.62, y, z0), axis: Z.clone().multiplyScalar(s), loose: 0, open: 0, thin: Z },
      (x, y, z) => (z - z0) * s > -0.2 && y < bumperTop && Math.abs(x) < 0.95,
    );
    // It hangs on one end, and the other end touches the road.
    pieces[id]!.loose = pieces[id]!.open = Math.min(0.75, Math.asin(Math.min(0.9, (y - 0.09) / 1.25)));
  }
  const [bonnetBack, bonnetFront] = panels.bonnet;
  pieces.bonnet = piece(
    {
      hinge: new THREE.Vector3(0, top(bonnetBack) + 0.04, bonnetBack),
      axis: X.clone().negate(),
      loose: 0.2,
      open: 1.05,
      thin: Y,
    },
    // Seams, stripes and vents. Lamps, grille and wipers are not in the bonnet.
    (x, y, z) => z > bonnetBack && z < bonnetFront + 0.01 && Math.abs(x) < width(z) - body.radius && y > top(z) - 0.12,
    (x, y, z) => z > bonnetBack && z < bonnetFront && Math.abs(x) < (width(z) - body.radius) * 0.9 && y > top(z) - 0.06,
  );
  const cap: FaceTest = (_x, _y, z) => Math.abs(z - back) < 0.002;
  const onCap = (x: number, y: number, z: number) => z < back + 0.09 && y > bumperTop && Math.abs(x) < 0.9;
  if (panels.boot === 'wing')
    pieces.boot = piece(
      { hinge: new THREE.Vector3(0.62, 1, back + 0.2), axis: Z.clone().negate(), loose: 0.2, open: 0.5, thin: Y },
      (_x, y, z) => z < back + 0.5 && y > top(back + 0.3) + 0.05,
    );
  else if (panels.boot === 'hatch')
    pieces.boot = piece(
      { hinge: new THREE.Vector3(0, top(back) + 0.02, back + 0.02), axis: X, loose: 0.35, open: 2.2, thin: Z },
      onCap,
      cap,
    );
  else
    pieces.boot = piece(
      {
        hinge: new THREE.Vector3(0, bumperTop - 0.05, back),
        axis: X.clone().negate(),
        loose: 0.45,
        open: 1.5,
        thin: Z,
      },
      onCap,
      cap,
    );

  // The glass that is left: the crash decides which pane breaks.
  const panes: WreckParts['panes'] = [];
  const pane = (from: THREE.BufferGeometry, side: Side, where: FaceTest) => {
    const [shape, rest] = cut(from, (x, y, z, m) => m === GLASS && where(x, y, z, m));
    if (filled(shape)) panes.push({ side, shape });
    return rest;
  };
  const middle = cabin ? (cabin.high.front + cabin.high.back) / 2 : 0;
  const glazed = (g: THREE.BufferGeometry) => {
    let rest = pane(g, 'front', (_x, y, z) => (cabin ? z > middle && along(y, z) < 0.02 : z > doorFront - 0.1));
    rest = pane(rest, 'back', (_x, y, z) => cabin !== undefined && z < middle && along(y, z) > 0.98);
    rest = pane(rest, 'left', (x) => x > 0);
    return pane(rest, 'right', () => true);
  };
  shell = glazed(shell);
  if (frame) frame = glazed(frame);

  const painted = car.painted.geometry();
  if (painted) (painted.attributes.color.array as Float32Array).fill(1);
  const parts: WreckParts = {
    rest: {
      skins: frame ? [shell, frame] : [shell],
      painted,
      detail: car.detail.geometry(),
      shiny: car.shiny.geometry(),
      plates: car.plates.geometry(),
      windows: car.windows.geometry(),
      lamps: car.lamps.geometry(),
      brakes: car.brakes.geometry(),
    },
    panes,
    pieces,
    innards: innards(spec, top, width),
  };
  cache.set(name, parts);
  return parts;
}

/** The dark ground under the engine, in pieces: a car gets narrower towards its nose, and one long box would stick out beside it. */
export function engineTray(spec: CarSpec, width: (z: number) => number) {
  const { bonnet } = CAR_CATALOG[spec.id].panels,
    { radius } = CAR_CATALOG[spec.id].body,
    pieces = 5,
    long = (bonnet[1] - bonnet[0]) / pieces;
  return Array.from({ length: pieces }, (_, i) => {
    const from = bonnet[0] + i * long;
    return {
      z: from + long / 2,
      long,
      half: Math.max(0.1, Math.min(width(from), width(from + long)) - radius * 0.6 - 0.05),
    };
  });
}
/** An engine under the bonnet, seats behind the doors, and luggage in the back. */
function innards(spec: CarSpec, top: (z: number) => number, width: (z: number) => number) {
  const b = new Batch(),
    { panels, body } = CAR_CATALOG[spec.id],
    z = (panels.bonnet[0] + panels.bonnet[1]) / 2,
    back = body.top[0][0],
    deck = Math.min(top(z), top(panels.bonnet[1])) - 0.04,
    w = width(z) - body.radius;
  const long = panels.bonnet[1] - panels.bonnet[0];
  for (const t of engineTray(spec, width)) b.box(0x14151a, t.half * 2, 0.3, t.long, 0, deck - 0.42, t.z);
  b.add(pebble(w * 0.8, 0.24, long * 0.62, 5), 0x8b929c, 0, deck - 0.1, z)
    .add(pebble(w * 0.55, 0.1, long * 0.3, 5), 0xc0392b, 0, deck + 0.0, z)
    .box(0x23262d, 0.24, 0.16, 0.18, w * 0.68, deck - 0.12, z - long * 0.1)
    .box(0xf2c230, 0.2, 0.03, 0.14, w * 0.68, deck + 0.03, z - long * 0.1)
    .add(new THREE.CylinderGeometry(0.09, 0.09, 0.12, 14), 0x3f7fd0, -w * 0.66, deck - 0.05, z - long * 0.08);
  for (const s of [-1, 1])
    b.add(new THREE.TorusGeometry(0.12, 0.025, 8, 16, 3.1), 0x1a1b1f, s * w * 0.3, deck - 0.02, z + long * 0.3, 0, s);
  // Spare wheel and a suitcase
  const boot = Math.min(body.sill + 0.7, top(back) - 0.34);
  b.add(new THREE.TorusGeometry(0.2, 0.075, 10, 22), 0x1b1b1e, 0.3, boot, back + 0.12).add(
    new THREE.CylinderGeometry(0.13, 0.13, 0.05, 16),
    CHROME,
    0.3,
    boot,
    back + 0.12,
    Math.PI / 2,
  );
  b.box(0xa86a3d, 0.42, 0.28, 0.1, -0.3, boot - 0.16, back + 0.12).box(
    0x5e3a20,
    0.44,
    0.03,
    0.11,
    -0.3,
    boot - 0.02,
    back + 0.12,
  );
  drawSeats(b, carParts(spec).seat);
  return b.geometry()!;
}
