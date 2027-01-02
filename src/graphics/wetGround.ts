import * as THREE from 'three';
import { MOUNTAINS, type Weather } from '../core/weather';
import { EVERYWHERE, swap } from './shaders';

const GROUND = {
  /** Water on everything that looks up, and how hard it rains on it. */
  groundWet: { value: 0 },
  groundRain: { value: 0 },
  groundTime: { value: 0 },
  /** Ice down in the valleys, and up in the mountains. */
  groundIce: { value: new THREE.Vector2() },
};
Object.assign(EVERYWHERE, GROUND);

export function wetGround({ wet, rain, ice, iceUp }: Weather, time: number) {
  GROUND.groundTime.value = time % 1000;
  GROUND.groundWet.value = wet;
  GROUND.groundRain.value = rain;
  GROUND.groundIce.value.set(ice, iceUp);
}

/** For what has a roof over it, and for water, which cannot get wet and does not freeze here. */
export function staysDry<M extends THREE.Material>(material: M): M {
  material.defines = { ...material.defines, STAYS_DRY: '' };
  return material;
}

let done = false;
/**
 * Water and ice for all materials at once: what looks up gets darker and shines, with puddles here and there, or it gets a white skin. In fine weather it costs one
 * question for each dot of the picture. Call it after the tunnels, because in there it is always dry.
 */
export function addWetGround() {
  if (done) return;
  done = true;
  const chunk = THREE.ShaderChunk;
  chunk.lights_pars_begin += `
  uniform float groundWet;
  uniform float groundRain;
  uniform float groundTime;
  uniform vec2 groundIce;
  /** Where puddles are, from 0 to 1. */
  float puddleAt(vec2 q){
    return smoothstep(0.5, 0.72, 0.5 + 0.5 * sin(q.x * 0.37 + 1.9 * sin(q.y * 0.21 + 1.0)) * sin(q.y * 0.33 + 1.6 * sin(q.x * 0.27)) + 0.1 * sin(q.x * 1.9 + 1.3 * sin(q.y * 1.7)));
  }
  /** Rings of drops: which way the water leans. */
  vec2 ringsAt(vec2 q, float time){
    vec2 cell = floor(q), p = fract(q) - 0.5;
    float luck = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453), t = fract(time * 1.1 + luck);
    p -= (vec2(luck, fract(luck * 7.3)) - 0.5) * 0.4;
    float r = length(p), wave = (r - t * 0.45) * 30.0;
    return abs(wave) < 3.14159 ? p / max(r, 0.01) * sin(wave) * (1.0 - t) : vec2(0.0);
  }`;
  chunk.lights_physical_fragment = swap(
    chunk.lights_physical_fragment,
    'PhysicalMaterial material;',
    `PhysicalMaterial material;
#ifndef STAYS_DRY
  if (groundWet + groundIce.y > 0.003) {
    vec3 facing = (vec4(normal, 0.0) * viewMatrix).xyz, spot = ((vec4(-vViewPosition, 1.0) - viewMatrix[3]) * viewMatrix).xyz;
    float open = smoothstep(0.45, 0.85, facing.y);
    if (tunnelNear > 0.0) open *= 1.0 - inTunnel(spot).x;
    if (open > 0.0) {
      float wet = groundWet * open;
      // Only what is flat keeps water, and what is rough: nobody wants puddles on a car, or ice that slides over it while it drives.
      float rough = smoothstep(0.42, 0.6, roughnessFactor), puddle = puddleAt(spot.xz) * smoothstep(0.97, 0.995, facing.y) * rough * smoothstep(0.35, 0.9, groundWet);
      diffuseColor.rgb *= 1.0 - wet * (0.3 + 0.2 * puddle);
      roughnessFactor = mix(roughnessFactor, mix(min(roughnessFactor, 0.5), 0.07, puddle), wet);
      vec3 level = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
      if (puddle > 0.01) {
        vec2 rings = groundRain > 0.02 && length(vViewPosition) < 32.0 ? ringsAt(spot.xz * 1.7, groundTime) * groundRain * 0.16 : vec2(0.0);
        normal = normalize(mix(normal, level + (viewMatrix * vec4(rings.x, 0.0, rings.y, 0.0)).xyz, puddle * 0.92));
      }
      float ice = mix(groundIce.x, groundIce.y, clamp((spot.y - ${MOUNTAINS[0].toFixed(1)}) / ${(MOUNTAINS[1] - MOUNTAINS[0]).toFixed(1)}, 0.0, 1.0)) * open * rough;
      if (ice > 0.003) {
        float crust = 0.42 + 0.34 * puddleAt(spot.xz * 1.7 + 40.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.72, 0.8), ice * crust);
        roughnessFactor = mix(roughnessFactor, 0.24, ice * 0.8);
      }
    }
  }
#endif`,
  );
}
