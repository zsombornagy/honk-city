import * as THREE from 'three';
import { Batch } from '../graphics/batch';
import { CAR_CATALOG, type CarDefinition, type CarSpec, type Seat } from './catalog';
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
import { apart, type Dough, doughOf, longer, longerThings, plainOf, shapeName } from './stretch';

export const axlesOf = (spec: CarSpec) =>
  [-1, 1].map((end) => end * (plainOf(spec).length * 0.32 + (spec.stretch ?? 0) / 2));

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
  /** Of a limousine: where it was made longer. */
  dough?: Dough;
}
const cache = new Map<string, CarParts>();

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

/** The upper edge of the windscreen is at least so steep above the eyes: 1 up on 2.2 ahead, or 24 degrees. */
const LEAN = 2.2;
type Cabin = NonNullable<CarDefinition['cabin']>;
/** The driver sits on the left, close to the windscreen, and looks over the bonnet. */
function seatIn(cabin: Cabin, eyeY: number, top: (z: number) => number): Seat {
  const { low, high } = cabin,
    belt = top(low.front),
    // Under a very low roof the driver leans forward, or they would see more roof than road.
    back = Math.min(0.4, (high.y - eyeY) * LEAN);
  return {
    eye: [low.w * 0.4, eyeY, high.front - back],
    cowl: low.front,
    cowlY: Math.min(belt + 0.02, eyeY - 0.27),
    half: low.w - 0.03,
    roof: high.y,
    header: high.front,
    belt,
  };
}

