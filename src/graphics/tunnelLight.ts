import * as THREE from 'three';
import { EVERYWHERE, swap } from './shaders';

/** The line of a tunnel is handed to the graphics card as so many points. */
const POINTS = 9;
const TUNNEL = {
  /** x, y, z, and metres from the entrance. */
  tunnelLine: { value: Array.from({ length: POINTS }, () => new THREE.Vector4(1e6, 0, 1e6, 0)) },
  /** 1 while the camera is near enough to see into it. */
  tunnelNear: { value: 0 },
  /** How deep the camera itself is in it, 0 to 1. */
  tunnelEye: { value: 0 },
};
Object.assign(EVERYWHERE, TUNNEL);

export interface TunnelPlace {
  x: number;
  y: number;
  z: number;
  s: number;
}
/** Tells all materials where the tunnel is. `line` may have any number of points. */
export function setTunnel(line: readonly TunnelPlace[]) {
  TUNNEL.tunnelLine.value.forEach((v, i) => {
    // Close together at both ends, where there is a meadow around the tunnel, and far apart in the middle, where there is only rock.
    const t = i / (POINTS - 1),
      p = line[Math.round((t - 0.13 * Math.sin(t * Math.PI * 2)) * (line.length - 1))];
    v.set(p.x, p.y, p.z, p.s - line[0].s);
  });
}
/** Whether one may see into it. */
export const tunnelIsNear = () => TUNNEL.tunnelNear.value > 0;
export function lookIntoTunnel(eye: THREE.Vector3) {
  const line = TUNNEL.tunnelLine.value;
  let near = Infinity,
    deep = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1],
      b = line[i],
      dx = b.x - a.x,
      dz = b.z - a.z,
      t = Math.min(1, Math.max(0, ((eye.x - a.x) * dx + (eye.z - a.z) * dz) / (dx * dx + dz * dz))),
      d = Math.hypot(a.x + dx * t - eye.x, a.z + dz * t - eye.z);
    if (d >= near) continue;
    near = d;
    const s = a.w + (b.w - a.w) * t,
      up = eye.y - (a.y + (b.y - a.y) * t);
    deep = d < 8 && up < 8 && up > -2 ? Math.min(1, Math.max(0, Math.min(s, line[line.length - 1].w - s) / 25)) : 0;
  }
  TUNNEL.tunnelNear.value = near < 450 ? 1 : 0;
  TUNNEL.tunnelEye.value = deep;
}

let done = false;
/** Takes the daylight away inside of the mountain, and puts the lamps under the ceiling. Call it after the lamps. */
export function darkenTunnels(lampEvery: number) {
  if (done) return;
  done = true;
  const chunk = THREE.ShaderChunk;
  chunk.lights_pars_begin += `
  uniform vec4 tunnelLine[${POINTS}];
  uniform float tunnelNear;
  /** How deep in the tunnel a place is (0 outside, 1 far inside), and how many metres from the entrance. */
  vec2 inTunnel(vec3 spot){
    float best = 1e6, along = 0.0, up = 0.0;
    for (int i = 1; i < ${POINTS}; i++) {
      vec4 a = tunnelLine[i - 1], b = tunnelLine[i];
      vec2 d = b.xz - a.xz;
      float t = clamp(dot(spot.xz - a.xz, d) / dot(d, d), 0.0, 1.0), far = distance(spot.xz, a.xz + d * t);
      if (far < best) { best = far; along = mix(a.w, b.w, t); up = spot.y - mix(a.y, b.y, t); }
    }
    // As round as the ceiling. A box would also make the meadow beside the roof dark. Further in, the few points of the line cut the bends, and
    // there is only rock around.
    float loose = clamp(min(along, tunnelLine[${POINTS - 1}].w - along) * 0.012, 0.0, 2.0);
    float ceiling = 3.55 + 4.2 * sqrt(max(0.0, 1.0 - best * best / 43.6)) + loose;
    if (best > 6.9 + loose || up > ceiling || up < -1.5) return vec2(0.0);
    return vec2(smoothstep(-4.0, 34.0, min(along, tunnelLine[${POINTS - 1}].w - along)), along);
  }`;
  chunk.lights_fragment_end += `
  #if defined( RE_IndirectDiffuse )
    if (tunnelNear > 0.0) {
      vec3 tunnelSpot = ((vec4(geometryPosition, 1.0) - viewMatrix[3]) * viewMatrix).xyz;
      vec2 deep = inTunnel(tunnelSpot);
      if (deep.x > 0.0) {
        float day = 1.0 - deep.x, lamp = 0.45 + 0.55 * pow(0.5 + 0.5 * cos(deep.y * ${((Math.PI * 2) / lampEvery).toFixed(5)}), 2.0);
        // It takes the sun away, and not the light of the cars.
        reflectedLight.directDiffuse = (reflectedLight.directDiffuse - lampShine) * day + lampShine;
        reflectedLight.directSpecular = (reflectedLight.directSpecular - lampGloss) * day + lampGloss;
        reflectedLight.indirectDiffuse *= day;
        reflectedLight.indirectSpecular *= mix(0.12, 1.0, day);
        reflectedLight.indirectDiffuse += material.diffuseColor * vec3(0.56, 0.42, 0.27) * lamp * deep.x;
      }
    }
  #endif`;
  // The haze of a wide view does not fill a tunnel.
  chunk.fog_pars_fragment += '\nuniform float tunnelEye;\n';
  chunk.fog_fragment = swap(
    swap(chunk.fog_fragment, 'if (airMist > 0.002) {', 'air *= 1.0 - 0.75 * tunnelEye;\n    if (airMist > 0.002) {'),
    'air = max(air, airMist',
    'air = max(air, (1.0 - tunnelEye) * airMist',
  );
}
