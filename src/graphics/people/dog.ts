import * as THREE from 'three';
import { damp, pick, type Rng } from '../../core/math';
import { Batch } from '../batch';

/** Brown, black, golden, white and grey: the back, and the chest with the paws. */
const COATS: [number, number][] = [
  [0x8a5a34, 0xe9dcc4],
  [0x26242a, 0xa8683a],
  [0xd6a35c, 0xf0dcb4],
  [0xf1ece2, 0xf1ece2],
  [0x7d7f86, 0xdadbe0],
];
const COLLARS = [0xd23a2c, 0x2f8fd0, 0x5fcf80, 0xffc93c];
/** Where the legs begin, in metres, for a dog of size 1: knee-high. */
const HIP = 0.3,
  SHOULDER = 0.2;
/** Metres for two steps. A dog puts two legs forward that are across from each other. */
const STRIDE = 0.55;

/** One leg, hanging down from where it begins. */
function leg(coat: number, paw: number): THREE.BufferGeometry {
  return new Batch()
    .add(new THREE.CapsuleGeometry(0.035, 0.16, 2, 7), coat, 0, -0.1, 0)
    .add(new THREE.SphereGeometry(0.042, 8, 5).scale(0.9, 0.7, 1.3), paw, 0, -HIP + 0.03, 0.015)
    .add(new THREE.CapsuleGeometry(0.026, 0.1, 2, 6), paw, 0, -0.21, 0)
    .geometry()!;
}

/** Somebody's dog: it trots beside them, sits down when they stop, and its tail says how it feels. */
export class Dog {
  readonly group = new THREE.Group();
  readonly size: number;
  private readonly body = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly tail: THREE.Mesh;
  private readonly legs: THREE.Mesh[];
  private stride = 0;
  /** 0 on its legs, 1 sitting. */
  private sits = 0;

  constructor(rng: Rng, material: THREE.Material) {
    const [coat, light] = pick(COATS, rng),
      floppy = rng() < 0.5;
    this.size = 0.75 + rng() * 0.6;
    const put = (b: Batch, into: THREE.Group) => {
      const mesh = new THREE.Mesh(b.geometry()!, material);
      mesh.castShadow = mesh.receiveShadow = true;
      into.add(mesh);
      return mesh;
    };
    put(
      new Batch()
        .add(new THREE.CapsuleGeometry(0.095, 0.3, 3, 10).rotateX(Math.PI / 2), coat, 0, 0.02, 0)
        .add(new THREE.SphereGeometry(0.09, 9, 7).scale(0.95, 1.05, 0.9), light, 0, -0.01, 0.17)
        // The neck, and around it the collar
        .add(new THREE.CapsuleGeometry(0.06, 0.1, 2, 8), coat, 0, 0.11, 0.22, 0.6)
        .add(new THREE.TorusGeometry(0.064, 0.013, 5, 12), pick(COLLARS, rng), 0, 0.12, 0.225, 0.6 - Math.PI / 2),
      this.body,
    );
    const head = new Batch()
      .add(new THREE.SphereGeometry(0.085, 11, 8).scale(0.95, 0.9, 1), coat, 0, 0, 0)
      .add(new THREE.CapsuleGeometry(0.038, 0.07, 2, 8).rotateX(Math.PI / 2), light, 0, -0.022, 0.095)
      .add(new THREE.SphereGeometry(0.018, 7, 5), 0x17161a, 0, -0.005, 0.165);
    for (const s of [-1, 1]) {
      head.add(new THREE.SphereGeometry(0.012, 7, 5), 0x17161a, s * 0.036, 0.022, 0.072);
      if (floppy)
        head.add(
          new THREE.SphereGeometry(0.04, 7, 5).scale(0.45, 1.3, 0.8),
          coat,
          s * 0.085,
          -0.005,
          -0.01,
          0,
          0,
          s * 0.25,
        );
      else head.add(new THREE.ConeGeometry(0.03, 0.08, 6), coat, s * 0.045, 0.095, -0.015, 0, 0, -s * 0.15);
    }
    put(head, this.head);
    this.head.position.set(0, 0.2, 0.28);
    this.tail = put(new Batch().add(new THREE.CapsuleGeometry(0.02, 0.16, 2, 6), coat, 0, 0.09, 0), this.body);
    this.tail.position.set(0, 0.07, -0.23);
    const shape = leg(coat, light);
    this.legs = [1, -1].flatMap((end) =>
      [1, -1].map((side) => {
        const mesh = new THREE.Mesh(shape, material);
        mesh.castShadow = true;
        mesh.position.set(side * 0.058, 0, end * SHOULDER * 0.8);
        this.body.add(mesh);
        return mesh;
      }),
    );
    this.body.add(this.head);
    this.group.add(this.body);
    this.group.scale.setScalar(this.size);
    this.move(0, 0, 0);
  }

  /** `gone` is how many metres it has come since the last time. `glad` makes the tail faster. */
  move(gone: number, dt: number, time: number, glad = false) {
    const walks = dt > 0 && gone / dt > 0.1;
    this.stride += gone / this.size / STRIDE;
    this.sits = damp(this.sits, walks ? 0 : 1, 5, dt);
    const { sits, body, head, tail, legs } = this,
      turn = this.stride * Math.PI * 2;
    // Sitting, the back end is on the ground and the front legs still stand.
    body.position.set(0, HIP - sits * 0.093, 0);
    body.rotation.x = -sits * 0.62;
    legs.forEach((leg, i) => {
      const front = i < 2,
        across = (i === 0 || i === 3 ? 0 : Math.PI) + turn,
        swing = Math.sin(across) * 0.48 * (1 - sits);
      leg.rotation.x = swing + sits * (front ? 0.62 : -0.38);
      // A leg that comes forward is a little shorter, as if it had a knee.
      leg.scale.y = 1 - Math.max(0, -Math.cos(across)) * 0.16 * (1 - sits) - (front ? 0 : sits * 0.3);
    });
    head.rotation.x = sits * 0.55 + Math.sin(turn * 2) * 0.05 * (1 - sits);
    head.rotation.y = Math.sin(time * 0.9) * 0.35 * sits;
    tail.rotation.set(-0.7 + sits * 0.2, 0, Math.sin(time * (glad ? 19 : 8)) * (glad ? 0.75 : 0.35));
  }
  /** Where the leash is fixed, in the world. */
  collar(into: THREE.Vector3) {
    this.group.updateMatrixWorld(true);
    return this.body.localToWorld(into.set(0, 0.17, 0.2));
  }
}
