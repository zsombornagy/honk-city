import * as THREE from 'three';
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

/** A body with joints. Its shape and its clothes can change, its bones are the same for everybody. */
export class Body {
  readonly mesh: THREE.SkinnedMesh;
  private readonly bones: Record<Joint, THREE.Bone>;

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
  /** Height of the lowest point, wherever that is: a hand, a toe or the head. */
  get lowest(): number {
    this.mesh.updateMatrixWorld(true);
    let low = Infinity;
    for (const [joint, x, y, z, thick] of TIPS)
      low = Math.min(low, AT.set(x, y, z).applyMatrix4(this.bones[joint].matrixWorld).y - thick * this.mesh.scale.y);
    return low;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.skeleton.dispose();
  }
}
