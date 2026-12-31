import * as THREE from 'three';
import { makeRng, pick, type Rng } from '../core/math';
import { Batch, canvasTexture } from '../graphics/batch';
import { patch, swap } from '../graphics/shaders';
import { surface } from '../graphics/textures';
import type { Look, Owner } from './looseThings';
import type { Gardens, Layout, Tree } from './plan';

const clock = { value: 0 };
/** Where the car of the player is: x, z, and the direction it looks. Bushes bend away from it. */
const visitor = { value: new THREE.Vector4(1e4, 1e4, 0, 1) };
export const moveLeaves = (time: number, car: { x: number; y: number; z: number; yaw: number }) => {
  clock.value = time;
  visitor.value.set(car.x, car.z, Math.sin(car.yaw), Math.cos(car.yaw));
};

/** Small twigs with leaves; four different ones in one picture. */
function leafPicture(needles: boolean) {
  const rng = makeRng(needles ? 4 : 3);
  return canvasTexture(512, 512, (c) => {
    for (let k = 0; k < 4; k++) {
      c.save();
      c.translate((k % 2) * 256 + 128, Math.floor(k / 2) * 256 + 128);
      if (needles) {
        for (let i = 0; i < 9; i++) {
          const a = (i / 9 - 0.5) * 2.5 + Math.PI / 2;
          c.strokeStyle = '#6b5a48';
          c.lineWidth = 3;
          c.beginPath();
          c.moveTo(0, -110);
          c.lineTo(Math.cos(a) * 150, -110 + Math.sin(a) * 210);
          c.stroke();
          for (let j = 2; j < 30; j++)
            for (const s of [-1, 1]) {
              const t = j / 30,
                x = Math.cos(a) * 150 * t,
                y = -110 + Math.sin(a) * 210 * t,
                v = 140 + rng() * 115;
              c.strokeStyle = `rgb(${v * 0.92},${v},${v * 0.9})`;
              c.lineWidth = 3.4;
              c.beginPath();
              c.moveTo(x, y);
              c.lineTo(x + Math.cos(a + s * 0.9) * 26, y + Math.sin(a + s * 0.9) * 26);
              c.stroke();
            }
        }
      } else
        for (let i = 0; i < 74; i++) {
          const r = Math.sqrt(rng()) * 104,
            a = rng() * 6.28,
            v = 130 + rng() * 125,
            long = 13 + rng() * 9;
          c.save();
          c.translate(Math.cos(a) * r, Math.sin(a) * r);
          c.rotate(rng() * 6.28);
          c.fillStyle = `rgb(${v * 0.96},${v},${v * 0.82})`;
          c.beginPath();
          c.moveTo(-long, 0);
          c.quadraticCurveTo(0, -long * 0.75, long, 0);
          c.quadraticCurveTo(0, long * 0.75, -long, 0);
          c.fill();
          c.strokeStyle = 'rgba(255,255,230,.35)';
          c.lineWidth = 1.5;
          c.beginPath();
          c.moveTo(-long, 0);
          c.lineTo(long, 0);
          c.stroke();
          c.restore();
        }
      c.restore();
    }
  });
}

