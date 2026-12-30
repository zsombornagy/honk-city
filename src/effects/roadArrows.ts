import * as THREE from 'three';
import { type Arrow, MOST_ARROWS, type WorldGround } from '../world/plan';

/** Metres above the road: enough for the bends of a mountain road, too little to be seen. */
const ABOVE = 0.1;
/** Half the length and width of an arrow. */
const HALF = 1.15;

/** An arrow head that lies flat and points along +z: red, with a white edge below. */
function chevron(): THREE.BufferGeometry {
  const part = (grow: number, color: number) => {
    const w = HALF + grow,
      thick = 1.05 + grow * 2,
      front = HALF + grow * 1.3;
    const { r, g, b } = new THREE.Color(color),
      corners = [
        [0, front],
        [w, front - HALF * 1.1],
        [w, front - HALF * 1.1 - thick],
        [0, front - thick],
        [-w, front - HALF * 1.1 - thick],
        [-w, front - HALF * 1.1],
      ];
    return { at: corners.flatMap(([x, z]) => [x, 0, z]), colors: corners.flatMap(() => [r, g, b]) };
  };
  const edge = part(0.16, 0xffffff),
    red = part(0, 0xf2331f),
    faces = [0, 3, 1, 1, 3, 2, 0, 5, 3, 5, 4, 3];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...edge.at, ...red.at], 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute([...edge.colors, ...red.colors], 3));
  // The red comes second and is painted over the white.
  g.setIndex([...faces, ...faces.map((i) => i + 6)]);
  return g;
}

/** Arrows that lie on the road and show the way. */
export class RoadArrows {
  readonly mesh: THREE.InstancedMesh;
  private readonly matrix = new THREE.Matrix4();
  private readonly across = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly along = new THREE.Vector3();
  private readonly color = new THREE.Color();

  constructor(private readonly ground: WorldGround) {
    this.mesh = new THREE.InstancedMesh(
      chevron(),
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -8,
      }),
      MOST_ARROWS,
    );
    // They are always near the car, and measuring them again in every frame would cost more than drawing them.
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.count = 0;
  }

  /** `y` is the height of the car, to find the right road where one crosses another. */
  show(arrows: readonly Arrow[], y: number, time: number) {
    const { mesh, matrix, across, up, along, color } = this;
    mesh.visible = arrows.length > 0;
    mesh.count = arrows.length;
    let floor = y;
    arrows.forEach(({ x, z, yaw, size, id }, i) => {
      const dx = Math.sin(yaw),
        dz = Math.cos(yaw),
        height = (forward: number, right: number) =>
          this.ground.height(x + dx * forward + dz * right, z + dz * forward - dx * right, floor + 1);
      const front = height(HALF, 0),
        left = height(-HALF, -HALF),
        right = height(-HALF, HALF),
        back = (left + right) / 2;
      floor = (front + back) / 2;
      along.set(dx * HALF * 2, front - back, dz * HALF * 2).normalize();
      across.set(dz * HALF * 2, right - left, -dx * HALF * 2).normalize();
      up.crossVectors(along, across).normalize();
      matrix.makeBasis(across, up, along).scale(new THREE.Vector3(size, 1, size));
      mesh.setMatrixAt(i, matrix.setPosition(x, floor + ABOVE, z));
      // A wave of light that runs ahead
      const wave = Math.max(0, Math.sin(time * 5 + id * 0.9)) ** 3;
      mesh.setColorAt(i, color.setScalar(0.85 + 0.3 * wave));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
}
