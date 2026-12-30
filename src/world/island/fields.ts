import * as THREE from 'three';
import { makeRng } from '../../core/math';
import { Batch } from '../../graphics/batch';
import { dissolve, dissolveShadow, sample } from '../../graphics/dissolve';
import { addWorldPosition, noiseTexture, patch, swap } from '../../graphics/shaders';
import { type Crop, type Field, GRID, land, planCountry } from '../plan';
import { DRAWN } from './terrain';

/** Colour of the ground, colour and height of what grows on it, and metres from row to row. */
const CROPS: Record<Crop, { soil: number; leaf: number; tip: number; high: number; row: number }> = {
  wheat: { soil: 0x9c7a3e, leaf: 0xc9a24a, tip: 0xe6c767, high: 0.75, row: 0.55 },
  corn: { soil: 0x6b5232, leaf: 0x4f8434, tip: 0xb9b04e, high: 1.7, row: 1.3 },
  cabbage: { soil: 0x6b4c30, leaf: 0x7fae5a, tip: 0xa8cf86, high: 0.35, row: 1.5 },
  sunflower: { soil: 0x6b5232, leaf: 0x4b7a34, tip: 0xf4c52a, high: 1.45, row: 1.4 },
  soil: { soil: 0x6f4e33, leaf: 0x6f4e33, tip: 0x6f4e33, high: 0, row: 0.9 },
};
/** Between these distances plants with every leaf turn into simple ones, and those into nothing but a colour on the ground. */
const CLOSE = [32, 44] as const,
  PLANTS = [100, 132] as const;
/** Plants are drawn in patches of so many by so many, and no plant is further than this from the middle of its patch, in metres. */
const PATCH = 10,
  PATCH_REACH = 11;

