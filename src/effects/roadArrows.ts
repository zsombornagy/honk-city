import * as THREE from 'three';
import { clamp } from '../core/math';
import { patch, swap } from '../graphics/shaders';
import { type Arrow, MOST_ARROWS, type WorldGround } from '../world/plan';

/** Metres above the road: enough for the bends of a mountain road, too little to be seen. */
const ABOVE = 0.1;
/** Half the length and width of an arrow. */
const HALF = 1.15;
/** One sees the road through them: they are a hint, and the road is what one looks at. */
const OPACITY = 0.5;
/** Seconds in which they disappear and appear. New ones wait until the old ones are nearly gone, or they would point two ways. */
const FADE_OUT = 0.45,
  FADE_IN = 0.7,
  NEARLY_GONE = 0.25;
/** An arrow less than so many metres from an old one is the same arrow. */
const SAME = 0.6;
/** So many arrows may lie under the car from one picture to the next. */
const DRIVEN_OVER = 2;

/** An arrow head that lies flat and points along +z: red, with a white edge around it. */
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
  const outside = part(0.16, 0xffffff),
    inside = part(0, 0xffffff),
    red = part(0, 0xf2331f),
    n = 6,
    // Only an edge and nothing below the red, or white would shine through.
    edge = Array.from({ length: n }, (_, i) => {
      const next = (i + 1) % n;
      return [i, n + i, next, next, n + i, n + next];
    }).flat(),
    faces = [0, 3, 1, 1, 3, 2, 0, 5, 3, 5, 4, 3];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...outside.at, ...inside.at, ...red.at], 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute([...outside.colors, ...inside.colors, ...red.colors], 3));
  g.setIndex([...edge, ...faces.map((i) => i + 2 * n)]);
  return g;
}

/** An arrow on the road, and how much of it is there: 0..1. */
interface Laid extends Arrow {
  seen: number;
  matrix: THREE.Matrix4;
  leaves: boolean;
  /** It belongs to a way that is no longer right: the new ones wait until it is gone. */
  wrong: boolean;
}

/** Arrows that lie on the road and show the way. */
export class RoadArrows {
  readonly mesh: THREE.InstancedMesh;
  private laid: Laid[] = [];
  private last = 0;
  private readonly alpha = new THREE.InstancedBufferAttribute(new Float32Array(MOST_ARROWS * 2), 1);
  private readonly across = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly along = new THREE.Vector3();
  private readonly color = new THREE.Color();

  constructor(private readonly ground: WorldGround) {
    const shape = chevron();
    shape.setAttribute('alpha', this.alpha);
    const material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: OPACITY,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -8,
    });
    patch(material, 'road-arrows', (shader) => {
      shader.vertexShader = swap(
        swap(
          shader.vertexShader,
          '#include <common>',
          '#include <common>\nattribute float alpha;\nvarying float vAlpha;',
        ),
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvAlpha = alpha;',
      );
      shader.fragmentShader = swap(
        swap(shader.fragmentShader, '#include <common>', '#include <common>\nvarying float vAlpha;'),
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.a *= vAlpha;',
      );
    });
    // Twice as many: the old ones are still there while the new ones appear.
    this.mesh = new THREE.InstancedMesh(shape, material, MOST_ARROWS * 2);
    // They are always near the car, and measuring them again in every frame would cost more than drawing them.
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.count = 0;
  }

  /** `y` is the height of the car, to find the right road where one crosses another. */
  show(arrows: readonly Arrow[], y: number, time: number) {
    const dt = clamp(time - this.last, 0, 0.1);
    this.last = time;
    this.exchange(arrows, dt);
    let floor = y;
    for (const a of this.laid) if (!a.leaves) floor = this.lieDown(a, floor);

    const { mesh, alpha, color } = this;
    mesh.count = this.laid.length;
    mesh.visible = mesh.count > 0;
    this.laid.forEach((a, i) => {
      mesh.setMatrixAt(i, a.matrix);
      // Slowly at first and slowly at the end
      alpha.setX(i, a.seen * a.seen * (3 - 2 * a.seen));
      // A wave of light that runs ahead
      const wave = Math.max(0, Math.sin(time * 5 + a.id * 0.9)) ** 3;
      mesh.setColorAt(i, color.setScalar(0.9 + 0.2 * wave));
    });
    alpha.needsUpdate = true;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  /** Finds out which arrows stay, which ones are new, and which ones have to go. */
  private exchange(arrows: readonly Arrow[], dt: number) {
    const old = this.laid.filter((a) => !a.leaves),
      leaving = this.laid.filter((a) => a.leaves),
      now: Laid[] = [];
    for (const a of arrows) {
      const i = old.findIndex((o) => Math.hypot(o.x - a.x, o.z - a.z) < SAME && Math.cos(o.yaw - a.yaw) > 0.8);
      now.push(
        i < 0
          ? { ...a, seen: 0, matrix: new THREE.Matrix4(), leaves: false, wrong: false }
          : { ...old.splice(i, 1)[0], ...a },
      );
    }
    // What is left over goes. One or two are only those that the car has just driven over, and the others do not wait for them.
    const wrong = old.length > DRIVEN_OVER;
    for (const a of old) leaving.push({ ...a, leaves: true, wrong });
    for (const a of leaving) a.seen -= dt / FADE_OUT;
    const stay = leaving.filter((a) => a.seen > 0).slice(-MOST_ARROWS);
    if (!stay.some((a) => a.wrong && a.seen > NEARLY_GONE))
      for (const a of now) a.seen = Math.min(1, a.seen + dt / FADE_IN);
    this.laid = [...now, ...stay];
  }
  /** Puts it flat on the road, also on a slope. Returns the height there. */
  private lieDown({ x, z, yaw, size, matrix }: Laid, floor: number): number {
    const { across, up, along } = this,
      dx = Math.sin(yaw),
      dz = Math.cos(yaw),
      height = (forward: number, right: number) =>
        this.ground.height(x + dx * forward + dz * right, z + dz * forward - dx * right, floor + 1);
    const front = height(HALF, 0),
      left = height(-HALF, -HALF),
      right = height(-HALF, HALF),
      back = (left + right) / 2,
      here = (front + back) / 2;
    along.set(dx * HALF * 2, front - back, dz * HALF * 2).normalize();
    across.set(dz * HALF * 2, right - left, -dx * HALF * 2).normalize();
    up.crossVectors(along, across).normalize();
    matrix
      .makeBasis(across, up, along)
      .scale(new THREE.Vector3(size, 1, size))
      .setPosition(x, here + ABOVE, z);
    return here;
  }
}
