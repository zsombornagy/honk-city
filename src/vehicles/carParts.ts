import * as THREE from 'three';
import { Batch } from '../graphics/batch';
import { CAR_CATALOG, type CarDefinition, type CarId, type CarSpec, type Seat } from './catalog';
import { BLACK, CHROME, PLASTIC } from './catalog/colors';
import { interiorGeometry } from './interior';
import {
  type BodyShape,
  bodyGeometry,
  bodySection,
  cabinGeometry,
  curve,
  DARK,
  PAINT,
  pebble,
  tyreProfile,
} from './loft';

export const axlesOf = (spec: CarSpec) => [-spec.length * 0.32, spec.length * 0.32];

export interface CarParts {
  shell: THREE.BufferGeometry;
  cabin?: THREE.BufferGeometry;
  painted?: THREE.BufferGeometry;
  detail: THREE.BufferGeometry;
  shiny: THREE.BufferGeometry;
  lamps: THREE.BufferGeometry;
  brakes: THREE.BufferGeometry;
  plates: THREE.BufferGeometry;
  wheel: THREE.BufferGeometry;
  rim: THREE.BufferGeometry;
  windows?: THREE.BufferGeometry;
  /** Seats and a driver, seen from outside. */
  interior: THREE.BufferGeometry;
  seat: Seat;
}
const cache = new Map<CarId, CarParts>();

/** A car as separate shapes, before they are merged. */
export interface CarDrawing {
  shell: THREE.BufferGeometry;
  cabin?: THREE.BufferGeometry;
  /** Painted, plastic and so on: every batch has one material. */
  painted: Batch;
  detail: Batch;
  shiny: Batch;
  lamps: Batch;
  brakes: Batch;
  plates: Batch;
  windows: Batch;
  /** Height of the body, and half of its width, along the car. */
  top: (z: number) => number;
  width: (z: number) => number;
  /** Ends of the body along z. */
  front: number;
  back: number;
}

type Cabin = NonNullable<CarDefinition['cabin']>;
/** The driver sits on the left, close to the windscreen, and looks over the bonnet. */
function seatIn(cabin: Cabin, eyeY: number, top: (z: number) => number): Seat {
  const { low, high } = cabin,
    belt = top(low.front);
  return {
    eye: [low.w * 0.4, eyeY, high.front - 0.4],
    cowl: low.front,
    cowlY: Math.min(belt + 0.02, eyeY - 0.27),
    half: low.w - 0.03,
    roof: high.y,
    header: high.front,
    belt,
  };
}

