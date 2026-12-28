import * as THREE from 'three';
import { Batch } from '../graphics/batch';
import { CAR_CATALOG, type CarDefinition, type CarId, type CarSpec, type Seat } from './catalog';
import { BLACK, CHROME, PLASTIC } from './catalog/colors';
import { type BodyShape, bodyGeometry, cabinGeometry, curve, pebble, tyreProfile } from './loft';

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

  const numberPlate = (y: number, z: number, turn: number) =>
    plates.add(new THREE.PlaneGeometry(0.5, 0.125), 0xffffff, 0, y, z, 0, turn);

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
    bothSides,
    numberPlate,
  });

  return {
    shell: bodyGeometry({
      ...body,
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

/** Tyre and rim. */
function drawWheel(spec: CarSpec) {
  const { wheels } = CAR_CATALOG[spec.id];
  const R = spec.wheelRadius,
    tw = wheels.width,
    rim = R * wheels.rim;
  const tyre = new Batch(),
    hub = new Batch();
  tyre.add(new THREE.LatheGeometry(tyreProfile(R, tw, rim), 30), 0x1b1b1e, 0, 0, 0, 0, 0, Math.PI / 2);
  if (wheels.tread)
    for (let i = 0; i < 22; i++)
      for (const s of [-1, 1]) {
        const a = ((i + (s > 0 ? 0.5 : 0)) / 22) * Math.PI * 2;
        tyre.add(
          new THREE.BoxGeometry(tw * 0.46, 0.09, 0.13),
          0x1b1b1e,
          s * tw * 0.25,
          Math.cos(a) * (R - 0.02),
          Math.sin(a) * (R - 0.02),
          a,
        );
      }
  tyre.add(new THREE.CylinderGeometry(rim * 0.98, rim * 0.98, tw * 0.5, 24), 0x0e0e10, 0, 0, 0, 0, 0, Math.PI / 2);
  hub
    .add(new THREE.TorusGeometry(rim, 0.018 + R * 0.02, 8, 28), CHROME, tw * 0.42, 0, 0, 0, Math.PI / 2)
    .add(new THREE.TorusGeometry(rim, 0.018 + R * 0.02, 8, 28), CHROME, -tw * 0.42, 0, 0, 0, Math.PI / 2);
  for (const s of [-1, 1]) {
    hub.add(
      new THREE.CylinderGeometry(rim * 0.24, rim * 0.28, 0.05, 16),
      CHROME,
      s * tw * 0.36,
      0,
      0,
      0,
      0,
      Math.PI / 2,
    );
    for (let i = 0; i < wheels.spokes; i++) {
      const a = (i / wheels.spokes) * Math.PI * 2;
      hub.add(
        new THREE.BoxGeometry(0.035, rim * 0.82, rim * wheels.spokeWidth),
        wheels.spokeColor,
        s * tw * 0.33,
        Math.cos(a) * rim * 0.56,
        Math.sin(a) * rim * 0.56,
        a,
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
    seat: seat ?? seatIn(cabin!, eyeY, top),
  };
  cache.set(spec.id, all);
  return all;
}
