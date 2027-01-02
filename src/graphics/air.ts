import * as THREE from 'three';
import type { Daylight } from './daylight';
import { connectMaterials, EVERYWHERE, swap } from './shaders';

const AIR = {
  /** Direction of the sun, and the tint of the haze away from it and towards it. */
  airSun: { value: new THREE.Vector3(0, 1, 0) },
  airCool: { value: new THREE.Color() },
  airWarm: { value: new THREE.Color() },
  airMist: { value: 0 },
  /** Height of the low ground here, on which the mist lies. */
  airFloor: { value: 0 },
  /** How far the wind has carried the mist, in metres. */
  airWind: { value: new THREE.Vector2() },
  /** The same for the clouds, which are faster up there. */
  cloudWind: { value: new THREE.Vector2() },
  /** How dark the shadow of a cloud is. None at night. */
  airClouds: { value: 0 },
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
  AIR.airClouds.value = 0.42 * Math.max(0, Math.min(1, (light.daylight - 0.35) / 0.5)) * (1 - light.weather.clouds);
}
/** The wind blows, and the mist finds the low ground where the camera is: `floor` is the height below it. */
export function moveAir(time: number, floor: number, dt: number) {
  AIR.airWind.value.set(time * 3.4, time * 1.5);
  AIR.cloudWind.value.set(time * 5.5, time * 2.4);
  // High on a mountain one stands above the mist.
  const low = Math.min(Math.max(floor, -0.5), 34);
  AIR.airFloor.value += (low - AIR.airFloor.value) * (dt > 0 ? Math.min(1, dt * 0.7) : 1);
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
    `varying vec3 vAir;\nuniform float airMist;\nuniform float airFloor;\nuniform vec2 airWind;\n${HAZE_GLOW}`,
  );
  chunk.fog_fragment = `
  #ifdef USE_FOG
    float airLength = length(vAir);
    vec3 airLook = (vec4(vAir / airLength, 0.0) * viewMatrix).xyz;
    // Thin air near by, and a wall of haze where the world ends
    float air = max(0.42 * (1.0 - exp(-airLength * 0.0028)), smoothstep(fogNear, fogFar, airLength));
    if (airMist > 0.002) {
      float airHeight = max(cameraPosition.y + airLook.y * airLength - airFloor, 0.0);
      // Mist lies in banks that the wind pushes along. Seen where the look has gone into it, not on the thing behind it.
      vec2 bank = (cameraPosition.xz + airLook.xz * min(airLength, 110.0) * 0.7 - airWind * 0.5) * 0.021;
      float banks = 0.72 + 0.5 * sin(bank.x + 1.6 * sin(bank.y * 0.8)) * sin(bank.y * 1.1 + 1.2 * sin(bank.x * 0.6 + 2.0));
      air = max(air, airMist * banks * exp(-airHeight * 0.11) * (1.0 - exp(-airLength * 0.013)));
    }
    gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeGlow(fogColor, airLook), air);
  #endif`;
  // Shadows of clouds wander over the land.
  chunk.lights_pars_begin += `
  uniform vec2 cloudWind;
  uniform float airClouds;
  float cloudShadow(vec2 spot){
    vec2 q = (spot - cloudWind) * 0.0085;
    float cloud = sin(q.x + 1.7 * sin(q.y * 0.7 + 1.0)) * sin(q.y * 1.15 + 1.4 * sin(q.x * 0.55 + 2.0)) + 0.22 * sin(q.x * 3.1 + 2.0 * sin(q.y * 2.3));
    return 1.0 - airClouds * smoothstep(0.12, 0.55, cloud);
  }`;
  chunk.lights_fragment_end += `
  #if defined( RE_Direct )
    if (airClouds > 0.0) {
      float cloudy = cloudShadow(((vec4(geometryPosition, 1.0) - viewMatrix[3]) * viewMatrix).xz);
      reflectedLight.directDiffuse *= cloudy;
      reflectedLight.directSpecular *= cloudy;
    }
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
