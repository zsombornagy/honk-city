import * as THREE from 'three';
import type { MovingBody } from '../motion';
import type { Feet } from './feet';
import type { Walker } from './walker';

/** Out of the way of a car, through the air, and over the ground. Nobody gets hurt in Honk City. */

/** Height of the middle of a body, around which it turns in the air. */
const MIDDLE = 0.9;
/** What can touch the ground when somebody rolls over it: x to the side, y up, z to the front, and how thick it is there. */
const CORNERS: [x: number, y: number, z: number, thick: number][] = [
  [-0.14, 0.06, 0.05, 0.08],
  [0.14, 0.06, 0.05, 0.08],
  [-0.14, 0.45, 0.3, 0.08],
  [0.14, 0.45, 0.3, 0.08],
  [-0.14, 0.3, -0.25, 0.08],
  [0.14, 0.3, -0.25, 0.08],
  [-0.6, 1.1, 0.2, 0.08],
  [0.6, 1.1, 0.2, 0.08],
  [0, 0.95, 0, 0.17],
  [0, 1.3, 0, 0.15],
  [0, 1.63, 0.02, 0.16],
];

/** Through the air, but not through a house, and always above the ground that is really there. */
export function fly(feet: Feet, p: Walker, dt: number) {
  p.vy -= 15 * dt;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.z += p.vz * dt;
  const wall = feet.wall(p.x, p.z, 0.4, p.floor + 0.6);
  if (wall) {
    p.x += wall.nx * wall.depth;
    p.z += wall.nz * wall.depth;
    const into = Math.min(0, p.vx * wall.nx + p.vz * wall.nz);
    p.vx -= wall.nx * into;
    p.vz -= wall.nz * into;
  }
  p.floor = feet.floorAt(p);
}
/** Where `y` has to be so that nothing of a turned body is under the ground. */
export function lowest(p: Walker) {
  let need = 0;
  for (const [x, y, z, thick] of CORNERS)
    need = Math.max(need, thick - UP.set(x, y - MIDDLE, z).applyEuler(p.mesh.rotation).y);
  return p.floor + (need - MIDDLE) * p.size;
}
/** Around the middle and not around the feet: head down they would be in the ground otherwise. */
export function turnInTheAir(p: Walker) {
  UP.set(0, MIDDLE * p.size, 0).applyEuler(p.mesh.rotation);
  p.mesh.position.set(p.x - UP.x, p.y + MIDDLE * p.size - UP.y, p.z - UP.z);
}
/** A car comes. Returns whether it has hit somebody, or nothing when there is no reason to leap. */
export function dodge(
  p: Walker,
  dx: number,
  dz: number,
  d: number,
  car: MovingBody,
  speed: number,
): boolean | undefined {
  const along = (dx * car.vx + dz * car.vz) / speed,
    across = (dx * -car.vz + dz * car.vx) / speed;
  const hit = d < car.r + 0.5;
  if (!hit && !(along > 0 && along < speed * 0.55 + 2 && Math.abs(across) < car.r + 0.5)) return undefined;
  const away = Math.sign(across) || 1,
    push = hit ? 4 + Math.min(speed, 25) * 0.16 : 5.5;
  p.vx = (-car.vz / speed) * away * push + (hit ? car.vx * 0.3 : 0);
  p.vz = (car.vx / speed) * away * push + (hit ? car.vz * 0.3 : 0);
  p.vy = hit ? 6 + Math.min(speed, 25) * 0.08 : 4.2;
  p.spin = (Math.random() < 0.5 ? -1 : 1) * 9;
  p.state = hit ? 'tumble' : 'jump';
  p.time = 0;
  return hit;
}
const UP = new THREE.Vector3();
