import * as THREE from 'three';
import { canvasTexture } from '../graphics/batch';
import { dimAtNight } from '../graphics/lamplight';
import { addWorldPosition, noiseTexture, patch, swap } from '../graphics/shaders';
import { staysDry } from '../graphics/wetGround';
import { coast, HONK_CITY, shore, WORLD } from './plan';

const clock = { value: 0 };
/** Lets all water move. */
export const moveWater = (time: number) => {
  clock.value = time;
};

const CHART = 16;
let chart: THREE.DataTexture | undefined;
/** How far the coast of the big island is, for the foam. */
function coastChart() {
  if (chart) return chart;
  const w = (WORLD.east - WORLD.west) / CHART,
    h = (WORLD.south - WORLD.north) / CHART,
    data = new Uint16Array(w * h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++)
      data[j * w + i] = THREE.DataUtils.toHalfFloat(
        coast(WORLD.west + (i + 0.5) * CHART, WORLD.north + (j + 0.5) * CHART),
      );
  chart = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.HalfFloatType);
  chart.minFilter = chart.magFilter = THREE.LinearFilter;
  chart.needsUpdate = true;
  return chart;
}

const CITY_CHART = { side: 900, dots: 180 };
/** The same for Honk City with all its small bays: the nearer coast needs the finer chart. */
function cityChart() {
  const { side, dots } = CITY_CHART,
    data = new Uint16Array(dots * dots),
    at = (i: number) => ((i + 0.5) / dots - 0.5) * side;
  for (let j = 0; j < dots; j++)
    for (let i = 0; i < dots; i++) data[j * dots + i] = THREE.DataUtils.toHalfFloat(shore(at(i), at(j)));
  const t = new THREE.DataTexture(data, dots, dots, THREE.RedFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Water with waves; the sea also gets lighter and foams where it meets the beach. */
export function makeWater(kind: 'sea' | 'pond' | 'lake' | 'river'): THREE.MeshStandardMaterial {
  const material = staysDry(
    new THREE.MeshStandardMaterial({
      color: { sea: 0x1d7fae, pond: 0x2f8f9f, lake: 0x1f6f86, river: 0x1f6f86 }[kind],
      // The river fades out where it flows into the sea
      transparent: kind === 'river',
      roughness: 0.13,
      metalness: 0.05,
      envMapIntensity: 1.5,
    }),
  );
  return patch(material, `water-${kind}`, (shader) => {
    addWorldPosition(shader);
    shader.uniforms.clock = clock;
    shader.uniforms.noise = { value: noiseTexture() };
    if (kind === 'sea') shader.uniforms.coast = { value: coastChart() };
    if (kind === 'sea') shader.uniforms.cityCoast = { value: cityChart() };
    let f = swap(
      shader.fragmentShader,
      '#include <common>',
      `#include <common>
      uniform float clock;
      uniform sampler2D noise;
      uniform sampler2D coast;
      uniform sampler2D cityCoast;
      float swell(vec2 q){
        return texture2D(noise, q * 0.021 + clock * vec2(0.004, 0.0025)).g
          + texture2D(noise, q * 0.057 - clock * vec2(0.006, 0.009)).b * 0.45
          + texture2D(noise, q * 0.19 + clock * vec2(0.021, -0.013)).a * 0.16;
      }
      float shore(vec2 q){
        float city = texture2D(cityCoast, q / ${CITY_CHART.side.toFixed(1)} + 0.5).r;
        vec2 at = (q - vec2(${WORLD.west.toFixed(1)}, ${WORLD.north.toFixed(1)})) / vec2(${(WORLD.east - WORLD.west).toFixed(1)}, ${(WORLD.south - WORLD.north).toFixed(1)});
        float land = 5.5 - texture2D(coast, at).r;
        return ${HONK_CITY ? 'min(city, land)' : 'land'};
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
      // The sea also lies under the mouth of the river; no waves break there
      foam *= smoothstep(0.38, 0.6, lace + foam * 0.12) * smoothstep(-9.0, 1.0, off);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93), clamp(foam, 0.0, 1.0) * 0.85);`
        : `diffuseColor.rgb *= 0.8 + 0.4 * texture2D(noise, vWorld.xz * 0.03).r;
      ${kind === 'river' ? 'diffuseColor.a = smoothstep(-0.35, 0.9, vWorld.y);' : ''}`,
    );
    f = swap(
      f,
      '#include <normal_fragment_maps>',
      `float away = distance(vWorld, cameraPosition);
      vec2 step2 = vec2(0.35 + away * 0.004, 0.0);
      float here = swell(vWorld.xz);
      vec2 slope = vec2(swell(vWorld.xz + step2.xy) - here, swell(vWorld.xz + step2.yx) - here) / step2.x;
      slope *= ${{ sea: '1.5', pond: '0.7', lake: '0.9', river: '0.9' }[kind]} / (1.0 + away * 0.012);
      normal = normalize((viewMatrix * vec4(normalize(vec3(-slope.x, 1.0, -slope.y)), 0.0)).xyz);`,
    );
    // The sky that everything mirrors has a row of street lamps in it, for cars and windows in a town. On the open sea they were two warm spots that nobody could explain.
    f = swap(
      f,
      '#include <lights_fragment_maps>',
      `#include <lights_fragment_maps>
      // Only its brightness is cut, never its colour, and not before it is dark: the evening sky belongs on the water.
      float shine = max(radiance.r, max(radiance.g, radiance.b));
      radiance *= min(1.0, (mix(0.05, 0.9, smoothstep(0.1, 0.38, airDaylight)) + 40.0 * smoothstep(0.45, 0.8, airDaylight)) / max(shine, 1e-4));`,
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
