import * as THREE from 'three';

/** More than that nobody can count, and the oldest ones go. */
const MOST = 40,
  BLOT = 'blot';
/** Metres over the wheels where there is something solid in every plane, and in every car. */
const BODY = [1.4, 0.75];
/** The name of whatever one sees but cannot touch: the shadow below a car, the blur of a propeller, a flame. */
export const NO_PAINT = 'no-paint';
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

type Spot = { x: number; y: number; z: number };
const seen = (o: THREE.Object3D | null): boolean => !o || (o.visible && seen(o.parent));
/** The first solid thing on the way from here to there. Not another blot, or they would grow into a tower. */
function firstOn(thing: THREE.Object3D, from: Spot, to: Spot) {
  FROM.copy(from as THREE.Vector3);
  TO.copy(to as THREE.Vector3)
    .sub(FROM)
    .normalize();
  RAY.set(FROM.addScaledVector(TO, -6), TO);
  RAY.far = 200;
  return RAY.intersectObject(thing, true).find(
    ({ object, face }) => face && object.name !== BLOT && object.name !== NO_PAINT && seen(object),
  );
}
/** Where a blob that comes from `from` and flies to `aim` touches what one sees of a thing, as seen from that thing: place and direction. */
export function touchOf(thing: THREE.Object3D, from: Spot, aim: Spot): number[] {
  thing.updateWorldMatrix(true, true);
  // Beside the body there is nothing that paint could stick to: then on the body itself.
  // Its middle turns with it: on its back a plane is below its wheels.
  const inside = BODY.map((up) => thing.localToWorld(new THREE.Vector3(0, up, 0))),
    hit = [aim, ...inside].reduce<THREE.Intersection | undefined>((h, to) => h ?? firstOn(thing, from, to), undefined);
  if (hit) {
    AT.copy(hit.point);
    OUT.copy(hit.face!.normal).transformDirection(hit.object.matrixWorld);
  } else {
    // That should not happen: then on the side that it came from.
    AT.copy(inside[0]);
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
