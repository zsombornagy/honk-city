import * as THREE from 'three';
import { Batch } from '../graphics/batch';
import type { CarParts } from './carParts';
import { CAR_CATALOG, type CarSpec } from './catalog';
import { GLASS } from './loft';
import { LOOKS, type LookGroup, lookOf } from './looks';
import { detail } from './materials';
import { NO_PAINT } from './splats';
import { thingsIn } from './stretch';
import type { PieceId, WreckParts } from './wreckParts';

const lookColor = (spec: CarSpec, group: LookGroup) =>
  lookOf(LOOKS.find((s) => s.id === group)!, spec.style ?? {}).color;
const stripePaint = (color: number) =>
  new THREE.MeshStandardMaterial({
    color,
    roughness: 0.3,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
const glowLight = () =>
  new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
const rimPaint = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.25, metalness: 0.55 });
const DOWN = new THREE.Vector3(0, -1, 0),
  INWARDS = new THREE.Vector3(-1, 0, 0),
  BACKWARDS = new THREE.Vector3(0, 0, -1),
  FROM = new THREE.Vector3(),
  RAY = new THREE.Raycaster();

/** The height of the body and the cabin at a place, or undefined beside the car. With `painted` also where a window is: nothing is stuck on glass. */
function surfaceOf(parts: Partial<CarParts>) {
  const solid = solidOf(parts);
  return (x: number, z: number, painted = false): number | undefined => {
    RAY.set(FROM.set(x, 9, z), DOWN);
    const hit = RAY.intersectObjects(solid, false)[0];
    return painted && hit?.face?.materialIndex === GLASS ? undefined : hit?.point.y;
  };
}
/** How far the side of the car is from its middle, at this height. */
function flankOf(parts: Partial<CarParts>) {
  const solid = solidOf(parts);
  return (y: number, z: number): number | undefined => {
    RAY.set(FROM.set(9, y, z), INWARDS);
    return RAY.intersectObjects(solid, false)[0]?.point.x;
  };
}
function solidOf({ shell, cabin, detail: small, shiny, painted }: Partial<CarParts>) {
  // One for each kind of surface, or nobody could tell which one was hit.
  const any = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
    kinds = [any, any, any, any];
  return [shell, cabin, small, shiny, painted].flatMap((g) =>
    g ? [new THREE.Mesh(g, g.groups.length ? kinds : any)] : [],
  );
}
type Flank = ReturnType<typeof flankOf>;
/** Where the nose of the car is, at this height. */
function noseOf(parts: Partial<CarParts>) {
  const solid = solidOf(parts);
  return (x: number, y: number): number | undefined => {
    RAY.set(FROM.set(x, y, 20), BACKWARDS);
    return RAY.intersectObjects(solid, false)[0]?.point.z;
  };
}
type Surface = ReturnType<typeof surfaceOf>;

