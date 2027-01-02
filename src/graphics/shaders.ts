import * as THREE from 'three';

/** What Three.js hands over before it compiles a shader. */
export type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];

/**
 * Numbers that every shader in the game can read: where the sun is, how bright the lamps are. Whoever owns such a
 * number adds it here when its file is loaded. One change is seen by all materials at once.
 */
export const EVERYWHERE: Record<string, THREE.IUniform> = {};
/** Draws something for which these numbers are 0, whatever they are in the game at the moment. */
export function without(names: readonly string[], draw: () => void) {
  const before = names.map((name) => EVERYWHERE[name]?.value);
  const set = (value: (i: number) => unknown) => {
    names.forEach((name, i) => {
      if (EVERYWHERE[name]) EVERYWHERE[name].value = value(i);
    });
  };
  set(() => 0);
  try {
    draw();
  } finally {
    set((i) => before[i]);
  }
}
let connected = false;
/** Lets also those materials read them that nobody patches. Once, before the first picture. */
export function connectMaterials() {
  if (connected) return;
  connected = true;
  // Three.js asks every material before it compiles, and this is what a material answers if it has no opinion.
  THREE.Material.prototype.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, EVERYWHERE);
  };
}

/** Changes the shader of a material. `name` keeps the changed programs apart. */
export function patch<T extends THREE.Material>(material: T, name: string, change: (shader: Shader) => void): T {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, EVERYWHERE);
    change(shader);
  };
  material.customProgramCacheKey = () => name;
  return material;
}
export function swap(code: string, from: string, to: string): string {
  if (!code.includes(from)) throw new Error(`The shader has no ${from}`);
  return code.replace(from, to);
}

/** Tells the fragment shader where in the city it is: `vWorld`, and which way the surface looks: `vFacing`. */
export function addWorldPosition(shader: Shader) {
  shader.vertexShader = swap(
    swap(shader.vertexShader, '#include <common>', '#include <common>\nvarying vec3 vWorld;\nvarying vec3 vFacing;'),
    '#include <project_vertex>',
    `#include <project_vertex>
    vec4 inCity = vec4(transformed, 1.0);
    vec3 facingCity = objectNormal;
    #ifdef USE_INSTANCING
      inCity = instanceMatrix * inCity;
      facingCity = mat3(instanceMatrix) * facingCity;
    #endif
    vWorld = (modelMatrix * inCity).xyz;
    vFacing = mat3(modelMatrix) * facingCity;`,
  );
  shader.fragmentShader = swap(
    shader.fragmentShader,
    '#include <common>',
    '#include <common>\nvarying vec3 vWorld;\nvarying vec3 vFacing;',
  );
}

let noise: THREE.DataTexture | undefined;
/** Soft clouds of four sizes in the four channels, without a seam. For everything that must not look printed. */
export function noiseTexture(): THREE.DataTexture {
  if (noise) return noise;
  const n = 256,
    data = new Uint8Array(n * n * 4);
  // The same numbers every time, on any computer.
  const dot = (x: number, y: number, s: number) => {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const smooth = (t: number) => t * t * (3 - 2 * t);
  for (let c = 0; c < 4; c++)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        let v = 0,
          weight = 0;
        for (let o = 0; o < 4; o++) {
          const cells = 4 << (c + o),
            fx = (x / n) * cells,
            fy = (y / n) * cells,
            ix = Math.floor(fx),
            iy = Math.floor(fy),
            tx = smooth(fx - ix),
            ty = smooth(fy - iy),
            at = (i: number, j: number) => dot((ix + i) % cells, (iy + j) % cells, c * 9 + o),
            a = at(0, 0) + (at(1, 0) - at(0, 0)) * tx,
            b = at(0, 1) + (at(1, 1) - at(0, 1)) * tx,
            w = 0.5 ** o;
          v += (a + (b - a) * ty) * w;
          weight += w;
        }
        // Stretched, because sums of random numbers huddle around the middle.
        data[(y * n + x) * 4 + c] = Math.max(0, Math.min(255, ((v / weight - 0.5) * 1.7 + 0.5) * 255));
      }
  noise = new THREE.DataTexture(data, n, n);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.magFilter = THREE.LinearFilter;
  noise.minFilter = THREE.LinearMipmapLinearFilter;
  noise.generateMipmaps = true;
  noise.needsUpdate = true;
  return noise;
}
