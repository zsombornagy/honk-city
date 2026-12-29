import * as THREE from 'three';
import type { Daylight } from './daylight';
import { connectMaterials, EVERYWHERE, swap } from './shaders';

const AIR = {
  /** Direction of the sun, and the tint of the haze away from it and towards it. */
  airSun: { value: new THREE.Vector3(0, 1, 0) },
  airCool: { value: new THREE.Color() },
  airWarm: { value: new THREE.Color() },
  airMist: { value: 0 },
  /** How bright it is outside, for everything that shines by itself a little: leaves, rooms behind windows. */
  airDaylight: { value: 1 },
  /** 0 by day, 1 at night. */
  airNight: { value: 0 },
};
Object.assign(EVERYWHERE, AIR);

export function setAir(light: Daylight) {
  AIR.airSun.value.copy(light.sun);
  AIR.airCool.value.copy(light.colors.cool);
  AIR.airWarm.value.copy(light.colors.warm);
  AIR.airMist.value = light.mist;
  AIR.airDaylight.value = light.daylight;
  AIR.airNight.value = light.night;
}

/** The haze is warm and bright towards the sun. `d` is the direction of the look. The sky uses this too. */
export const HAZE_GLOW = `
uniform vec3 airSun;
uniform vec3 airCool;
uniform vec3 airWarm;
vec3 hazeGlow(vec3 haze, vec3 d){
  float s = max(dot(normalize(vec3(d.x, max(d.y, 0.0), d.z)), normalize(airSun * vec3(1.0, 0.35, 1.0))), 0.0);
  return haze * mix(airCool, airWarm, s * s * s);
}`;

let done = false;
/**
 * Changes what Three.js itself puts into the shader of every material: air that gets thicker with the
 * distance, mist on the ground, and shadows that fade out at the edge of the shadow map instead of ending there.
 */
export function thickenAir() {
  if (done) return;
  done = true;
  connectMaterials();
  const chunk = THREE.ShaderChunk;
  chunk.fog_pars_vertex = swap(chunk.fog_pars_vertex, 'varying float vFogDepth;', 'varying vec3 vAir;');
  chunk.fog_vertex = swap(chunk.fog_vertex, 'vFogDepth = - mvPosition.z;', 'vAir = mvPosition.xyz;');
  chunk.fog_pars_fragment = swap(
    chunk.fog_pars_fragment,
    'varying float vFogDepth;',
    `varying vec3 vAir;\nuniform float airMist;\n${HAZE_GLOW}`,
  );
  chunk.fog_fragment = `
  #ifdef USE_FOG
    float airLength = length(vAir);
    vec3 airLook = (vec4(vAir / airLength, 0.0) * viewMatrix).xyz;
    // Thin air near by, and a wall of haze where the world ends
    float air = max(0.42 * (1.0 - exp(-airLength * 0.0028)), smoothstep(fogNear, fogFar, airLength));
    float airHeight = max(cameraPosition.y + airLook.y * airLength, 0.0);
    air = max(air, airMist * exp(-airHeight * 0.11) * (1.0 - exp(-airLength * 0.011)));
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