/** Two ribbons from the nose over the roof to the tail. They lie on the car wherever that goes. */
function stripes(at: Surface, length: number, color: number): NonNullable<Extras['stripes']> {
  const pos: number[] = [],
    index: number[] = [],
    steps = Math.round(length * 14);
  for (const middle of [-0.27, 0.27]) {
    let last = -1;
    for (let i = 0; i <= steps; i++) {
      const z = (i / steps - 0.5) * length * 0.985,
        heights = [-0.13, 0.13].map((dx) => at(middle + dx, z, true));
      if (heights.includes(undefined)) {
        last = -1;
        continue;
      }
      const first = pos.length / 3;
      for (const [k, dx] of [-0.13, 0.13].entries()) pos.push(middle + dx, heights[k]! + 0.014, z);
      if (last >= 0) index.push(last, first, last + 1, last + 1, first, first + 1);
      last = first;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return new THREE.Mesh(g, stripePaint(color));
}

/** Cuts the stripes where the bonnet and the boot begin: each piece takes its own part along when it opens. */
export function cutStripes(shape: THREE.BufferGeometry, pieces: WreckParts['pieces']) {
  const at = shape.attributes.position,
    from = shape.index!,
    faces = new Map<PieceId | undefined, number[]>(),
    middle = new THREE.Vector3(),
    lids = (['bonnet', 'boot'] as const).map((id) => {
      const box = new THREE.Box3();
      for (const g of pieces[id]?.skins ?? [])
        box.union(new THREE.Box3().setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute));
      return { id, box: box.expandByVector(new THREE.Vector3(0, 0.03, 0)) };
    });
  for (let i = 0; i < from.count; i += 3) {
    const corners = [from.getX(i), from.getX(i + 1), from.getX(i + 2)];
    middle.set(0, 0, 0);
    for (const c of corners) middle.add(new THREE.Vector3(at.getX(c), at.getY(c), at.getZ(c)).divideScalar(3));
    const lid = lids.find(({ box }) => box.containsPoint(middle))?.id;
    faces.set(lid, [...(faces.get(lid) ?? []), ...corners]);
  }
  return [...faces].map(([piece, index]) => ({ piece, shape: shape.clone().setIndex(index) }));
}

/** So much further than a piece of the car reaches what sits on it, in metres: to the side, up and down, along. */
const SITS_ON: Partial<Record<PieceId, [side: number, up: number, down: number, along: number]>> = {
  bumperFront: [0.2, 0.25, 0.25, 0.45],
  doorLeft: [0.12, 0.1, 0.1, 0.02],
  doorRight: [0.12, 0.1, 0.1, 0.02],
  bonnet: [0.1, 0.5, 0.05, 0.06],
  boot: [0.1, 0.3, 0.05, 0.06],
};
/** What touches belongs together: a plate and its rivets, a ram with its teeth and its arms. */
function touching(shape: THREE.BufferGeometry) {
  let groups = thingsIn(shape).map((corners) => {
    const box = new THREE.Box3();
    for (const c of corners) box.expandByPoint(FROM.fromBufferAttribute(shape.attributes.position, c));
    return { box, boxes: [box.clone()], corners };
  });
  for (let n = 0; n < groups.length; n++) {
    const one = groups[n];
    for (let again = true; again; ) {
      // Not the box around all of them: two plates beside each other do not touch.
      const more = groups.filter((g) => g !== one && g.boxes.some((a) => one.boxes.some((b) => a.intersectsBox(b))));
      for (const g of more) {
        one.box.union(g.box);
        one.boxes.push(...g.boxes);
        one.corners = [...one.corners, ...g.corners];
      }
      groups = groups.filter((g) => !more.includes(g));
      n = groups.indexOf(one);
      again = more.length > 0;
    }
  }
  return groups;
}
/** Sorts everything that was put onto the car by the piece of it on which it sits: that takes it along when it flies open or off. Each thing stays whole. */
export function cutThings(shape: THREE.BufferGeometry, pieces: WreckParts['pieces']) {
  const from = shape.index!,
    boxes = Object.entries(SITS_ON).flatMap(([id, [side, up, down, along]]) => {
      const box = new THREE.Box3();
      const { skins = [], painted, detail: small, shiny } = pieces[id as PieceId] ?? {};
      // A bumper may be nothing but a chrome bar.
      for (const g of [...skins, painted, small, shiny])
        if (g) box.union(new THREE.Box3().setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute));
      if (box.isEmpty()) return [];
      box.min.sub(new THREE.Vector3(side, down, along));
      box.max.add(new THREE.Vector3(side, up, along));
      return [{ id: id as PieceId, box }];
    }),
    owner = new Map<number, PieceId | undefined>(),
    faces = new Map<PieceId | undefined, number[]>();
  for (const { box: thing, corners } of touching(shape)) {
    const middle = thing.getCenter(new THREE.Vector3()),
      id = boxes.find(({ box }) => box.containsPoint(middle))?.id;
    for (const c of corners) owner.set(c, id);
  }
  for (let i = 0; i < from.count; i += 3) {
    const id = owner.get(from.getX(i)),
      list = faces.get(id) ?? [];
    list.push(from.getX(i), from.getX(i + 1), from.getX(i + 2));
    faces.set(id, list);
  }
  return [...faces].map(([piece, index]) => ({ piece, shape: shape.clone().setIndex(index) }));
}

