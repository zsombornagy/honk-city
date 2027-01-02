import * as THREE from 'three';
import { makeRng } from '../core/math';
import { Batch } from '../graphics/batch';
import { Body } from '../graphics/people/body';
import { personShape } from '../graphics/people/personShape';
import { JOINTS, steering } from '../graphics/people/pose';
import { CAR_CATALOG, type CarSpec, type Seat } from './catalog';
import { pebble } from './loft';

const LEATHER = 0x7a3b2e,
  NOTHING = new THREE.MeshBasicMaterial();

/** Two seats, behind the eyes of the driver so that they are never in the picture from inside. */
export function drawSeats(b: Batch, { eye: [x, y, z] }: Seat) {
  for (const s of [-1, 1])
    b.add(pebble(0.44, 0.62, 0.14, 4), LEATHER, s * x, y - 0.33, z - 0.3, -0.2)
      .add(pebble(0.26, 0.16, 0.1, 4), LEATHER, s * x, y + 0.02, z - 0.37, -0.1)
      .add(pebble(0.44, 0.14, 0.46, 4), 0x8d4636, s * x, y - 0.62, z - 0.08);
}

/** How much smaller somebody is who sits in a car. The cars are small, too. */
const SMALL = 0.9;
/** Where the eyes are when somebody stands. */
const EYES = [1.647, 0.1];
/** Somebody like those on the pavement, with both hands on the wheel. Only what one sees: the legs are under the dashboard. */
function driver({ id }: CarSpec, { eye: [x, y, z], roof }: Seat, down: number, front: number): THREE.BufferGeometry {
  const rng = makeRng([...id].reduce((n, c) => n * 31 + c.charCodeAt(0), 7) % 1e6),
    { geometry } = personShape(rng, true, { drives: CAR_CATALOG[id].shirt }),
    body = new Body(geometry, NOTHING),
    // Nobody goes through the roof with their hair, nor through the floor of a low car.
    size = Math.min(SMALL, Math.max(0.7, (roof - y - 0.02) / 0.14), (y - 0.14) / 0.82),
    shoulder = EYES[0] - JOINTS.armL[1];
  body.hold(steering((front + EYES[1] * size) / size - 0.03, (-down - shoulder * size) / size));
  const shape = body.frozen(['hips', 'chest', 'head', 'armL', 'elbowL', 'armR', 'elbowR']);
  geometry.dispose();
  body.dispose();
  return shape.scale(size, size, size).translate(x, y - EYES[0] * size, z - EYES[1] * size);
}
/** What can be seen through the windows from outside: seats, dashboard, steering wheel, and somebody who drives. */
export function interiorGeometry(spec: CarSpec, seat: Seat): THREE.BufferGeometry {
  const b = new Batch(),
    {
      eye: [x, y, z],
      cowl,
      cowlY,
      half,
      roof,
    } = seat,
    reach = cowl - z;
  drawSeats(b, seat);
  // Dashboard with a hood over the gauges, steering wheel and mirror
  b.soft(0x24262b, half * 1.86, 0.16, 0.34, 0, cowlY - 0.17, cowl - 0.2, 0.05).soft(
    0x1a1b1f,
    0.4,
    0.07,
    0.2,
    x,
    cowlY - 0.03,
    cowl - 0.3,
    0.03,
  );
  const wheelZ = z + Math.min(0.42, reach * 0.5),
    wheelY = y - 0.3;
  b.add(new THREE.TorusGeometry(0.17, 0.018, 8, 22), 0x15161a, x, wheelY, wheelZ, 0.45).add(
    pebble(0.12, 0.09, 0.04),
    0x15161a,
    x,
    wheelY,
    wheelZ,
    0.45,
  );
  b.add(pebble(0.24, 0.065, 0.03, 5), 0x15161a, 0, roof - 0.13, seat.header - 0.06);

  const person = driver(spec, seat, wheelY - y, wheelZ - z),
    corners = (g: THREE.BufferGeometry) => g.index?.count ?? g.attributes.position.count,
    part = corners(person);
  b.ready(person);
  const all = b.geometry()!;
  // The driver is the last part, and without it the car is empty.
  all.userData.empty = corners(all) - part;
  return all;
}