function leafMaterial(needles: boolean) {
  const material = new THREE.MeshStandardMaterial({
    map: leafPicture(needles),
    vertexColors: true,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.75,
    envMapIntensity: 0.6,
  });
  return patch(material, `leaves-${needles}`, (shader) => {
    shader.uniforms.clock = clock;
    shader.uniforms.visitor = visitor;
    shader.vertexShader = swap(
      swap(shader.vertexShader, '#include <common>', '#include <common>\nuniform float clock;\nuniform vec4 visitor;'),
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float gust = clock * 1.4 + instanceMatrix[3].x * 0.13 + instanceMatrix[3].z * 0.09;
        transformed += 0.022 * position.y * vec3(sin(gust), 0.0, cos(gust * 0.8))
          + 0.035 * vec3(sin(clock * 3.1 + position.x * 5.0), sin(clock * 2.7 + position.z * 4.0), 0.0);
        // Out of the way of the car: a line from bumper to bumper that pushes leaves aside and down.
        vec3 leaf = (instanceMatrix * vec4(transformed, 1.0)).xyz;
        vec2 off = leaf.xz - visitor.xy;
        off -= visitor.zw * clamp(dot(off, visitor.zw), -1.3, 1.3);
        float gap = length(off),
          push = max(0.0, 1.25 - gap) * (1.0 - smoothstep(1.4, 2.2, leaf.y));
        vec3 aside = vec3(off.x / max(gap, 0.05), -0.45, off.y / max(gap, 0.05)) * push;
        transformed += aside * mat3(instanceMatrix) / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz);
      #endif`,
    );
    // The leaves are lit like the round crown they belong to, not like loose sheets of paper; a little light
    // shines through them.
    let f = swap(
      shader.fragmentShader,
      '#include <normal_fragment_begin>',
      'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
    );
    // Blurred pictures of thin leaves get thinner and thinner far away: let them count for more.
    f = swap(
      f,
      '#include <alphatest_fragment>',
      `vec2 dots = fwidth(vMapUv) * 512.0;
      diffuseColor.a *= 1.0 + max(0.0, log2(max(dots.x, dots.y))) * 0.3;
      #include <alphatest_fragment>`,
    );
    shader.fragmentShader = swap(
      f,
      '#include <emissivemap_fragment>',
      'totalEmissiveRadiance += diffuseColor.rgb * vec3(0.10, 0.12, 0.03) * airDaylight;',
    );
  });
}

const V = new THREE.Vector3(),
  N = new THREE.Vector3(),
  Q = new THREE.Quaternion(),
  E = new THREE.Euler();

/** A heap of twigs. `out` is where the crown bulges to: it decides the light. */
class Foliage {
  private pos: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];
  private col: number[] = [];
  private readonly color = new THREE.Color();
  constructor(private readonly rng: Rng) {}

  twig(at: THREE.Vector3, normal: THREE.Vector3, size: number, hex: number, bright: number, turn: THREE.Quaternion) {
    const k = Math.floor(this.rng() * 4),
      u = (k % 2) / 2,
      v = Math.floor(k / 2) / 2;
    this.color.set(hex).multiplyScalar(bright);
    for (const [a, b] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 1],
    ]) {
      V.set((a - 0.5) * size, (b - 0.5) * size, 0)
        .applyQuaternion(turn)
        .add(at);
      this.pos.push(V.x, V.y, V.z);
      N.copy(normal)
        .multiplyScalar(size * 1.3)
        .add(V)
        .sub(at)
        .normalize();
      this.nor.push(N.x, N.y, N.z);
      this.uv.push(u + 0.01 + a * 0.48, v + 0.01 + b * 0.48);
      this.col.push(this.color.r, this.color.g, this.color.b);
    }
  }
  /** Twigs all over a ball that is flattened by `squash`. */
  heap(x: number, y: number, z: number, r: number, count: number, size: number, hex: number, squash = 0.85) {
    const { rng } = this,
      middle = new THREE.Vector3(x, y, z);
    for (let i = 0; i < count; i++) {
      // Evenly spread over the ball
      const h = 1 - (2 * (i + 0.5)) / count,
        a = i * 2.39996,
        ring = Math.sqrt(1 - h * h),
        n = new THREE.Vector3(Math.cos(a) * ring, h, Math.sin(a) * ring),
        depth = 0.78 + rng() * 0.3,
        at = n
          .clone()
          .multiply(new THREE.Vector3(r, r * squash, r))
          .multiplyScalar(depth)
          .add(middle);
      Q.setFromEuler(E.set(rng() * 6.28, rng() * 6.28, rng() * 6.28));
      this.twig(at, n, size * (0.8 + rng() * 0.45), hex, (0.62 + 0.38 * (h * 0.5 + 0.5)) * (0.55 + 0.5 * depth), Q);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    for (const [name, list, n] of [
      ['position', this.pos, 3],
      ['normal', this.nor, 3],
      ['uv', this.uv, 2],
      ['color', this.col, 3],
    ] as const)
      g.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
    return g;
  }
}