const BLACK = 0x1d1f24;
function spoiler(kind: string, at: Surface, { length, width }: CarSpec, paint: THREE.Material): THREE.Object3D[] {
  let z = -length / 2 + 0.28;
  while (at(0, z) === undefined && z < 0) z += 0.05;
  const y = at(0, z) ?? 0.8,
    legs = new Batch(),
    [wide, high, deep, thick] = {
      lip: [0.84, 0.07, 0.26, 0.05],
      wing: [0.96, 0.42, 0.4, 0.05],
      barn: [1.25, 0.85, 0.85, 0.08],
    }[kind] ?? [0.8, 0.1, 0.3, 0.05];
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(width * wide, thick, deep).rotateX(kind === 'lip' ? 0.3 : 0.2),
    paint,
  );
  plate.position.set(0, y + high, z);
  for (const s of [-1, 1]) {
    legs.box(BLACK, 0.06, high, 0.16, s * width * 0.3, y, z);
    // Plates at both ends, as racing cars have them
    if (kind !== 'lip')
      legs.box(BLACK, 0.045, 0.26 * (kind === 'barn' ? 2 : 1), deep * 1.1, (s * width * wide) / 2, y + high - 0.1, z);
  }
  if (kind === 'barn')
    // It is a real barn door, with boards and a cross.
    for (const k of [-2, -1, 0, 1, 2])
      legs.box(0x8a6242, 0.05, 0.02, deep * 0.96, (k * width * wide) / 5.4, y + high + thick * 0.6, z);
  const steel = new THREE.Mesh(legs.geometry()!, detail);
  return [plate, steel];
}

/** Something silly on top. Returns what turns, if anything does. */
function roofThing(kind: string, at: Surface): { things: THREE.Object3D[]; spins?: THREE.Object3D } {
  // The highest place near the middle
  let z = 0;
  for (let k = -1.2; k <= 0.8; k += 0.1) if ((at(0, k) ?? 0) > (at(0, z) ?? 0) + 0.01) z = k;
  const y = (at(0, z) ?? 1.2) - 0.01,
    b = new Batch();
  if (kind === 'hat') {
    b.cylinder(BLACK, 0.42, 0.42, 0.04, 0, y, z, 28).cylinder(BLACK, 0.29, 0.26, 0.46, 0, y + 0.03, z, 28);
    b.cylinder(0xd23a2c, 0.272, 0.268, 0.09, 0, y + 0.05, z, 28);
  } else if (kind === 'crown') {
    b.add(new THREE.CylinderGeometry(0.34, 0.29, 0.2, 24, 1, true), 0xffc23a, 0, y + 0.11, z);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      b.add(new THREE.ConeGeometry(0.085, 0.2, 6), 0xffc23a, Math.sin(a) * 0.325, y + 0.28, z + Math.cos(a) * 0.325);
      b.ball(i % 2 ? 0xe0352b : 0x3aa0ff, 0.045, Math.sin(a) * 0.325, y + 0.4, z + Math.cos(a) * 0.325, 8);
    }
  } else if (kind === 'pizza') {
    b.cylinder(0xe0a458, 0.56, 0.54, 0.07, 0, y, z, 32).cylinder(0xf6cf5a, 0.48, 0.48, 0.02, 0, y + 0.065, z, 32);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4,
        r = 0.1 + (i % 4) * 0.095;
      b.cylinder(0xc8392b, 0.07, 0.07, 0.02, Math.sin(a) * r, y + 0.08, z + Math.cos(a) * r, 12);
    }
  } else if (kind === 'fin') {
    const shape = new THREE.Shape([
      new THREE.Vector2(0.42, 0),
      new THREE.Vector2(0.1, 0.36),
      new THREE.Vector2(-0.3, 0.6),
      new THREE.Vector2(-0.22, 0.28),
      new THREE.Vector2(-0.34, 0),
    ]);
    b.add(
      new THREE.ExtrudeGeometry(shape, {
        depth: 0.06,
        bevelEnabled: true,
        bevelSize: 0.03,
        bevelThickness: 0.03,
        bevelSegments: 2,
      })
        .translate(0, 0, -0.03)
        .rotateY(-Math.PI / 2),
      0x5f6b78,
      0,
      y,
      z,
    );
  } else {
    b.cylinder(0xd23a2c, 0.3, 0.34, 0.12, 0, y, z, 24).cylinder(0x8d949b, 0.03, 0.03, 0.22, 0, y + 0.1, z, 8);
    const blades = new Batch();
    for (const s of [-1, 1]) blades.soft(s > 0 ? 0xffc23a : 0x3aa0ff, 0.44, 0.025, 0.12, s * 0.24, 0, 0, 0.01);
    const spins = new THREE.Mesh(blades.geometry()!, detail);
    spins.position.set(0, y + 0.33, z);
    return { things: [new THREE.Mesh(b.geometry()!, detail), spins], spins };
  }
  return { things: [new THREE.Mesh(b.geometry()!, detail)] };
}