/** The dark tunnel around a wheel from `inner` to `outer`, closed towards the middle of the car. It ends at the sill. */
export function housing({ arch, sill, wheelY }: BodyShape, inner: number, outer: number, side: 1 | -1) {
  const n = 14,
    r = arch + 0.012,
    low = Math.asin(Math.max(0, Math.min(1, (sill - wheelY) / r))),
    pos: number[] = [];
  const at = (i: number, x: number, radius = r) => {
    const a = low + ((Math.PI - 2 * low) * i) / n;
    return [side * x, Math.max(sill - wheelY, Math.sin(a) * radius), Math.cos(a) * radius];
  };
  const face = (...corners: number[][]) => {
    for (const c of side > 0 ? corners.reverse() : corners) pos.push(...c);
  };
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [at(i, inner), at(i + 1, inner), at(i, outer), at(i + 1, outer)];
    face(a, c, b);
    face(b, c, d);
    face(at(i, inner, 0), a, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Where a mirror sits on the body, on the left side. */
export function mirrorAt(spec: CarSpec) {
  const { body, cabin, mirrors } = CAR_CATALOG[spec.id];
  if (!cabin) {
    const [y, z] = mirrors.at ?? [1.5, 1.22];
    return { x: curve(body.width)(z), y, z };
  }
  const z = cabin.low.front - 0.42;
  return { x: cabin.low.w, y: curve(body.top)(z) + 0.12, z };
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

  // Housings, so that nobody looks through a wheel arch into the car
  const { inset, width: tyre } = design.wheels;
  bothSides((s) => {
    for (const z of body.wheels) {
      const inner = Math.min(w, spec.width / 2 - inset - tyre / 2 - 0.03);
      plain.add(housing(body, inner, width(z) - 0.09, s), 0x101013, 0, body.wheelY, z);
    }
  });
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
  const mirror = mirrorAt(spec),
    { y: my, z: mz } = mirror,
    mx = mirror.x + 0.05;
  bothSides((s) => {
    plain.add(new THREE.BoxGeometry(0.16, 0.035, 0.05), PLASTIC, s * mx, my - 0.05, mz);
    (mirrors.painted ? painted : plain).add(pebble(0.13, mirrors.height, 0.17), PLASTIC, s * (mx + 0.13), my, mz);
    metal.add(pebble(0.1, 0.11, 0.02), CHROME, s * (mx + 0.13), my, mz - 0.085);
    for (const g of body.gaps.slice(0, doorHandles.count))
      metal.add(
        pebble(0.035, 0.035, 0.17),
        doorHandles.color,
        s * (width(g) + 0.02),
        doorHandles.y ?? top(g) - 0.24,
        g + 0.14,
      );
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
    // They begin at the round shoulder: a strip high on the side lies on it, and not inside of the car.
    onSide: (y, z) => follow(section(z).slice(7, -1), 1, y),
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

/** One spoke, pointing up from the middle of the wheel: narrower at the front, and running inwards to the hub. */
function spoke(r: number, width: number) {
  const from = r * 0.14,
    to = r * 0.95,
    g = new THREE.BoxGeometry(width, 1, r * 0.09, 1, 5, 1).toNonIndexed(),
    at = g.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const t = at.getY(i) + 0.5,
      wide = 1.35 - 0.45 * Math.sin((t * Math.PI) / 2),
      face = at.getZ(i) > 0 ? 0.68 : 1;
    at.setXYZ(i, at.getX(i) * wide * face, from + (to - from) * t, at.getZ(i) - r * 0.13 * (1 - t * t));
  }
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
  // The inner side of the rim. Mirrored, so that its faces look inwards.
  tyre.add(new THREE.CylinderGeometry(rim, rim, tw * 0.94, 32, 1, true).scale(-1, 1, 1), 0x2a2c30, 0, 0, 0, 0, 0, flat);
  // Behind the spokes: a dark well with the brake disc
  tyre.add(new THREE.CylinderGeometry(rim * 0.98, rim * 0.98, tw * 0.4, 24), 0x0e0e10, 0, 0, 0, 0, 0, flat);
  for (const s of [-1, 1]) {
    hub
      .add(new THREE.CylinderGeometry(rim * 0.66, rim * 0.66, 0.012, 28), 0x8d9298, s * tw * 0.21, 0, 0, 0, 0, flat)
      .add(new THREE.TorusGeometry(rim * 0.99, 0.012 + R * 0.018, 8, 36), CHROME, s * tw * 0.43, 0, 0, 0, flat)
      .add(new THREE.CylinderGeometry(rim * 0.1, rim * 0.13, 0.03, 16), CHROME, s * tw * 0.36, 0, 0, 0, 0, -s * flat);
    for (let i = 0; i < wheels.spokes; i++)
      hub.add(
        spoke(rim, wheels.spokeWidth * rim * 0.75)
          .rotateZ((i / wheels.spokes) * Math.PI * 2)
          .rotateY(s * flat),
        wheels.spokeColor,
        s * tw * 0.39,
      );
    // The middle, with a cap and five nuts
    hub.add(
      new THREE.CylinderGeometry(rim * 0.24, rim * 0.29, 0.03, 24),
      wheels.spokeColor,
      s * tw * 0.33,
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

/** The same car as a limousine. Its wheels stay round, and nobody in it gets long. */
function longParts(spec: CarSpec, { wheel, rim, seat, interior, ...shapes }: CarParts, more: number): CarParts {
  const [x, y, z] = seat.eye,
    dough = doughOf(z, axlesOf(spec)[1], spec.wheelRadius + CAR_CATALOG[spec.id].archGap);
  delete shapes.dough;
  const long = Object.fromEntries(
    Object.entries(shapes).map(([name, g]) => [
      name,
      g && (name === 'shell' || name === 'cabin' ? longer : longerThings)(g as THREE.BufferGeometry, more, dough),
    ]),
  ) as unknown as typeof shapes;
  return {
    ...long,
    wheel,
    rim,
    dough,
    interior: apart(interior, more, -Infinity),
    seat: { ...seat, eye: [x, y, z + more / 2], cowl: seat.cowl + more / 2, header: seat.header + more / 2 },
  };
}
/** All cars of a kind share their shapes, only the paint differs. */
export function carParts(spec: CarSpec): CarParts {
  const name = shapeName(spec),
    known = cache.get(name);
  if (known) return known;
  if (spec.stretch) {
    const all = longParts(plainOf(spec), carParts(plainOf(spec)), spec.stretch);
    cache.set(name, all);
    return all;
  }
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
  cache.set(name, all);
  return all;
}
