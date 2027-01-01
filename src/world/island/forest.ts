import * as THREE from 'three';
import { makeRng, pick } from '../../core/math';
import { Batch } from '../../graphics/batch';
import { DOTS, detailEye, dissolve, dissolveShadow, sample } from '../../graphics/dissolve';
import { patch, swap } from '../../graphics/shaders';
import { surface } from '../../graphics/textures';
import type { Collider } from '../colliders';
import { type Species, species } from '../greenery';
import type { Look, Owner } from '../looseThings';
import { plain } from '../materials';
import { PLOT, type Plant, type PlantKind, Plants } from '../plan';
import { rockShape } from '../scenery';

/** Between these distances trees made of twigs turn into pictures of trees. */
const NEAR = [82, 104] as const,
  /** Bushes disappear here, */
  BUSHES = [122, 150] as const,
  /** and cacti and stones there. */
  SCATTER = [330, 420] as const;
/** The near trees are chosen again when the camera has moved so far. */
const STEP = 7;
const MOST = 900;
/** Side of the square whose far trees are drawn in one go, in plots. */
const GROVE = 8;
/** One picture of a tree covers so many metres, and has so many pixels. */
const PICTURE = 7.2,
  PIXELS = 256;

const M = new THREE.Matrix4(),
  Q = new THREE.Quaternion(),
  UP = new THREE.Vector3(0, 1, 0),
  P = new THREE.Vector3(),
  S = new THREE.Vector3(),
  C = new THREE.Color();
const CACTI = [0xffffff, 0xe8f0d0, 0xd8e8d8],
  STONES = [0x8d877e, 0x9a9287, 0x7d7870];
/** Stones in the desert are red. */
const tintOf = (p: Plant, tints: number[]) =>
  p.kind === 'rock' && p.x > 260 && p.z < -1050 ? 0xb06a40 : tints[Math.floor(p.luck * 997) % tints.length];
/** Stones lie any way round, everything else stands upright. */
const turnOf = ({ kind, luck }: Plant) => {
  const rock = kind === 'rock';
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(rock ? luck * 90 : 0, luck * 40, rock ? luck * 50 : 0));
};
/** How high the tallest kind of tree is, and how far its twigs reach, for a size of 1. */
const HIGH = 6.5,
  WIDE = 2.6;
/** A ball around all of these trees, with every twig: outside of it nothing of them is drawn. */
export function groveSphere(trees: readonly Plant[]): THREE.Sphere {
  const box = new THREE.Box3();
  for (const { x, y, z, size } of trees)
    for (const s of [-1, 1])
      box.expandByPoint(P.set(x + s * WIDE * size, y + (s > 0 ? HIGH * size : 0), z + s * WIDE * size));
  return box.getBoundingSphere(new THREE.Sphere());
}
const scatteredAt = (p: Plant, size: number) =>
  M.compose(P.set(p.x, p.y + (p.kind === 'rock' ? 0.15 * p.size : 0), p.z), turnOf(p), S.setScalar(size));
const isTree = (p: Plant) => p.kind === 'pine' || p.kind === 'broad';