const IRON = 0x6f757c,
  RIVET = 0xb4b9be,
  STEEL = 0xc4c9ce,
  TAPE = 0xf0dfae;
/** The middle of the bonnet, and how long it is. In a limousine it is further in front. */
function bonnetOf({ id, stretch = 0 }: CarSpec) {
  const [from, to] = CAR_CATALOG[id].panels.bonnet;
  return { z: (from + to) / 2 + stretch / 2, long: to - from };
}
/** An engine that one sees: it did not fit under the bonnet, or nobody wanted to hide it. */
function engineOn(b: Batch, kind: string, y: number, spec: CarSpec) {
  const { z, long } = bonnetOf(spec),
    w = spec.width;
  if (kind === 'big') {
    const deep = Math.min(0.62, Math.max(0.36, long * 0.85));
    b.soft(0x3c4046, w * 0.34, 0.2, deep, 0, y, z, 0.03).soft(STEEL, w * 0.24, 0.13, deep * 0.9, 0, y + 0.19, z, 0.03);
    // The scoop, open to the front
    b.soft(0xc8392b, w * 0.2, 0.13, deep * 0.5, 0, y + 0.31, z + 0.02, 0.04);
    b.box(0x17181b, w * 0.16, 0.08, 0.02, 0, y + 0.335, z + 0.02 + deep * 0.25);
    for (const s of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const pz = z - deep * 0.38 + (i * deep * 0.76) / 3;
        b.add(
          new THREE.CylinderGeometry(0.03, 0.03, 0.26, 8),
          STEEL,
          s * (w * 0.17 + 0.07),
          y + 0.12,
          pz,
          0,
          0,
          -s * 0.9,
        );
        b.add(new THREE.TorusGeometry(0.03, 0.009, 5, 10), 0x2a2c30, s * (w * 0.17 + 0.17), y + 0.2, pz, 0, s * 1.2, 0);
      }
  } else if (kind === 'electric') {
    b.soft(0x22252b, w * 0.4, 0.2, 0.36, 0, y, z, 0.03).soft(0xffc93c, w * 0.41, 0.06, 0.37, 0, y + 0.1, z, 0.02);
    for (const s of [-1, 1]) b.cylinder(s > 0 ? 0xd23a2c : 0x2f8fd0, 0.035, 0.035, 0.06, s * w * 0.12, y + 0.2, z, 10);
    // A lightning on top, as everybody knows it from a fuse box
    b.box(0xffe27a, 0.05, 0.015, 0.14, 0.02, y + 0.2, z + 0.05, 0.5).box(
      0xffe27a,
      0.05,
      0.015,
      0.14,
      -0.02,
      y + 0.2,
      z - 0.05,
      0.5,
    );
  } else if (kind === 'small') {
    b.soft(0x4f9a66, w * 0.15, 0.13, 0.2, 0, y, z, 0.03).cylinder(STEEL, 0.03, 0.03, 0.05, 0.06, y + 0.12, z + 0.04, 8);
    // A chimney, and the wheel that one turns to start it
    b.cylinder(0x2a2c30, 0.02, 0.02, 0.28, -0.06, y + 0.1, z - 0.04, 8).cylinder(
      0xd23a2c,
      0.034,
      0.026,
      0.04,
      -0.06,
      y + 0.37,
      z - 0.04,
      8,
    );
    b.add(new THREE.TorusGeometry(0.1, 0.017, 6, 18), 0xe0b23e, w * 0.075 + 0.05, y + 0.1, z, 0, Math.PI / 2, 0);
    for (let i = 0; i < 2; i++)
      b.add(new THREE.BoxGeometry(0.014, 0.19, 0.018), 0xe0b23e, w * 0.075 + 0.05, y + 0.1, z, (i * Math.PI) / 2);
  }
}
/** From the battery to a plug that hangs down behind. */
function cableOn(b: Batch, at: Surface, spec: CarSpec) {
  const { z } = bonnetOf(spec),
    w = spec.width;
  // The cable lies along the car, beside the windows, and its plug hangs down behind
  // Some cars have wheels that stand beside the body, and there is nothing below a cable.
  let side = w * 0.43;
  while (side > 0.2 && [z - 0.2, 0, -spec.length * 0.36].some((cz) => at(side, cz) === undefined)) side -= 0.03;
  let last: [number, number] | undefined;
  for (let k = 0; k <= 30; k++) {
    const cz = z - 0.15 - ((z - 0.15 + spec.length / 2 - 0.12) * k) / 30,
      cy = at(side, cz);
    if (cy === undefined) continue;
    if (last) {
      const [pz, py] = last,
        dz = cz - pz,
        dy = cy - py;
      b.add(
        new THREE.CylinderGeometry(0.022, 0.022, Math.hypot(dz, dy) + 0.02, 6),
        0x2a8f4f,
        side,
        (cy + py) / 2 + 0.02,
        (cz + pz) / 2,
        Math.atan2(dz, dy),
      );
    }
    last = [cz, cy];
  }
  if (last) b.soft(0xf4f1e8, 0.09, 0.14, 0.07, side, last[1] - 0.16, last[0] - 0.05, 0.02);
}
/** Plates with rivets on both sides and on the roof, and a ram in front. */
function ironOn(
  b: Batch,
  at: Surface,
  over: Surface,
  flank: Flank,
  nose: ReturnType<typeof noseOf>,
  { id, length, width, wheelRadius }: CarSpec,
) {
  const between = (length * 0.32 - wheelRadius - 0.14) * 2,
    { sill } = CAR_CATALOG[id].body,
    low = Math.max(wheelRadius * 0.85, sill + 0.06);
  const n = Math.max(2, Math.round(between / 0.75)),
    each = between / n;
  for (let i = 0; i < n; i++) {
    const z = -between / 2 + (i + 0.5) * each,
      // On the widest place behind the plate
      wide = Math.max(
        ...[0.05, 0.18, 0.31].flatMap((h) => [-0.4, 0, 0.4].map((e) => flank(low + h, z + e * each) ?? 0)),
      );
    if (!wide) continue;
    for (const s of [-1, 1]) {
      const x = s * (wide + 0.005);
      b.soft(i % 2 ? IRON : 0x62686f, 0.05, 0.36, each - 0.03, x, low, z, 0.012);
      for (const e of [-1, 1])
        for (const h of [0.05, 0.31]) b.ball(RIVET, 0.02, x + s * 0.028, low + h, z + e * (each / 2 - 0.07), 6);
    }
  }
  // Over the roof, where it is highest
  let top = 0;
  for (let k = -1.2; k <= 0.8; k += 0.1) if ((at(0, k) ?? 0) > (at(0, top) ?? 0) + 0.01) top = k;
  // On what stands there already, if that is as flat and as large as the plate. Not on a sign, and not on a giant ice cream.
  const roof = at(0, top) ?? 1.2,
    above = over(0, top) ?? roof,
    flat = [-1, 1].every((s) =>
      [-1, 1].every((e) => Math.abs((over(s * width * 0.2, top + e * 0.2) ?? 0) - above) < 0.06),
    ),
    y = flat && above - roof < 0.35 ? above : roof;
  b.soft(IRON, width * 0.5, 0.035, 0.5, 0, y - 0.005, top, 0.012);
  for (const s of [-1, 1]) for (const e of [-1, 1]) b.ball(RIVET, 0.022, s * width * 0.21, y + 0.03, top + e * 0.19, 6);
  // The ram: a beam with teeth, held by two arms
  const beam = Math.max(wheelRadius + 0.1, sill + 0.2),
    front = Math.max(...[0, 0.3, 0.6].map((k) => nose((width / 2) * k, beam) ?? length / 2 - 0.1)) + 0.07;
  b.soft(IRON, width * 0.92, 0.2, 0.13, 0, beam - 0.1, front, 0.03);
  for (const s of [-1, 1]) b.box(0x3c4046, 0.1, 0.1, 0.4, s * width * 0.28, beam - 0.05, front - 0.22);
  for (let i = 0; i < 5; i++)
    b.add(new THREE.ConeGeometry(0.06, 0.2, 7), STEEL, ((i - 2) * width * 0.84) / 4.6, beam, front + 0.15, Math.PI / 2);
}
/** A body of paper: it is held together with sticky tape, more or less straight. */
function tapeOn(b: Batch, at: Surface, flank: Flank, { id, length, width, wheelRadius }: CarSpec) {
  const low = Math.max(wheelRadius * 1.4, CAR_CATALOG[id].body.sill + 0.28);
  const strip = (x: number, z: number, long: number, turn: number) => {
    const parts = 6;
    for (let i = 0; i < parts; i++) {
      // In short pieces, so that it follows the car
      const k = ((i + 0.5) / parts - 0.5) * long,
        px = x + Math.cos(turn) * k,
        pz = z - Math.sin(turn) * k,
        y = at(px, pz, true);
      if (y !== undefined) b.box(TAPE, long / parts + 0.012, 0.014, 0.12, px, y + 0.005, pz, turn);
    }
  };
  for (const [x, z, turn] of [
    [0.25, 0.36, 0.5],
    [0.12, 0.3, -0.8],
    [-0.3, 0.02, 0.9],
    [0.2, -0.06, -0.35],
    [-0.1, -0.3, 0.4],
    [-0.28, 0.38, 1.4],
    [-0.1, 0.4, -0.5],
    [0.15, -0.42, -0.9],
    [-0.12, -0.44, 0.7],
  ])
    strip(x * width, z * length, 0.6, turn);
  // Crosses on the doors, as on a knee
  for (const z of [0.1, -0.08]) {
    const wide = flank(low, z * length);
    if (!wide) continue;
    for (const s of [-1, 1])
      for (const turn of [0.75, -0.75])
        b.add(new THREE.BoxGeometry(0.014, 0.1, 0.5), TAPE, s * (wide + 0.006), low, z * length, turn);
  }
}
/** Racing tyres are smooth, with a yellow ring, and bath soap is pink. */
function tyreOn(kind: string | undefined, { id, wheelRadius }: CarSpec): THREE.BufferGeometry | undefined {
  if (kind !== 'race' && kind !== 'hard') return undefined;
  // Over the blocks of a knobbly tyre
  const r = wheelRadius + (CAR_CATALOG[id].wheels.tread ? 0.03 : 0);
  const b = new Batch(),
    w = CAR_CATALOG[id].wheels.width * (kind === 'race' ? 1.16 : 1.02),
    flat = Math.PI / 2;
  b.add(
    new THREE.CylinderGeometry(r * 1.006, r * 1.006, w * 0.9, 36, 1, true),
    kind === 'race' ? 0x141416 : 0xf2a9c4,
    0,
    0,
    0,
    0,
    0,
    flat,
  );
  for (const s of [-1, 1]) {
    // From the tread to the side
    b.add(
      new THREE.CylinderGeometry(s > 0 ? r * 0.93 : r * 1.006, s > 0 ? r * 1.006 : r * 0.93, w * 0.06, 36, 1, true),
      kind === 'race' ? 0x141416 : 0xf2a9c4,
      -s * w * 0.48,
      0,
      0,
      0,
      0,
      flat,
    );
    b.add(
      new THREE.TorusGeometry(r * 0.86, r * 0.032, 6, 36),
      kind === 'race' ? 0xffc93c : 0xfbe3ec,
      s * w * 0.49,
      0,
      0,
      0,
      flat,
    );
  }
  return b.geometry();
}