/** The ground of a field: a cloth over the land, with furrows. */
function cloth(f: Field): THREE.BufferGeometry {
  const n = Math.round(f.w / GRID),
    m = Math.round(f.d / GRID),
    c = Math.cos(f.yaw),
    s = Math.sin(f.yaw),
    pos: number[] = [],
    uv: number[] = [],
    col: number[] = [],
    index: number[] = [],
    soil = new THREE.Color(CROPS[f.crop].soil),
    leaf = new THREE.Color(CROPS[f.crop].leaf);
  for (let j = 0; j <= m; j++)
    for (let i = 0; i <= n; i++) {
      const a = (i / n - 0.5) * f.w,
        b = (j / m - 0.5) * f.d,
        x = f.x + a * c + b * s,
        z = f.z - a * s + b * c,
        rim = i === 0 || j === 0 || i === n || j === m;
      pos.push(x, land.drawn(x, z) + DRAWN + (rim ? -0.3 : 0.16), z);
      uv.push(b / CROPS[f.crop].row, a);
      const k = f.crop === 'wheat' ? 0.8 : f.crop === 'soil' ? 0 : 0.45;
      col.push(soil.r + (leaf.r - soil.r) * k, soil.g + (leaf.g - soil.g) * k, soil.b + (leaf.b - soil.b) * k);
    }
  for (let j = 0; j < m; j++)
    for (let i = 0; i < n; i++) {
      const k = j * (n + 1) + i;
      index.push(k, k + n + 1, k + n + 2, k, k + n + 2, k + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
const furrows = () =>
  patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), 'furrows', (shader) => {
    addWorldPosition(shader);
    shader.uniforms.noise = { value: noiseTexture() };
    shader.vertexShader = swap(
      swap(shader.vertexShader, '#include <common>', '#include <common>\nvarying vec2 vRow;'),
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvRow = uv;',
    );
    shader.fragmentShader = swap(
      swap(
        shader.fragmentShader,
        '#include <common>',
        '#include <common>\nvarying vec2 vRow;\nuniform sampler2D noise;',
      ),
      '#include <color_fragment>',
      `#include <color_fragment>
      vec4 spots = texture2D(noise, vWorld.xz * 0.16), wide = texture2D(noise, vWorld.xz * 0.013);
      float soft = min(1.0, 0.7 / max(fwidth(vRow.x), 0.001));
      diffuseColor.rgb *= 1.0 + 0.3 * soft * sin(vRow.x * 6.283);
      diffuseColor.rgb *= (0.72 + 0.4 * spots.b) * (0.8 + 0.4 * wide.r);`,
    );
  });

/** One plant of each crop, a metre of a row at a time. `simple` is for looking at it from further away. */
function sheaf(crop: Crop, simple: boolean): THREE.BufferGeometry | undefined {
  const { leaf, tip, high } = CROPS[crop],
    b = new Batch(),
    rng = makeRng(crop.length * 7);
  const blade = (x: number, z: number, h: number, w: number, lean: number, hex: number, y = 0) => {
    const g = new THREE.ConeGeometry(w, h, 3, 1, true).translate(0, h / 2, 0);
    b.add(g, hex, x, y, z, (rng() - 0.5) * lean, rng() * 6, (rng() - 0.5) * lean);
  };
  if (crop === 'soil') return undefined;
  if (crop === 'wheat')
    for (let i = 0; i < (simple ? 6 : 12); i++) {
      const x = (rng() - 0.5) * 1.1,
        z = (rng() - 0.5) * 0.5;
      blade(x, z, high * (0.8 + rng() * 0.4), simple ? 0.045 : 0.02, 0.35, i % 2 ? leaf : tip);
      if (!simple) b.add(new THREE.OctahedronGeometry(0.06).scale(0.6, 1.5, 0.6), tip, x, high * 0.95, z);
    }
  else if (crop === 'cabbage')
    for (const x of [-0.5, 0.25]) {
      b.ball(tip, simple ? 0.28 : 0.2, x, 0.2, 0, simple ? 4 : 7);
      for (let i = 0; i < (simple ? 0 : 6); i++) {
        const a = i * 1.05;
        b.add(
          new THREE.CircleGeometry(0.24, 6),
          leaf,
          x + Math.cos(a) * 0.22,
          0.17,
          Math.sin(a) * 0.22,
          -1.1 * Math.sin(a) - 0.6,
          0,
          1.0 * Math.cos(a),
        );
      }
    }
  else
    for (const x of [-0.45, 0.1, 0.5]) {
      if (simple) blade(x, 0, high, 0.09, 0, leaf);
      else b.box(leaf, 0.04, high, 0.04, x, 0, 0);
      const leaves = simple ? 3 : 6;
      for (let i = 0; i < leaves; i++)
        blade(x, 0, 0.75, simple ? 0.1 : 0.06, 2.4, leaf, high * (0.2 + (i * 0.66) / leaves));
      if (crop === 'corn') blade(x, 0, 0.35, 0.05, 0.1, tip, high);
      else if (simple) {
        b.add(new THREE.CircleGeometry(0.24, 6), tip, x, high + 0.1, 0.06, -0.3);
        b.add(new THREE.CircleGeometry(0.1, 4), 0x5a3a20, x, high + 0.1, 0.08, -0.3);
      } else {
        b.add(new THREE.CircleGeometry(0.24, 10), tip, x, high + 0.1, 0.06, -0.3).add(
          new THREE.CircleGeometry(0.11, 8),
          0x5a3a20,
          x,
          high + 0.1,
          0.08,
          -0.3,
        );
        b.add(new THREE.CircleGeometry(0.24, 10), leaf, x, high + 0.1, 0.03, -0.3 + Math.PI);
      }
    }
  return b.geometry();
}

/** The fields of the farmers. A car may drive through: corn does not mind. */
export class Fields {
  readonly group = new THREE.Group();
  private readonly patches: { fine: THREE.Object3D; simple: THREE.Object3D; x: number; z: number }[] = [];

  private readonly taught: THREE.Mesh[] = [];
  /** See `sample`. */
  samples() {
    return this.taught;
  }

  *build(): Generator<number> {
    const { fields } = planCountry(),
      ground = furrows(),
      material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }),
      materials = [dissolve(material, { within: CLOSE }), dissolve(material, { beyond: CLOSE, within: PLANTS })],
      shadow = dissolveShadow({ within: CLOSE }),
      sheaves = new Map<Crop, (THREE.BufferGeometry | undefined)[]>();
    this.taught.push(sample(materials[0], shadow, 'same'), sample(materials[1], undefined, 'same'));
    const q = new THREE.Quaternion(),
      up = new THREE.Vector3(0, 1, 0),
      at = new THREE.Vector3(),
      size = new THREE.Vector3();
    for (const [n, f] of fields.entries()) {
      const mesh = new THREE.Mesh(cloth(f), ground);
      mesh.receiveShadow = true;
      this.group.add(mesh);
      if (!sheaves.has(f.crop)) sheaves.set(f.crop, [sheaf(f.crop, false), sheaf(f.crop, true)]);
      const [fine, simple] = sheaves.get(f.crop)!;
      if (fine && simple) {
        const { row } = CROPS[f.crop],
          rng = makeRng(n + 5),
          apart = row < 1 ? 1.1 : row,
          rows = Math.floor((f.d - 3) / apart),
          each = Math.floor((f.w - 3) / 1.35),
          c = Math.cos(f.yaw),
          s = Math.sin(f.yaw);
        const patches = new Map<string, THREE.Matrix4[]>();
        for (let j = 0; j < rows; j++)
          for (let i = 0; i < each; i++) {
            const a = (i + 0.5) * 1.35 - (each * 1.35) / 2 + (rng() - 0.5) * 0.3,
              b = (j + 0.5) * apart - (rows * apart) / 2,
              x = f.x + a * c + b * s,
              z = f.z - a * s + b * c;
            at.set(x, land.drawn(x, z) + DRAWN + 0.1, z);
            q.setFromAxisAngle(up, f.yaw + (f.crop === 'sunflower' ? 0 : rng() < 0.5 ? 0 : Math.PI));
            const key = `${Math.floor(i / PATCH)},${Math.floor(j / PATCH)}`;
            if (!patches.has(key)) patches.set(key, []);
            patches.get(key)!.push(new THREE.Matrix4().compose(at, q, size.setScalar(0.85 + rng() * 0.3)));
          }
        for (const places of patches.values()) {
          const [near, far] = [fine, simple].map(
            (shape, i) => new THREE.InstancedMesh(shape, materials[i], places.length),
          );
          places.forEach((place, i) => {
            near.setMatrixAt(i, place);
          });
          far.instanceMatrix = near.instanceMatrix;
          near.castShadow = f.crop !== 'wheat';
          near.customDepthMaterial = shadow;
          for (const mesh of [near, far]) {
            mesh.receiveShadow = true;
            mesh.computeBoundingSphere();
            mesh.matrixAutoUpdate = false;
          }
          const { x, z } = near.boundingSphere!.center;
          this.patches.push({ fine: near, simple: far, x, z });
          this.group.add(near, far);
        }
      }
      if (n % 6 === 5) yield n / fields.length;
    }
  }
  update(camera: THREE.Vector3) {
    for (const p of this.patches) {
      const d = Math.hypot(p.x - camera.x, p.z - camera.z);
      p.fine.visible = d < CLOSE[1] + PATCH_REACH;
      p.simple.visible = d > CLOSE[0] - PATCH_REACH && d < PLANTS[1] + PATCH_REACH;
    }
  }
}
