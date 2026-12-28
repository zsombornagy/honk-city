import * as THREE from 'three';
import { Batch } from '../graphics/batch';
import type { CarSpec, Seat } from './catalog';
import { pebble } from './loft';

const LEATHER = 0x7a3b2e,
  SHIRTS = { bean: 0x4aa8ff, pickup: 0xe0a030, icecream: 0xff8fc4, rocket: 0xf5f5f0, monster: 0x5fcf80 },
  SKIN = 0xf0c39c;

/** Two seats, behind the eyes of the driver so that they are never in the picture from inside. */
export function drawSeats(b: Batch, { eye: [x, y, z] }: Seat) {
  for (const s of [-1, 1])
    b.add(pebble(0.44, 0.62, 0.14, 4), LEATHER, s * x, y - 0.33, z - 0.3, -0.2)
      .add(pebble(0.26, 0.16, 0.1, 4), LEATHER, s * x, y + 0.02, z - 0.37, -0.1)
      .add(pebble(0.44, 0.14, 0.46, 4), 0x8d4636, s * x, y - 0.62, z - 0.08);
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

  // The driver, round like everybody in this city
  const r = Math.min(0.165, Math.max(0.12, roof - y + 0.03)),
    shirt = SHIRTS[spec.id],
    headY = y - 0.01;
  b.add(new THREE.CapsuleGeometry(0.17, 0.26, 4, 12), shirt, x, y - 0.44, z - 0.13, -0.12)
    .ball(SKIN, r, x, headY, z - 0.08, 14)
    .add(new THREE.SphereGeometry(r * 1.07, 14, 8, 0, 6.3, 0, 1.25), 0x4a3322, x, headY + r * 0.06, z - 0.09);
  for (const s of [-1, 1]) {
    b.ball(0xffffff, r * 0.3, x + s * r * 0.36, headY + r * 0.12, z - 0.08 + r * 0.78, 8).ball(
      0x1c1c22,
      r * 0.15,
      x + s * r * 0.36,
      headY + r * 0.12,
      z - 0.08 + r * 1.05,
      6,
    );
    // Both hands on the wheel
    const from = new THREE.Vector3(x + s * 0.19, y - 0.3, z - 0.1),
      to = new THREE.Vector3(x + s * 0.15, wheelY + 0.05, wheelZ - 0.02),
      arm = to.clone().sub(from),
      g = new THREE.CapsuleGeometry(0.045, arm.length(), 4, 8).applyQuaternion(
        new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), arm.clone().normalize()),
      ),
      middle = from.add(to).multiplyScalar(0.5);
    b.add(g, shirt, middle.x, middle.y, middle.z).ball(SKIN, 0.05, to.x, to.y, to.z, 8);
  }
  return b.geometry()!;
}