/** Meshes with room for many copies, which are filled anew again and again. */
class Copies {
  readonly meshes: THREE.InstancedMesh[];
  private n = 0;
  constructor(
    parts: [THREE.BufferGeometry, THREE.Material, boolean][],
    private readonly tints: number[],
    shadow: THREE.MeshDepthMaterial[],
    most = MOST,
  ) {
    this.meshes = parts.map(([g, m], i) => {
      const mesh = new THREE.InstancedMesh(g, m, most);
      mesh.customDepthMaterial = shadow[i];
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      return mesh;
    });
    this.tinted = parts.map(([, , tinted]) => tinted);
  }
  private readonly tinted: boolean[];
  samples() {
    return this.meshes.map((m, i) =>
      sample(m.material as THREE.Material, m.customDepthMaterial, this.tinted[i] ? 'tinted' : 'same'),
    );
  }
  start() {
    this.n = 0;
  }
  add(p: Plant) {
    if (this.n >= this.meshes[0].instanceMatrix.count) return;
    Q.setFromAxisAngle(UP, p.luck * 40);
    M.compose(P.set(p.x, p.y, p.z), Q, S.setScalar(p.size));
    this.meshes.forEach((m, i) => {
      m.setMatrixAt(this.n, M);
      if (this.tinted[i]) m.setColorAt(this.n, C.set(this.tints[Math.floor(p.luck * 997) % this.tints.length]));
    });
    this.n++;
  }
  finish() {
    for (const m of this.meshes) {
      m.count = this.n;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}

function cactusShape() {
  const b = new Batch(),
    green = 0x5c8a4a;
  const post = (x: number, y: number, z: number, r: number, h: number) => {
    // Ribs: a star instead of a circle
    const g = new THREE.CapsuleGeometry(r, h, 2, 14),
      at = g.attributes.position;
    for (let i = 0; i < at.count; i++) {
      const k = Math.round((Math.atan2(at.getZ(i), at.getX(i)) / 6.283) * 14) % 2 ? 0.8 : 1.08;
      at.setXYZ(i, at.getX(i) * k, at.getY(i), at.getZ(i) * k);
    }
    g.computeVertexNormals();
    b.add(g, green, x, y + h / 2, z);
  };
  post(0, 0, 0, 0.3, 3.4);
  for (const [s, y, h] of [
    [1, 1.5, 1.2],
    [-1, 2.0, 0.9],
  ]) {
    b.add(new THREE.CapsuleGeometry(0.19, 0.6, 2, 8), green, s * 0.5, y, 0, 0, 0, Math.PI / 2);
    post(s * 0.85, y, 0, 0.19, h);
  }
  b.ball(0xe8609a, 0.14, 0, 3.75, 0, 6).ball(0xe8609a, 0.1, 0.85, 2.95, 0, 6);
  return b.geometry()!;
}
/** A dry ball of twigs. */
function shrubShape() {
  const b = new Batch(),
    rng = makeRng(12);
  for (let i = 0; i < 26; i++) {
    const a = rng() * 6.28,
      lean = 0.2 + rng() * 1.1,
      long = 0.6 + rng() * 0.6,
      g = new THREE.ConeGeometry(0.035, long, 3).translate(0, long / 2, 0);
    b.add(g, pick([0xa58a4e, 0x8f7a45, 0xb79a5e], rng), 0, 0, 0, lean * Math.cos(a), 0, lean * Math.sin(a));
  }
  return b.geometry()!;
}

/** A stone flies when a car hits it, everything that grows falls over. */
export const topples = (kind: Plant['kind']) => kind !== 'rock';
/** All that grows outside of Honk City, and the stones between it. */
export class Forest implements Owner {
  readonly group = new THREE.Group();
  private readonly near: Copies[] = [];
  private readonly bushes: Copies;
  private readonly kinds: Species[];
  private readonly broadCount: number;
  private readonly scattered: THREE.InstancedMesh[] = [];
  /** Where each stone, cactus and far tree is drawn: in which list, and at which place in it. */
  private readonly drawn = new Map<
    Plant,
    { list: THREE.InstancedMesh | THREE.InstancedBufferAttribute; index: number }
  >();
  /** What a car has knocked away. */
  private readonly gone = new Set<Plant>();
  /** Where the near trees were chosen. */
  private readonly eye = new THREE.Vector3(1e6, 0, 1e6);
  private readonly picture = { value: null as THREE.Texture | null };

  constructor(private readonly plants: Plants) {
    const { broad, pines, leafy, needly, bark, bush } = species();
    this.kinds = [...broad, ...pines];
    this.broadCount = broad.length;
    const near = { within: NEAR },
      leaves = dissolve(leafy, near),
      needles = dissolve(needly, near),
      wood = dissolve(bark, near),
      woodShadow = dissolveShadow(near),
      // Every picture of leaves needs a shadow material of its own, because it cuts out their shape.
      leafShadow = dissolveShadow(near),
      needleShadow = dissolveShadow(near);
    for (const kind of this.kinds)
      this.near.push(
        new Copies(
          [
            [kind.leaves, kind.needles ? needles : leaves, true],
            [kind.wood, wood, false],
          ],
          kind.tints,
          [kind.needles ? needleShadow : leafShadow, woodShadow],
        ),
      );
    this.bushes = new Copies(
      [[bush, dissolve(leafy, { within: BUSHES }), true]],
      [0xffffff, 0xe8ffd8, 0xd8f0d8, 0xfff2c8],
      [dissolveShadow({ within: BUSHES })],
    );
    for (const c of [...this.near, this.bushes]) this.group.add(...c.meshes);
  }
  /** See `sample`. The first of the broad trees and of the pines stand for all others, which have the same leaves. */
  samples(): THREE.Mesh[] {
    return [this.near[0], this.near[this.broadCount], this.bushes].flatMap((c) => c.samples());
  }
  look(thing: object): Look | undefined {
    const plant = thing as Plant,
      found = this.drawn.get(plant);
    if (!found) return undefined;
    const { x, y, z, size, luck } = plant,
      base = { x, y, z, size: new THREE.Vector3(size, size, size) };
    if (found.list instanceof THREE.InstancedMesh) {
      const { geometry: shape, material } = found.list,
        rock = plant.kind === 'rock';
      return {
        ...base,
        parts: [{ shape, material: material as THREE.Material, tint: tintOf(plant, rock ? STONES : CACTI) }],
        turn: turnOf(plant),
        middle: rock ? 0.15 * size : 1.8 * size,
        falls: topples(plant.kind),
      };
    }
    const kind = this.kinds[this.speciesOf(plant)],
      { needly, leafy, bark } = species();
    return {
      ...base,
      parts: [
        { shape: kind.leaves, material: kind.needles ? needly : leafy, tint: tintOf(plant, kind.tints) },
        { shape: kind.wood, material: bark },
      ],
      turn: new THREE.Quaternion().setFromAxisAngle(UP, luck * 40),
      middle: 2.8 * size,
      falls: true,
    };
  }
  show(thing: object, on: boolean) {
    const plant = thing as Plant,
      { list, index } = this.drawn.get(plant)!,
      size = on ? plant.size : 0;
    if (on) this.gone.delete(plant);
    else this.gone.add(plant);
    if (list instanceof THREE.InstancedMesh) {
      list.setMatrixAt(index, scatteredAt(plant, size));
      list.instanceMatrix.needsUpdate = true;
      return;
    }
    list.setW(index, size);
    list.needsUpdate = true;
    this.stale = true;
  }
  /** The near trees have to be chosen again, though the camera stands still. */
  private stale = false;
  private speciesOf(p: Plant) {
    const part = (p.luck * 7919) % 1;
    return p.kind === 'pine'
      ? this.broadCount + Math.floor(part * (this.kinds.length - this.broadCount))
      : Math.floor(part * this.broadCount);
  }

  /** Plants the whole island, and hangs up the pictures of all trees. */
  *build(): Generator<number> {
    const groves = new Map<string, Plant[]>(),
      rest: Record<string, Plant[]> = { cactus: [], shrub: [], rock: [] },
      squares = Plants.squares();
    for (const [n, [i, j]] of squares.entries()) {
      for (const p of this.plants.plot(i, j)) {
        if (isTree(p)) {
          const key = `${Math.floor(i / GROVE)},${Math.floor(j / GROVE)}`;
          groves.set(key, [...(groves.get(key) ?? []), p]);
        } else if (p.kind !== 'bush') rest[p.kind].push(p);
      }
      if (n % 100 === 99) yield n / squares.length;
    }
    const material = this.pictureMaterial(),
      quad = crossedQuads();
    for (const trees of groves.values()) this.group.add(this.pictures(trees, quad, material));
    const far = { within: SCATTER },
      grown = dissolve(plain, far);
    this.scatter(rest.cactus, cactusShape(), grown, CACTI);
    this.scatter(rest.shrub, shrubShape(), grown, [0xffffff, 0xf0e0b8]);
    this.scatter(rest.rock, rockShape(makeRng(17), 1), dissolve(surface('stucco'), far), STONES);
  }
  /** Things of which one shape is enough; the ones far away are left out. */
  private scatter(plants: Plant[], g: THREE.BufferGeometry, material: THREE.Material, tints: number[]) {
    const groves = new Map<string, Plant[]>(),
      side = (GROVE * PLOT) / 2;
    for (const p of plants) {
      const key = `${Math.floor(p.x / side)},${Math.floor(p.z / side)}`;
      groves.set(key, [...(groves.get(key) ?? []), p]);
    }
    for (const some of groves.values()) this.scatterGrove(some, g, material, tints);
  }
  private scatterGrove(plants: Plant[], g: THREE.BufferGeometry, material: THREE.Material, tints: number[]) {
    const mesh = new THREE.InstancedMesh(g, material, plants.length);
    plants.forEach((p, i) => {
      mesh.setMatrixAt(i, scatteredAt(p, p.size));
      mesh.setColorAt(i, C.set(tintOf(p, tints)));
      if (SOLID[p.kind]) this.drawn.set(p, { list: mesh, index: i });
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    this.scattered.push(mesh);
    this.group.add(mesh);
  }

  private pictures(trees: Plant[], quad: THREE.BufferGeometry, material: THREE.Material) {
    const g = new THREE.InstancedBufferGeometry(),
      place = new THREE.InstancedBufferAttribute(new Float32Array(trees.length * 4), 4),
      look = new Float32Array(trees.length * 4);
    trees.forEach((p, i) => {
      const kind = this.speciesOf(p),
        { tints } = this.kinds[kind];
      place.setXYZW(i, p.x, p.y, p.z, p.size);
      this.drawn.set(p, { list: place, index: i });
      C.set(tints[Math.floor(p.luck * 997) % tints.length]);
      look.set([kind, C.r, C.g, C.b], i * 4);
    });
    g.index = quad.index;
    for (const name of ['position', 'normal', 'uv']) g.setAttribute(name, quad.attributes[name]);
    g.setAttribute('place', place);
    g.setAttribute('look', new THREE.InstancedBufferAttribute(look, 4));
    g.instanceCount = trees.length;
    g.boundingSphere = groveSphere(trees);
    const mesh = new THREE.Mesh(g, material);
    mesh.receiveShadow = true;
    return mesh;
  }
  private pictureMaterial() {
    const count = this.kinds.length;
    const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaTest: 0.35 });
    return patch(material, 'far-trees', (shader) => {
      Object.assign(shader.uniforms, { detailEye, picture: this.picture });
      shader.vertexShader = swap(
        swap(
          shader.vertexShader,
          '#include <common>',
          '#include <common>\nattribute vec4 place;\nattribute vec4 look;\nuniform vec3 detailEye;\nvarying float vNear;\nvarying vec2 vPicture;\nvarying vec3 vTint;',
        ),
        '#include <begin_vertex>',
        `float turn = look.y * 31.0 + place.x;
        vec3 transformed = position * place.w;
        transformed.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * transformed.xz;
        transformed += place.xyz;
        vPicture = vec2((uv.x + look.x) / ${count.toFixed(1)}, uv.y);
        vTint = look.yzw;
        // Trees near by are made of twigs instead.
        vNear = 1.0 - smoothstep(${NEAR[0].toFixed(1)}, ${NEAR[1].toFixed(1)}, distance(place.xz, detailEye.xz));
        if (vNear >= 1.0) transformed = vec3(0.0, -99.0, 0.0);`,
      );
      let f = swap(
        shader.fragmentShader,
        '#include <common>',
        '#include <common>\nuniform sampler2D picture;\nvarying float vNear;\nvarying vec2 vPicture;\nvarying vec3 vTint;',
      );
      f = swap(f, '#include <clipping_planes_fragment>', `if (${DOTS} < vNear) discard;`);
      f = swap(
        f,
        '#include <map_fragment>',
        `vec4 leaves = texture2D(picture, vPicture);
        vec2 dots = fwidth(vPicture * vec2(${count.toFixed(1)}, 1.0)) * ${PIXELS.toFixed(1)};
        diffuseColor.a = leaves.a * (1.0 + max(0.0, log2(max(dots.x, dots.y))) * 0.35);
        diffuseColor.rgb = leaves.rgb / max(leaves.a, 0.05) * vTint;`,
      );
      f = swap(
        f,
        '#include <normal_fragment_begin>',
        'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
      );
      shader.fragmentShader = swap(
        f,
        '#include <emissivemap_fragment>',
        'totalEmissiveRadiance += diffuseColor.rgb * vec3(0.10, 0.12, 0.03) * airDaylight;',
      );
    });
  }

  /** Takes the pictures of all trees for the far view. Needs the graphics card, so it comes after `build`. */
  paint(renderer: THREE.WebGLRenderer) {
    const n = this.kinds.length,
      { leafy, needly } = species(),
      target = new THREE.WebGLRenderTarget(PIXELS * n, PIXELS, {
        type: THREE.HalfFloatType,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        anisotropy: 4,
      }),
      scene = new THREE.Scene(),
      camera = new THREE.OrthographicCamera(0, PICTURE * n, PICTURE, 0, 0, 40);
    this.kinds.forEach((kind, i) => {
      // Only its colours; the light comes later.
      const leaves = new THREE.MeshBasicMaterial({
          map: (kind.needles ? needly : leafy).map,
          vertexColors: true,
          alphaTest: 0.42,
          side: THREE.DoubleSide,
        }),
        wood = new THREE.MeshBasicMaterial({ vertexColors: true });
      for (const [g, m] of [
        [kind.leaves, leaves],
        [kind.wood, wood],
      ] as const) {
        const mesh = new THREE.Mesh(g, m);
        mesh.position.set((i + 0.5) * PICTURE, 0.1, -20);
        scene.add(mesh);
      }
    });
    const before = renderer.getRenderTarget(),
      tone = renderer.toneMapping,
      alpha = renderer.getClearAlpha(),
      color = renderer.getClearColor(new THREE.Color());
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setClearColor(0, 0);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(before);
    renderer.toneMapping = tone;
    renderer.setClearColor(color, alpha);
    this.picture.value = target.texture;
  }

  /** Chooses the trees near the camera. */
  update(camera: THREE.Vector3) {
    const { eye } = this;
    if (!this.stale && Math.hypot(camera.x - eye.x, camera.z - eye.z) < STEP) return;
    this.stale = false;
    eye.copy(camera);
    // Until the next choice some of them come nearer.
    const trees = NEAR[1] + STEP,
      reach = BUSHES[1] + STEP;
    for (const m of this.scattered) m.visible = m.boundingSphere!.distanceToPoint(camera) < SCATTER[1] + STEP;
    for (const c of [...this.near, this.bushes]) c.start();
    const [i0, i1, j0, j1] = [camera.x - reach, camera.x + reach, camera.z - reach, camera.z + reach].map((v) =>
      Math.floor(v / PLOT),
    );
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++)
        for (const p of this.plants.plot(i, j)) {
          if (this.gone.has(p)) continue;
          const d = Math.hypot(p.x - camera.x, p.z - camera.z);
          if (isTree(p)) {
            if (d < trees) this.near[this.speciesOf(p)].add(p);
          } else if (p.kind === 'bush' && d < reach) this.bushes.add(p);
        }
    for (const c of [...this.near, this.bushes]) c.finish();
  }
}

/** Two pictures of a tree that stand across each other. Their light is that of a round crown. */
function crossedQuads() {
  const g = new THREE.BufferGeometry(),
    pos: number[] = [],
    nor: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  for (const a of [0, Math.PI / 2]) {
    const c = Math.cos(a),
      s = Math.sin(a),
      first = pos.length / 3;
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      const r = (u - 0.5) * PICTURE;
      pos.push(r * c, v * PICTURE - 0.1, r * s);
      const n = new THREE.Vector3((u - 0.5) * 1.3 * c, 0.35 + v * 0.5, (u - 0.5) * 1.3 * s).normalize();
      nor.push(n.x, n.y, n.z);
      uv.push(u, v);
    }
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

/** How thick each kind is for a car. Bushes and dry twigs do not stop anybody. */
const SOLID: Partial<Record<PlantKind, number>> = { pine: 0.32, broad: 0.36, cactus: 0.34, rock: 0.8 };
export function plantColliders(plants: Plants): Collider[] {
  const all: Collider[] = [];
  for (const [i, j] of Plants.squares())
    for (const p of plants.plot(i, j)) {
      const r = (SOLID[p.kind] ?? 0) * p.size;
      if (r) all.push({ x: p.x, z: p.z, hw: r, hd: r, r, low: p.y - 4, high: p.y + 3, loose: p });
    }
  return all;
}
