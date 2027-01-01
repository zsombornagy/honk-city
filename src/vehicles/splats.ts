import * as THREE from 'three';

/** More than that nobody can count, and the oldest ones go. */
const MOST = 40,
  BLOT = 'blot';
const AT = new THREE.Vector3(),
  OUT = new THREE.Vector3(),
  FROM = new THREE.Vector3(),
  TO = new THREE.Vector3(),
  AHEAD = new THREE.Vector3(0, 0, 1),
  RAY = new THREE.Raycaster();

/** A blot with arms, flat like a pancake: it looks along +z. */
function blotShape() {
  const points = 40,
    shape = new THREE.Shape(
      Array.from({ length: points }, (_, i) => {
        const a = (i / points) * Math.PI * 2,
          r = 0.62 + 0.2 * Math.sin(a * 5 + 1) + 0.13 * Math.sin(a * 8 + 2.2) + 0.05 * Math.sin(a * 13);
        return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
      }),
    );
  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.03,
    bevelEnabled: true,
    bevelSize: 0.07,
    bevelThickness: 0.06,
    bevelSegments: 3,
    curveSegments: 4,
  });
}
let shape: THREE.BufferGeometry | undefined;
const wet = new Map<number, THREE.Material>();
const paintOf = (color: number) => {
  const known = wet.get(color) ?? new THREE.MeshStandardMaterial({ color, roughness: 0.18, metalness: 0 });
  wet.set(color, known);
  return known;
};
const blots = new WeakMap<THREE.Object3D, THREE.Mesh[]>();

/** Where a blob that comes from `from` touches what one sees of a thing, as seen from that thing: place and direction. */
export function touchOf(
  thing: THREE.Object3D,
  from: { x: number; y: number; z: number },
  middle: { x: number; y: number; z: number },
): number[] {
  thing.updateWorldMatrix(true, true);
  FROM.copy(from as THREE.Vector3);
  TO.copy(middle as THREE.Vector3).sub(FROM);
  RAY.set(FROM.addScaledVector(TO.normalize(), -6), TO);
  RAY.far = 30;
  // Not on other blots, or they would grow into a tower.
  const [hit] = RAY.intersectObject(thing, true).filter(
    ({ object, face }) => face && object.visible && object.name !== BLOT,
  );
  if (hit) {
    AT.copy(hit.point);
    OUT.copy(hit.face!.normal).transformDirection(hit.object.matrixWorld);
  } else {
    // Between the wings: then on the side that it came from.
    AT.copy(middle as THREE.Vector3).addScaledVector(TO, -0.9);
    OUT.copy(TO).negate();
  }
  thing.worldToLocal(AT);
  OUT.transformDirection(new THREE.Matrix4().copy(thing.matrixWorld).invert());
  return [AT.x, AT.y, AT.z, OUT.x, OUT.y, OUT.z];
}
/** Paint sticks to it, and goes wherever it goes. */
export function splat(thing: THREE.Object3D, [x, y, z, nx, ny, nz]: readonly number[], color: number, size = 1) {
  shape ??= blotShape();
  const blot = new THREE.Mesh(shape, paintOf(color)),
    all = blots.get(thing) ?? [];
  blot.name = BLOT;
  blot.position.set(x, y, z);
  blot.quaternion.setFromUnitVectors(AHEAD, OUT.set(nx, ny, nz).normalize());
  // No two look the same.
  blot.rotateZ((x + y * 3 + z * 7) * 5);
  blot.scale.setScalar(size * (0.62 + ((Math.abs(x * 13 + z * 29) * 10) % 1) * 0.5));
  blot.receiveShadow = true;
  thing.add(blot);
  all.push(blot);
  if (all.length > MOST) all.shift()!.removeFromParent();
  blots.set(thing, all);
}
export const blotsOn = (thing: THREE.Object3D): number => blots.get(thing)?.length ?? 0;
/** As good as washed. */
export function wash(thing: THREE.Object3D) {
  for (const b of blots.get(thing) ?? []) b.removeFromParent();
  blots.delete(thing);
}
