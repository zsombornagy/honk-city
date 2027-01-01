import * as THREE from 'three';
import { Batch } from '../batch';
import { JOINTS, type Joint, PARENTS, type Pose } from './pose';

const NAMES = Object.keys(JOINTS) as Joint[];
/** Nobody reaches further than this, whatever they do. So nobody has to measure it. */
const REACH = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.5);

/** What sticks out, seen from the joint above it, and how thick it is there. */
const TIPS: [Joint, x: number, y: number, z: number, thick: number][] = [
  ['hips', 0.08, -0.05, 0, 0.14],
  ['hips', -0.08, -0.05, 0, 0.14],
  ['chest', 0.1, 0.2, 0, 0.13],
  ['chest', -0.1, 0.2, 0, 0.13],
  ['head', 0, 0.16, 0.01, 0.16],
  ...(['L', 'R'] as const).flatMap((s): [Joint, number, number, number, number][] => [
    [`elbow${s}`, 0, 0, 0, 0.06],
    [`elbow${s}`, 0, -0.29, 0.01, 0.07],
    [`knee${s}`, 0, 0, 0, 0.08],
    [`foot${s}`, 0, -0.04, -0.06, 0.05],
    [`foot${s}`, 0, -0.04, 0.14, 0.05],
  ]),
];
const AT = new THREE.Vector3();
/** Black, with a screen that looks at whoever holds it. */
const PHONE = new Batch()
  .box(0x1c1d22, 0.075, 0.15, 0.012, 0, -0.075, 0)
  .box(0xa8d8ff, 0.065, 0.132, 0.003, 0, -0.066, 0.007)
  .geometry()!;

/** A body with joints. Its shape and its clothes can change, its bones are the same for everybody. */
export class Body {
  readonly mesh: THREE.SkinnedMesh;
  private readonly bones: Record<Joint, THREE.Bone>;
  /** In the right hand, for those who need one. */
  readonly phone: THREE.Mesh;

  constructor(shape: THREE.BufferGeometry, material: THREE.Material) {
    this.mesh = new THREE.SkinnedMesh(shape, material);
    this.mesh.boundingSphere = REACH;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    const bones = Object.fromEntries(NAMES.map((name) => [name, new THREE.Bone()])) as typeof this.bones;
    for (const name of NAMES) {
      const [x, y, z] = JOINTS[name],
        parent = PARENTS[name],
        [px, py, pz] = parent ? JOINTS[parent] : [0, 0, 0];
      bones[name].position.set(x - px, y - py, z - pz);
      (parent ? bones[parent] : this.mesh).add(bones[name]);
    }
    this.bones = bones;
    this.phone = new THREE.Mesh(PHONE, material);
    this.phone.position.set(0, -0.33, 0.035);
    this.phone.rotation.x = 0.5;
    this.phone.visible = false;
    bones.elbowR.add(this.phone);
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(NAMES.map((name) => bones[name])), new THREE.Matrix4());
  }
  hold({ sink, hips, chest, head, arms, legs }: Pose) {
    const { bones } = this;
    bones.hips.position.y = JOINTS.hips[1] - sink;
    // A lean to the front is a turn around x, and what hangs down goes to the front with the turn the other way.
    for (const [bone, [lean, tilt, turn]] of [
      [bones.hips, hips],
      [bones.chest, chest],
      [bones.head, head],
    ] as const)
      bone.rotation.set(lean, turn, -tilt, 'YXZ');
    arms.forEach(({ up, out, bend }, i) => {
      const s = i ? -1 : 1;
      bones[i ? 'armR' : 'armL'].rotation.set(-up, 0, s * out, 'ZXY');
      bones[i ? 'elbowR' : 'elbowL'].rotation.set(-bend, 0, 0);
    });
    legs.forEach(({ up, out, bend, toes }, i) => {
      const s = i ? -1 : 1;
      bones[i ? 'legR' : 'legL'].rotation.set(-up, 0, s * out, 'ZXY');
      bones[i ? 'kneeR' : 'kneeL'].rotation.set(bend, 0, 0);
      bones[i ? 'footR' : 'footL'].rotation.set(-toes, 0, 0);
    });
  }
  /** Where the left hand is, in the world. */
  hand(into: THREE.Vector3) {
    this.mesh.updateMatrixWorld(true);
    return this.bones.elbowL.localToWorld(into.set(0, -0.3, 0.02));
  }
  /** Height of the lowest point, wherever that is: a hand, a toe or the head. */
  get lowest(): number {
    this.mesh.updateMatrixWorld(true);
    let low = Infinity;
    for (const [joint, x, y, z, thick] of TIPS)
      low = Math.min(low, AT.set(x, y, z).applyMatrix4(this.bones[joint].matrixWorld).y - thick * this.mesh.scale.y);
    return low;
  }
  /** The shape as it is held now, for somebody who never moves again: a shape without bones, and only the parts that these hold. */
  frozen(parts: readonly Joint[]): THREE.BufferGeometry {
    const { mesh } = this,
      { geometry } = mesh,
      { skinIndex, skinWeight, color } = geometry.attributes,
      /** The bone that holds a corner the most. */
      boneOf = (i: number) => (skinWeight.getY(i) > skinWeight.getX(i) ? skinIndex.getY(i) : skinIndex.getX(i)),
      wanted = new Set(parts.map((p) => NAMES.indexOf(p))),
      at: number[] = [],
      colors: number[] = [],
      faces: number[] = [],
      // Corners get new numbers: those that nobody needs are not taken along.
      kept = new Map<number, number>(),
      keep = (i: number) => {
        const known = kept.get(i);
        if (known !== undefined) return known;
        mesh.getVertexPosition(i, AT);
        at.push(AT.x, AT.y, AT.z);
        colors.push(color.getX(i), color.getY(i), color.getZ(i));
        kept.set(i, kept.size);
        return kept.size - 1;
      };
    mesh.updateMatrixWorld(true);
    const from = geometry.index!;
    for (let i = 0; i < from.count; i += 3) {
      const face = [from.getX(i), from.getX(i + 1), from.getX(i + 2)];
      if (face.every((c) => wanted.has(boneOf(c)))) faces.push(...face.map(keep));
    }
    const still = new THREE.BufferGeometry();
    still.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    still.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    still.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(kept.size * 2), 2));
    still.setIndex(faces);
    still.computeVertexNormals();
    return still;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.skeleton.dispose();
  }
}