export interface Species {
  leaves: THREE.BufferGeometry;
  wood: THREE.BufferGeometry;
  needles: boolean;
  tints: number[];
}
function branch(b: Batch, hex: number, from: THREE.Vector3, to: THREE.Vector3, r1: number, r2: number, sides = 7) {
  const d = to.clone().sub(from),
    g = new THREE.CylinderGeometry(r2, r1, d.length(), sides, 1, true).translate(0, d.length() / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  b.add(g.translate(from.x, from.y, from.z), hex);
}
/** A trunk that divides, with a heap of leaves around the end of every branch. */
function broadleaf(seed: number, bark: number, leaf: number, tall: number, tints: number[]): Species {
  const rng = makeRng(seed),
    wood = new Batch(),
    leaves = new Foliage(rng),
    fork = new THREE.Vector3((rng() - 0.5) * 0.2, 1.9 * tall, (rng() - 0.5) * 0.2);
  branch(wood, bark, new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(0, 0.35, 0), 0.38, 0.23, 9);
  branch(wood, bark, new THREE.Vector3(0, 0.3, 0), fork, 0.24, 0.17, 9);
  leaves.heap(0, 3.9 * tall, 0, 1.45, 58, 1.15, leaf);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.28 + rng() * 0.6,
      out = 0.95 + rng() * 0.45,
      end = new THREE.Vector3(Math.cos(a) * out, (2.9 + (i % 3) * 0.62 + rng() * 0.3) * tall, Math.sin(a) * out);
    branch(wood, bark, fork, end, 0.1, 0.035, 5);
    leaves.heap(end.x, end.y + 0.25, end.z, 0.88 + rng() * 0.3, 27, 1.0, leaf);
  }
  return { leaves: leaves.geometry(), wood: wood.geometry()!, needles: false, tints };
}
function conifer(seed: number, leaf: number, tints: number[]): Species {
  const rng = makeRng(seed),
    wood = new Batch(),
    leaves = new Foliage(rng);
  branch(wood, 0x6e4c38, new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(0, 6, 0), 0.26, 0.03, 8);
  const rows = 11;
  for (let i = 0; i < rows; i++) {
    const t = i / (rows - 1),
      reach = 1.95 * (1 - t) ** 0.85 + 0.12,
      n = Math.round(6 + reach * 4);
    for (let k = 0; k < n; k++) {
      const a = ((k + (i % 2) / 2) / n) * 6.28 + rng() * 0.25,
        size = reach * 1.12 + 0.35,
        out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)),
        at = out
          .clone()
          .multiplyScalar(reach * 0.52)
          .setY(1.0 + t * 4.95 + rng() * 0.12);
      // The twig hangs from the trunk: the top of the picture is at the trunk.
      const droop = 0.42 + rng() * 0.22 + 0.75 * t ** 6;
      E.set(-Math.PI / 2 + droop, 0, 0);
      Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2 - a).multiply(new THREE.Quaternion().setFromEuler(E));
      leaves.twig(at, out.clone().setY(0.75).normalize(), size, leaf, 0.62 + 0.4 * t + rng() * 0.12, Q);
    }
  }
  return { leaves: leaves.geometry(), wood: wood.geometry()!, needles: true, tints };
}

function growSpecies() {
  const greens = [0xffffff, 0xf2ffe0, 0xe4f2d8, 0xfff4d0],
    bush = new Foliage(makeRng(3)),
    blossom = new Foliage(makeRng(6));
  // A flowering bush has a second heap of small bright twigs.
  bush.heap(0, 0.75, 0, 0.92, 34, 0.95, 0x5a9a3e, 0.9);
  blossom.heap(0, 0.8, 0, 1.04, 26, 0.2, 0xffffff, 0.95);
  return {
    leafy: leafMaterial(false),
    needly: leafMaterial(true),
    bark: surface('bark'),
    broad: [
      broadleaf(11, 0x8a6a50, 0x5fa040, 1, greens),
      broadleaf(23, 0x7a5c46, 0x4b8f3c, 1.06, greens),
      broadleaf(37, 0xd8d2c6, 0x8bb548, 1.12, [0xffffff, 0xfff0b0, 0xf6ffd8]),
    ],
    pines: [conifer(5, 0x3f7d50, greens), conifer(8, 0x35704e, greens)],
    bush: bush.geometry(),
    blossom: blossom.geometry(),
  };
}
let grown: ReturnType<typeof growSpecies> | undefined;
/** The shapes and materials of all trees and bushes; the city and the wild share them. */
export const species = () => (grown ??= growSpecies());