/** Draws everything but the wheels. */
export function drawCar(spec: CarSpec): CarDrawing {
  const { cabin, archGap, mirrors, doorHandles, addDetails, ...design } = CAR_CATALOG[spec.id];
  const body: BodyShape = {
    ...design.body,
    wheels: axlesOf(spec),
    wheelY: spec.wheelRadius,
    arch: spec.wheelRadius + archGap,
  };
  const top = curve(body.top),
    width = curve(body.width);
  const plain = new Batch(),
    metal = new Batch(),
    lamp = new Batch(),
    brake = new Batch(),
    painted = new Batch(),
    plates = new Batch(),
    panes = new Batch();
  const front = body.top.at(-1)![0],
    back = -front,
    w = width(0);
  const bothSides = (draw: (side: 1 | -1) => void) => {
    draw(1);
    draw(-1);
  };

  // Underside and the dark inside of the wheel arches.
  for (let i = 0, n = 12, l = (spec.length * 0.94) / n; i < n; i++) {
    const z = (i + 0.5 - n / 2) * l,
      low = Math.min(top(z - l), top(z), top(z + l));
    plain.box(
      BLACK,
      w * 1.3,
      Math.min(low - 0.14, spec.wheelRadius + body.wheelY + 0.18) - body.sill,
      l,
      0,
      body.sill + 0.02,
      z,
    );
  }

  const noseHeight = (body.sill + top(front)) / 2;
  // Mirrors, door handles, wipers
  const mz = cabin ? cabin.low.front - 0.42 : 1.22,
    my = cabin ? top(mz) + 0.12 : 1.5,
    mx = (cabin ? cabin.low.w : width(mz)) + 0.05;
  bothSides((s) => {
    plain.add(new THREE.BoxGeometry(0.16, 0.035, 0.05), PLASTIC, s * mx, my - 0.05, mz);
    (mirrors.painted ? painted : plain).add(pebble(0.13, mirrors.height, 0.17), PLASTIC, s * (mx + 0.13), my, mz);
    metal.add(pebble(0.1, 0.11, 0.02), CHROME, s * (mx + 0.13), my, mz - 0.085);
    for (const g of body.gaps.slice(0, doorHandles.count))
      metal.add(pebble(0.035, 0.035, 0.17), doorHandles.color, s * (width(g) + 0.02), top(g) - 0.24, g + 0.14);
  });
  if (cabin)
    for (const x of [-0.28, 0.22])
      plain.add(
        new THREE.BoxGeometry(0.5, 0.012, 0.02),
        BLACK,
        x,
        top(cabin.low.front) + 0.075,
        cabin.low.front - 0.02,
        0,
        0,
        0.12,
      );

  const section = bodySection(body);
  /** Follows the outline between two of its points. */
  const follow = (points: [number, number, number][], from: 0 | 1, at: number) => {
    const to = from ? 0 : 1;
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      if ((a[from] - at) * (b[from] - at) <= 0 && a[from] !== b[from])
        return a[to] + ((b[to] - a[to]) * (at - a[from])) / (b[from] - a[from]);
    }
    return points.at(-1)![to];
  };
  const numberPlate = (y: number, z: number, turn: number) => {
    const out = Math.cos(turn);
    plain.add(pebble(0.53, 0.155, 0.02, 8), BLACK, 0, y, z - out * 0.011);
    for (const x of [-0.2, 0.2])
      metal.add(new THREE.SphereGeometry(0.007, 6, 4), CHROME, x, y + 0.045, z + out * 0.002);
    return plates.add(new THREE.PlaneGeometry(0.5, 0.125), 0xffffff, 0, y, z, 0, turn);
  };

  addDetails({
    plain,
    metal,
    painted,
    lamps: lamp,
    brakes: brake,
    windows: panes,
    front,
    back,
    noseHeight,
    sill: body.sill,
    axles: body.wheels,
    heightAt: top,
    widthAt: width,
    radius: body.radius,
    // The first points run outwards over the top, the others down the side.
    onTop: (x, z) => follow(section(z).slice(0, 13), 0, Math.abs(x)),
    onSide: (y, z) => follow(section(z).slice(12, -1), 1, y),
    bothSides,
    numberPlate,
  });

  return {
    shell: bodyGeometry({
      ...body,
      // The shelf behind the back window and the edge below the windscreen are not painted.
      cover: (z, across) =>
        cabin &&
        z > cabin.low.back - 0.05 * Math.cos((across * Math.PI) / 2) &&
        z < cabin.low.front - 0.02 &&
        across * (width(z) - body.radius) < cabin.low.w - 0.06
          ? DARK
          : (body.cover?.(z, across) ?? PAINT),
      open:
        cabin && ((z, x) => z > cabin.low.back + 0.06 && z < cabin.low.front - 0.08 && Math.abs(x) < cabin.low.w - 0.1),
    }),
    cabin: cabin && cabinGeometry({ ...cabin, low: { ...cabin.low, y: (z) => top(z) - 0.02 } }),
    painted,
    detail: plain,
    shiny: metal,
    lamps: lamp,
    brakes: brake,
    plates,
    windows: panes,
    top,
    width,
    front,
    back,
  };
}

