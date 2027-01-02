import * as THREE from 'three';

const MOST = 520,
  GRAVITY = 11;

/** Drops of water that a car throws up on its way through a river. */
export class Spray {
  readonly mesh: THREE.InstancedMesh;
  private readonly drops = Array.from({ length: MOST }, () => ({
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    size: 0,
    /** Where the water is: there a drop is gone. */
    floor: 0,
  }));
  private next = 0;
  private flying = false;

  constructor() {
    this.mesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 1),
      new THREE.MeshStandardMaterial({ color: 0xe6f4fb, roughness: 0.2, transparent: true, opacity: 0.6 }),
      MOST,
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  /** `out` is the direction to the side, one metre long; `speed` that of the car. `big`: the size of the biggest drops, a river has bigger ones than a wet road. */
  add(
    x: number,
    y: number,
    z: number,
    out: { x: number; z: number },
    car: { vx: number; vz: number },
    speed: number,
    big = 0.07,
  ) {
    const side = 1.2 + speed * (0.12 + Math.random() * 0.2),
      keeps = 0.25 + Math.random() * 0.35;
    Object.assign(this.drops[this.next], {
      x: x + (Math.random() - 0.5) * 0.5,
      y,
      z: z + (Math.random() - 0.5) * 0.5,
      vx: car.vx * keeps + out.x * side,
      vy: 1.4 + speed * (0.1 + Math.random() * 0.24),
      vz: car.vz * keeps + out.z * side,
      // Many small ones, and now and then a big one
      size: big / 4 + Math.random() ** 3 * big,
      floor: y - 0.15,
    });
    this.next = (this.next + 1) % MOST;
    this.flying = true;
  }
  update(dt: number) {
    if (!this.flying) return;
    this.flying = false;
    this.drops.forEach((d, i) => {
      if (d.size) {
        d.vy -= GRAVITY * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        if (d.y < d.floor) d.size = 0;
        else this.flying = true;
      }
      // Longer the faster it falls, like a drop
      const long = d.size * (1 + Math.min(1.4, Math.abs(d.vy) * 0.25));
      this.mesh.setMatrixAt(i, M.makeScale(d.size, long, d.size).setPosition(d.x, d.y, d.z));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = this.flying;
  }
}
const M = new THREE.Matrix4();