/** A soft light on the road, around the shadow of the car. */
function glow({ length, width }: CarSpec, color: number): THREE.Mesh {
  const g = new THREE.PlaneGeometry(width * 2.3, length * 1.5, 12, 12).rotateX(-Math.PI / 2),
    at = g.attributes.position,
    c = new THREE.Color(color),
    colors: number[] = [];
  for (let i = 0; i < at.count; i++) {
    // Brightest below the sills, and nothing at the edge
    const d = Math.hypot(at.getX(i) / (width * 1.15), at.getZ(i) / (length * 0.75)),
      light = Math.max(0, 1 - d) ** 1.2;
    // How much light there is goes into the alpha: in a picture for the garage there is nothing behind it, and dark light would be a black patch.
    colors.push(c.r, c.g, c.b, light);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  const mesh = new THREE.Mesh(g, glowLight());
  mesh.name = NO_PAINT;
  mesh.position.y = 0.05;
  mesh.renderOrder = 2;
  return mesh;
}

export interface Extras {
  /** On the body, and on the road below the car. */
  body: THREE.Object3D[];
  road: THREE.Object3D[];
  /** One of those on the body. It is painted on, so a dent goes through it and it opens with the bonnet. */
  stripes?: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  /** Of those on the body: what is screwed or stuck onto it, and goes with its pieces in a crash. */
  loose?: THREE.BufferGeometry[];
  /**
   * An engine on the bonnet. For whoever sits behind it, it ducks: `inside` is how much of its height is left, so that one sees the road and knows that it is there.
   */
  duck?: { mesh: THREE.Mesh; base: number; high: number; z: number; inside: number };
  spins?: THREE.Object3D;
  rims?: THREE.Material;
  /** Around every wheel, for tyres that do not look like the usual ones. */
  tyre?: THREE.BufferGeometry;
  /** Everything here belongs to one car only. */
  dispose(): void;
}
/** Kinds of paint and light that only tuned cars have. The graphics card should know them before a friend comes around the corner with them. */
export function extraSamples(): THREE.Object3D[] {
  const tiny = new THREE.PlaneGeometry(0.01, 0.01);
  // With alpha, as the glow has it
  tiny.setAttribute('color', new THREE.Float32BufferAttribute(new Array(16).fill(1), 4));
  return [stripePaint(0xffffff), glowLight(), rimPaint(0xffffff)].map((m) => {
    const mesh = new THREE.Mesh(tiny, m);
    mesh.receiveShadow = true;
    return mesh;
  });
}
/** Everything that somebody has put onto this car in the tuning shop. Nothing for a car as it comes. */
export function makeExtras(spec: CarSpec, parts: CarParts, paint: THREE.Material): Extras | undefined {
  const { style = {}, wing, shows = {} } = spec;
  if (!wing && !Object.keys(style).length && !Object.values(shows).some((v) => v && v !== 'usual')) return undefined;
  const { shell, cabin } = parts,
    at = surfaceOf({ shell, cabin }),
    // With everything that stands on it, such as a roof rack or an engine that was there before
    over = surfaceOf(parts),
    extras: Extras = {
      body: [],
      road: [],
      dispose() {
        for (const o of [...extras.body, ...extras.road]) {
          if (!(o instanceof THREE.Mesh)) continue;
          o.geometry.dispose();
          // Plastic belongs to all cars, and the paint to the car itself.
          if (o.material !== detail && o.material !== paint) o.material.dispose();
        }
        extras.rims?.dispose();
        extras.tyre?.dispose();
      },
    },
    fix = (shape?: THREE.BufferGeometry) => {
      if (!shape) return undefined;
      const mesh = new THREE.Mesh(shape, detail);
      extras.body.push(mesh);
      extras.loose = [...(extras.loose ?? []), shape];
      return mesh;
    },
    stripe = lookColor(spec, 'stripes'),
    neon = lookColor(spec, 'neon'),
    rims = lookColor(spec, 'rims');
  if (stripe !== undefined) {
    extras.stripes = stripes(at, spec.length, stripe);
    extras.body.push(extras.stripes);
  }
  if (wing) extras.body.push(...spoiler(wing, at, spec, paint));
  if (shows.body === 'armour' || shows.body === 'light') {
    const b = new Batch();
    if (shows.body === 'armour') ironOn(b, at, over, flankOf({ shell, cabin }), noseOf({ shell }), spec);
    else tapeOn(b, at, flankOf({ shell, cabin }), spec);
    fix(b.geometry());
  }
  if (shows.engine && shows.engine !== 'usual') {
    const b = new Batch(),
      { z } = bonnetOf(spec),
      base = (over(0, z) ?? 0.8) - 0.05;
    engineOn(b, shows.engine, base, spec);
    if (shows.engine === 'electric') {
      // Apart from the battery: when that ducks, the cable stays where it is.
      const cable = new Batch();
      cableOn(cable, at, spec);
      fix(cable.geometry());
    }
    const shape = b.geometry();
    if (shape) {
      const mesh = fix(shape.translate(0, -base, 0))!;
      mesh.userData.engine = base;
      mesh.position.y = base;
      shape.computeBoundingBox();
      const high = shape.boundingBox!.max.y,
        { eye } = parts.seat,
        // The lines from the eyes of the driver to the road 18 metres ahead, and to the car in front. They go down, so the far end of the engine counts.
        lineTo = (height: number, far: number) => eye[1] + ((height - eye[1]) * (z + 0.35 - eye[2])) / (far - eye[2]),
        free = Math.min(lineTo(0, 18), lineTo(0.9, 9.5)) - 0.04,
        left = Math.min(1, (free - base) / high);
      extras.duck = { mesh, base, high, z, inside: left < 0.12 ? 0 : left };
    }
  }
  extras.tyre = tyreOn(shows.tyres, spec);
  if (style.roof && style.roof !== 'usual') {
    const { things, spins } = roofThing(style.roof, at);
    extras.body.push(...things);
    extras.spins = spins;
  }
  if (neon !== undefined) extras.road.push(glow(spec, neon));
  if (rims !== undefined) extras.rims = rimPaint(rims);
  for (const o of extras.body) if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  return extras;
}