/** The face of a rim: a disc with a window between every two spokes. */
function rimFace(r: number, spokes: number, spokeWidth: number) {
  const shape = new THREE.Shape().absarc(0, 0, r * 0.97, 0, Math.PI * 2, false),
    half = Math.PI / spokes,
    // Spokes get a little wider towards the middle of the wheel.
    outer = half - Math.min(half * 0.6, spokeWidth * 0.42),
    inner = Math.max(half * 0.28, half - spokeWidth * 0.95);
  for (let i = 0; i < spokes; i++) {
    const a = (i + 0.5) * half * 2,
      hole = new THREE.Path(),
      at = (radius: number, turn: number) => [Math.cos(a + turn) * radius, Math.sin(a + turn) * radius] as const;
    hole.moveTo(...at(r * 0.36, -inner));
    hole.lineTo(...at(r * 0.82, -outer));
    hole.quadraticCurveTo(...at(r * 0.9, -outer), ...at(r * 0.9, -outer * 0.7));
    hole.absarc(0, 0, r * 0.9, a - outer * 0.7, a + outer * 0.7, false);
    hole.quadraticCurveTo(...at(r * 0.9, outer), ...at(r * 0.82, outer));
    hole.lineTo(...at(r * 0.36, inner));
    hole.lineTo(...at(r * 0.31, 0));
    shape.holes.push(hole);
  }
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: r * 0.07,
    bevelEnabled: true,
    bevelThickness: r * 0.025,
    bevelSize: r * 0.02,
    bevelSegments: 1,
    curveSegments: 5,
  });
  // The middle lies deeper than the edge.
  const at = g.attributes.position;
  for (let i = 0; i < at.count; i++)
    at.setZ(i, at.getZ(i) - r * 0.13 * (1 - Math.min(1, Math.hypot(at.getX(i), at.getY(i)) / r) ** 2));
  g.computeVertexNormals();
  return g;
}
/** Tyre and rim. */
function drawWheel(spec: CarSpec) {
  const { wheels } = CAR_CATALOG[spec.id];
  const R = spec.wheelRadius,
    tw = wheels.width,
    rim = R * wheels.rim;
  const tyre = new Batch(),
    hub = new Batch(),
    flat = Math.PI / 2;
  tyre.add(new THREE.LatheGeometry(tyreProfile(R, tw, rim), 40), 0x1d1d20, 0, 0, 0, 0, 0, flat);
  for (const s of [-1, 1]) {
    // A ring on the side, and marks like the writing on a real tyre
    tyre.add(new THREE.TorusGeometry(R * 0.885, R * 0.012, 4, 40), 0x26262a, s * tw * 0.5, 0, 0, 0, flat);
    for (let i = 0; i < 14; i++) {
      if (i % 7 > 3) continue;
      const a = (i / 14) * Math.PI * 2;
      tyre.add(
        new THREE.BoxGeometry(0.008, R * 0.07, R * 0.13),
        0x3d3e42,
        s * tw * 0.499,
        Math.cos(a) * (rim + R * 0.92) * 0.5,
        Math.sin(a) * (rim + R * 0.92) * 0.5,
        a,
      );
    }
  }
  if (wheels.tread)
    for (let i = 0; i < 22; i++)
      for (const s of [-1, 1]) {
        const a = ((i + (s > 0 ? 0.5 : 0)) / 22) * Math.PI * 2;
        tyre.add(
          new THREE.BoxGeometry(tw * 0.46, 0.09, 0.13),
          0x1d1d20,
          s * tw * 0.25,
          Math.cos(a) * (R - 0.02),
          Math.sin(a) * (R - 0.02),
          a,
        );
      }
  // Behind the spokes: a dark well with the brake disc
  tyre.add(new THREE.CylinderGeometry(rim * 0.98, rim * 0.98, tw * 0.4, 24), 0x0e0e10, 0, 0, 0, 0, 0, flat);
  for (const s of [-1, 1]) {
    const face = rimFace(rim, wheels.spokes, wheels.spokeWidth);
    hub
      .add(new THREE.CylinderGeometry(rim * 0.66, rim * 0.66, 0.012, 28), 0x8d9298, s * tw * 0.21, 0, 0, 0, 0, flat)
      .add(new THREE.TorusGeometry(rim * 0.99, 0.012 + R * 0.018, 8, 36), CHROME, s * tw * 0.43, 0, 0, 0, flat)
      .add(face, wheels.spokeColor, s * tw * 0.36, 0, 0, 0, s * flat)
      .add(
        new THREE.CylinderGeometry(rim * 0.1, rim * 0.13, 0.03, 16),
        CHROME,
        s * (tw * 0.36 + rim * 0.0),
        0,
        0,
        0,
        0,
        -s * flat,
      );
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      hub.add(
        new THREE.CylinderGeometry(rim * 0.03, rim * 0.03, 0.02, 6),
        0x6d7278,
        s * tw * 0.36,
        Math.cos(a) * rim * 0.2,
        Math.sin(a) * rim * 0.2,
        0,
        0,
        flat,
      );
    }
  }
  return { wheel: tyre.geometry()!, rim: hub.geometry()! };
}

/** All cars of a kind share their shapes, only the paint differs. */
export function carParts(spec: CarSpec): CarParts {
  const known = cache.get(spec.id);
  if (known) return known;
  const { cabin, eyeLevel, seat } = CAR_CATALOG[spec.id],
    drawing = drawCar(spec),
    { top } = drawing;
  const eyeY = cabin ? top(0) + (cabin.high.y - top(0)) * eyeLevel : 0;
  const place = seat ?? seatIn(cabin!, eyeY, top);
  const all: CarParts = {
    shell: drawing.shell,
    cabin: drawing.cabin,
    painted: drawing.painted.geometry(),
    detail: drawing.detail.geometry()!,
    shiny: drawing.shiny.geometry()!,
    lamps: drawing.lamps.geometry()!,
    brakes: drawing.brakes.geometry()!,
    plates: drawing.plates.geometry()!,
    ...drawWheel(spec),
    windows: drawing.windows.geometry(),
    interior: interiorGeometry(spec, place),
    seat: place,
  };
  cache.set(spec.id, all);
  return all;
}