/** Trees and bushes of the city. Every kind is drawn in one go no matter how many there are. */
export function makeGreenery(layout: Layout, gardens: Gardens): { meshes: THREE.Object3D[]; trees: Owner } {
  const all: THREE.Object3D[] = [],
    trees = new CityTrees(),
    { leafy, needly, bark, broad, pines, bush, blossom } = species();
  const m = new THREE.Matrix4(),
    color = new THREE.Color();
  const plant = (g: THREE.BufferGeometry, material: THREE.Material, places: Place[], tints?: number[]) => {
    if (!places.length) return undefined;
    const mesh = new THREE.InstancedMesh(g, material, places.length),
      rng = makeRng(places.length);
    places.forEach((t, i) => {
      mesh.setMatrixAt(
        i,
        m.compose(new THREE.Vector3(t.x, t.y, t.z), standing(t.x, t.z), new THREE.Vector3(t.size, t.size, t.size)),
      );
      if (tints) mesh.setColorAt(i, color.set(pick(tints, rng)));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    all.push(mesh);
    return mesh;
  };
  for (const [isPine, kinds] of [
    [false, broad],
    [true, pines],
  ] as const)
    kinds.forEach((kind, k) => {
      const some = layout.trees.filter(
          (t) => t.pine === isPine && Math.abs(Math.round(t.x * 3 + t.z)) % kinds.length === k,
        ),
        places = some.map((t) => ({ ...t, y: 0.1 })),
        wood = plant(kind.wood, bark, places),
        leaves = plant(kind.leaves, kind.needles ? needly : leafy, places, kind.tints);
      if (wood && leaves) trees.add(some, [wood, leaves]);
    });

  const bushes = gardens.bushes.map((b) => ({ ...b, y: 0.16 }));
  plant(bush, leafy, bushes, [0xffffff, 0xe8ffd8, 0xd8f0d8, 0xfff2c8]);
  plant(
    blossom,
    leafy,
    bushes.filter((b) => b.flowers),
    [0xff6f8f, 0xffd24a, 0xffffff, 0xc98af0, 0xff8a5a],
  );
  return { meshes: all, trees };
}
/** The trees of the city, of which a car can knock away every single one. */
class CityTrees implements Owner {
  private readonly places = new Map<object, { meshes: THREE.InstancedMesh[]; index: number }>();

  add(trees: readonly Tree[], meshes: THREE.InstancedMesh[]) {
    trees.forEach((t, index) => {
      this.places.set(t, { meshes, index });
    });
  }
  look(thing: object): Look | undefined {
    const place = this.places.get(thing);
    if (!place) return undefined;
    const { x, z, size } = thing as Tree,
      color = new THREE.Color();
    return {
      parts: place.meshes.map((mesh) => {
        if (mesh.instanceColor) mesh.getColorAt(place.index, color);
        return {
          shape: mesh.geometry,
          material: mesh.material as THREE.Material,
          tint: mesh.instanceColor ? color.getHex() : undefined,
        };
      }),
      ...{ x, y: 0.1, z },
      turn: standing(x, z).clone(),
      size: new THREE.Vector3(size, size, size),
      middle: 2.8 * size,
      falls: true,
    };
  }
  show(thing: object, on: boolean) {
    const { meshes, index } = this.places.get(thing)!,
      { x, z, size } = thing as Tree,
      m = new THREE.Matrix4().compose(V.set(x, 0.1, z), standing(x, z), N.setScalar(on ? size : 0));
    for (const mesh of meshes) {
      mesh.setMatrixAt(index, m);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
/** Every tree is turned another way. */
const UP = new THREE.Vector3(0, 1, 0);
const standing = (x: number, z: number) => Q.setFromAxisAngle(UP, x * 7 + z);
interface Place {
  x: number;
  y: number;
  z: number;
  size: number;
}
