import * as THREE from 'three';
import { canvasTexture } from '../graphics/batch';
import { dimAtNight } from '../graphics/lamplight';
import { addWorldPosition, noiseTexture, patch, swap } from '../graphics/shaders';
import { ISLAND_CORNER, ISLAND_HALF } from './plan';

const clock = { value: 0 };
/** Lets all water move. */
export const moveWater = (time: number) => {
  clock.value = time;
};

/** Water with waves; the sea also gets lighter and foams where it meets the beach. */
export function makeWater(kind: 'sea' | 'pond'): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    color: kind === 'sea' ? 0x1d7fae : 0x2f8f9f,
    roughness: 0.13,
    metalness: 0.05,
    envMapIntensity: 1.5,
  });
  return patch(material, `water-${kind}`, (shader) => {
    addWorldPosition(shader);
    shader.uniforms.clock = clock;
    shader.uniforms.noise = { value: noiseTexture() };
    let f = swap(
      shader.fragmentShader,
      '#include <common>',
      `#include <common>
      uniform float clock;
      uniform sampler2D noise;
      float swell(vec2 q){
        return texture2D(noise, q * 0.021 + clock * vec2(0.004, 0.0025)).g
          + texture2D(noise, q * 0.057 - clock * vec2(0.006, 0.009)).b * 0.45
          + texture2D(noise, q * 0.19 + clock * vec2(0.021, -0.013)).a * 0.16;
      }
      float shore(vec2 q){
        vec2 d = abs(q) - ${(ISLAND_HALF - ISLAND_CORNER).toFixed(1)};
        return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - ${ISLAND_CORNER.toFixed(1)};
      }`,
    );
    f = swap(
      f,
      '#include <color_fragment>',
      kind === 'sea'
        ? `float off = shore(vWorld.xz) + (texture2D(noise, vWorld.xz * 0.012).g - 0.5) * 7.0;
      diffuseColor.rgb = mix(vec3(0.12, 0.55, 0.57), diffuseColor.rgb, smoothstep(4.0, 48.0, off));
      diffuseColor.rgb *= 0.86 + 0.28 * texture2D(noise, vWorld.xz * 0.0031).r;
      float lace = texture2D(noise, vWorld.xz * 0.11 + clock * 0.01).b;
      float wave = fract(off * 0.085 + clock * 0.07);
      float foam = smoothstep(0.86, 1.0, wave) * smoothstep(20.0, 7.0, off) + smoothstep(8.5, 5.5, off);
      foam *= smoothstep(0.38, 0.6, lace + foam * 0.12);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93), clamp(foam, 0.0, 1.0) * 0.85);`
        : `diffuseColor.rgb *= 0.8 + 0.4 * texture2D(noise, vWorld.xz * 0.03).r;`,
    );
    f = swap(
      f,
      '#include <normal_fragment_maps>',
      `float away = distance(vWorld, cameraPosition);
      vec2 step2 = vec2(0.35 + away * 0.004, 0.0);
      float here = swell(vWorld.xz);
      vec2 slope = vec2(swell(vWorld.xz + step2.xy) - here, swell(vWorld.xz + step2.yx) - here) / step2.x;
      slope *= ${kind === 'sea' ? '1.5' : '0.7'} / (1.0 + away * 0.012);
      normal = normalize((viewMatrix * vec4(normalize(vec3(-slope.x, 1.0, -slope.y)), 0.0)).xyz);`,
    );
    shader.fragmentShader = f;
  });
}

/** Round drops of spray. */
export const dropMaterial = (size: number) =>
  patch(
    new THREE.PointsMaterial({
      color: 0xeaf8ff,
      size,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      map: canvasTexture(32, 32, (c) => {
        const g = c.createRadialGradient(16, 16, 2, 16, 16, 15);
        g.addColorStop(0, '#fff');
        g.addColorStop(0.5, 'rgba(255,255,255,.8)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g;
        c.fillRect(0, 0, 32, 32);
      }),
    }),
    'drops',
    dimAtNight,
  );
