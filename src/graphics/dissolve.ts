import * as THREE from 'three';
import { swap } from './shaders';

/** Where the player looks from. Every distance at which something changes is measured from here, also in a mirror. */
export const detailEye = { value: new THREE.Vector3() };

type Metres = readonly [from: number, to: number];
interface How {
  /** Comes bit by bit between these distances: further away it is whole. */
  beyond?: Metres;
  /** Goes bit by bit between these distances: nearer it is whole. */
  within?: Metres;
  /** Or how much of it there is right now, 0..1, no matter how far away. */
  share?: THREE.IUniform<number>;
  /** Every corner has a distance of its own, not the thing as a whole: for a mesh as big as a block of houses. */
  corners?: boolean;
}

/** A pattern of dots that looks like none. The same in all materials: one thing goes exactly where the other one comes. */
export const DOTS = 'fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))))';

function change(material: THREE.Material, { beyond, within, share, corners }: How) {
  const before = material.onBeforeCompile,
    key = material.customProgramCacheKey(),
    part = (m: Metres | undefined, without: string) =>
      m ? `1.0 - smoothstep(${m[0].toFixed(1)}, ${m[1].toFixed(1)}, away)` : without;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.detailEye = detailEye;
    if (share) shader.uniforms.share = share;
    shader.vertexShader = swap(
      swap(
        shader.vertexShader,
        '#include <common>',
        '#include <common>\nuniform vec3 detailEye;\nvarying vec2 vShown;',
      ),
      '#include <project_vertex>',
      `#include <project_vertex>
      vec4 standsAt = vec4(${corners ? 'transformed' : 'vec3(0.0)'}, 1.0);
      #ifdef USE_INSTANCING
        standsAt = instanceMatrix * standsAt;
      #endif
      float away = distance((modelMatrix * standsAt).xz, detailEye.xz);
      vShown = vec2(${part(beyond, '0.0')}, ${part(within, '1.0')});
      // Nothing of it is left: do not even begin
      if (vShown.x >= 1.0 || vShown.y <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`,
    );
    shader.fragmentShader = swap(
      swap(
        shader.fragmentShader,
        '#include <common>',
        `#include <common>\nvarying vec2 vShown;${share ? '\nuniform float share;' : ''}`,
      ),
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
      float speckle = ${DOTS};
      if (speckle < vShown.x || speckle >= ${share ? 'share' : 'vShown.y'}) discard;`,
    );
  };
  const name = `${key}-dissolve-${beyond}-${within}-${!!share}-${!!corners}`;
  material.customProgramCacheKey = () => name;
  return material;
}

/**
 * A copy of a material for something that must not pop in and out: it dissolves into dots over a stretch of the way. Where two versions
 * of a thing take turns, `within` of the near one and `beyond` of the far one have the same numbers, and together they have no hole.
 */
export function dissolve<T extends THREE.Material>(material: T, how: How): T {
  const copy = material.clone() as T;
  // `clone` leaves the switches and the changes of the shader behind.
  if (material.defines) copy.defines = { ...material.defines };
  copy.onBeforeCompile = material.onBeforeCompile;
  copy.customProgramCacheKey = material.customProgramCacheKey;
  return change(copy, how) as T;
}
/** The shadow of such a thing goes in the same way. */
export const dissolveShadow = (how: How) =>
  change(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), how) as THREE.MeshDepthMaterial;
