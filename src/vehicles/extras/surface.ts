import * as THREE from 'three';
import type { CarParts } from '../carParts';
import { GLASS } from '../loft';

/** Feels where the body of a car is, from above, from the side and from the front. So each part fits onto every car. */

const DOWN = new THREE.Vector3(0, -1, 0),
  INWARDS = new THREE.Vector3(-1, 0, 0),
  BACKWARDS = new THREE.Vector3(0, 0, -1),
  FROM = new THREE.Vector3(),
  RAY = new THREE.Raycaster();

/** The height of the body and the cabin at a place, or undefined beside the car. With `painted` also where a window is: nothing is stuck on glass. */
export function surfaceOf(parts: Partial<CarParts>) {
  const solid = solidOf(parts);
  return (x: number, z: number, painted = false): number | undefined => {
    RAY.set(FROM.set(x, 9, z), DOWN);
    const hit = RAY.intersectObjects(solid, false)[0];
    return painted && hit?.face?.materialIndex === GLASS ? undefined : hit?.point.y;
  };
}
/** How far the side of the car is from its middle, at this height. */
export function flankOf(parts: Partial<CarParts>) {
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
/** Where the nose of the car is, at this height. */
export function noseOf(parts: Partial<CarParts>) {
  const solid = solidOf(parts);
  return (x: number, y: number): number | undefined => {
    RAY.set(FROM.set(x, y, 20), BACKWARDS);
    return RAY.intersectObjects(solid, false)[0]?.point.z;
  };
}
export type Surface = ReturnType<typeof surfaceOf>;
export type Flank = ReturnType<typeof flankOf>;
export type Nose = ReturnType<typeof noseOf>;
