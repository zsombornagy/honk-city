import * as THREE from 'three';
import { swap } from './shaders';

/** Where the light comes from: an afternoon, so that shadows are long and one side of a street is lit. */
export const SUN = new THREE.Vector3(74, 80, 47).normalize();
/** What far away things fade into; the sky has the same colour at the horizon. */
export const HAZE = 0xc6dfec;

const SUN_GLSL = `vec3(${SUN.toArray()
  .map((v) => v.toFixed(5))
  .join(', ')})`;
/** The haze is warm and bright towards the sun. `d` is the direction of the look. The sky uses this too. */
export const HAZE_GLOW = `
vec3 hazeGlow(vec3 haze, vec3 d){
  float s = max(dot(normalize(vec3(d.x, max(d.y, 0.0), d.z)), normalize(${SUN_GLSL} * vec3(1.0, 0.35, 1.0))), 0.0);
  return haze * mix(vec3(0.93, 0.98, 1.04), vec3(1.2, 1.08, 0.9), s * s * s);
}`;

let done = false;
/**
 * Changes what Three.js itself puts into the shader of every material: air that gets thicker with the
 * distance, and shadows that fade out at the edge of the shadow map instead of ending there.
 */
export function thickenAir() {
  if (done) return;
  done = true;
  const chunk = THREE.ShaderChunk;
  chunk.fog_pars_vertex = swap(chunk.fog_pars_vertex, 'varying float vFogDepth;', 'varying vec3 vAir;');
  chunk.fog_vertex = swap(chunk.fog_vertex, 'vFogDepth = - mvPosition.z;', 'vAir = mvPosition.xyz;');
  chunk.fog_pars_fragment = swap(
    chunk.fog_pars_fragment,
    'varying float vFogDepth;',
    `varying vec3 vAir;\n${HAZE_GLOW}`,
  );
  chunk.fog_fragment = `
  #ifdef USE_FOG
    float airLength = length(vAir);
    vec3 airLook = (vec4(vAir / airLength, 0.0) * viewMatrix).xyz;
    // Thin air near by, and a wall of haze where the world ends
    float air = max(0.42 * (1.0 - exp(-airLength * 0.0028)), smoothstep(fogNear, fogFar, airLength));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeGlow(fogColor, airLook), air);
  #endif`;
  const mixed = 'return mix( 1.0, shadow, shadowIntensity );';
  chunk.shadowmap_pars_fragment = swap(
    chunk.shadowmap_pars_fragment,
    mixed,
    `vec2 rim = abs(shadowCoord.xy - 0.5);
    shadow = mix(shadow, 1.0, smoothstep(0.42, 0.5, max(rim.x, rim.y)));
    ${mixed}`,
  );
}
