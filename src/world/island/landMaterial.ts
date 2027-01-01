import * as THREE from 'three';
import { detailEye } from '../../graphics/dissolve';
import { addWorldPosition, noiseTexture, patch, swap } from '../../graphics/shaders';
import { surface, TILE, TURF } from '../../graphics/textures';
import { SHELL, SNOW_LINE } from '../plan';

/**
 * A place without ground: the mouth of a tunnel. The middle of the road at its near end, the way in, half its width, and its length. `bend` and `rise`
 * say how far the tunnel goes to the side with the square of the way, and up with the way. A straight box left holes beside the roof, and one saw the sky in the meadow.
 */
export interface Hole {
  x: number;
  y: number;
  z: number;
  dx: number;
  dz: number;
  half: number;
  long: number;
  bend: number;
  rise: number;
}
/** Between these distances the fine ground takes the shape of the rough one, so that nobody sees them change places. */
const MELTS = [235, 325] as const;
const MOST_HOLES = 2;

/**
 * The ground of the big island. One material for everything: what grows or lies at a place follows from its height,
 * from how steep it is, and from `kinds` in the corners: desert, forest, town, farmland.
 */
export function makeLandMaterial(holes: readonly Hole[]): THREE.MeshStandardMaterial {
  const grass = surface('grass'),
    sand = surface('sand');
  const material = new THREE.MeshStandardMaterial({
    map: grass.map,
    roughness: 1,
    metalness: 0,
    shadowSide: THREE.FrontSide,
  });
  const mouths = Array.from({ length: MOST_HOLES }, (_, i) => holes[i]);
  return patch(material, 'land', (shader) => {
    addWorldPosition(shader);
    Object.assign(shader.uniforms, {
      detailEye,
      noise: { value: noiseTexture() },
      grassBumps: { value: grass.normalMap },
      sandMap: { value: sand.map },
      sandBumps: { value: sand.normalMap },
      holeAt: { value: mouths.map((h) => new THREE.Vector4(h?.x ?? 1e6, h?.y ?? 0, h?.z ?? 1e6, h?.half ?? 0)) },
      holeWay: { value: mouths.map((h) => new THREE.Vector3(h?.dx ?? 0, h?.dz ?? 1, h?.long ?? 0)) },
      holeBend: { value: mouths.map((h) => new THREE.Vector2(h?.bend ?? 0, h?.rise ?? 0)) },
    });
    shader.vertexShader = swap(
      swap(
        swap(
          shader.vertexShader,
          '#include <common>',
          '#include <common>\nattribute vec4 kinds;\nattribute vec4 melted;\nuniform vec3 detailEye;\nvarying vec4 vKinds;',
        ),
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        // The rough ground does not have \`melted\`, and then its last number is 1.
        float melts = melted.w > 0.5 ? 0.0 : smoothstep(${MELTS[0].toFixed(1)}, ${MELTS[1].toFixed(1)}, distance(position.xz, detailEye.xz));
        objectNormal = normalize(mix(objectNormal, vec3(melted.x, sqrt(max(0.0, 1.0 - dot(melted.xz, melted.xz))), melted.z), melts));`,
      ),
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvKinds = kinds;\ntransformed.y = mix(transformed.y, melted.y, melts);',
    );
    let f = swap(
      shader.fragmentShader,
      '#include <common>',
      `#include <common>
      uniform sampler2D noise;
      uniform sampler2D grassBumps;
      uniform sampler2D sandMap;
      uniform sampler2D sandBumps;
      uniform vec4 holeAt[${MOST_HOLES}];
      uniform vec3 holeWay[${MOST_HOLES}];
      uniform vec2 holeBend[${MOST_HOLES}];
      varying vec4 vKinds;
      float cracks(vec3 p, vec3 n){
        vec3 w = abs(n); w /= w.x + w.y + w.z;
        return texture2D(noise, p.zy * vec2(0.05, 0.075)).b * w.x + texture2D(noise, p.xz * 0.05).b * w.y
          + texture2D(noise, p.xy * vec2(0.05, 0.075)).b * w.z;
      }`,
    );
    f = swap(
      f,
      '#include <map_fragment>',
      `for (int i = 0; i < ${MOST_HOLES}; i++) {
        vec2 off = vWorld.xz - holeAt[i].xz;
        float into = dot(off, holeWay[i].xy);
        float across = off.x * holeWay[i].y - off.y * holeWay[i].x - holeBend[i].x * into * into;
        // Only what is below the round roof. It has corners, so a little less than round.
        float roof = ${SHELL.walls.toFixed(2)} + ${(SHELL.up - 0.1).toFixed(2)} * sqrt(max(0.0, 1.0 - across * across / ${(SHELL.half ** 2).toFixed(2)}));
        if (into > 0.0 && into < holeWay[i].z && abs(across) < holeAt[i].w && vWorld.y < holeAt[i].y + holeBend[i].y * into + roof) discard;
      }
      vec2 landUv = vWorld.xz / ${TILE.toFixed(1)};
      vec3 up = normalize(vFacing);
      vec4 broad = texture2D(noise, vWorld.xz * 0.0031), patches = texture2D(noise, vWorld.xz * 0.011),
        small = texture2D(noise, vWorld.xz * 0.05);
      float away = distance(vWorld, cameraPosition), high = vWorld.y + (patches.g - 0.5) * 16.0;
      vec3 blades = texture2D(map, landUv).rgb;

      // Meadow, the same as in the city; drier up in the mountains, dark under trees
      vec3 meadow = mix(vec3(0.227, 0.407, 0.107), vec3(0.33, 0.38, 0.13), smoothstep(45.0, 130.0, high));
      meadow = mix(meadow, vec3(0.17, 0.23, 0.075), vKinds.y * 0.75);
      ${TURF}
      vec3 ground = blades * meadow * turf;

      // Beach and desert
      float beach = smoothstep(2.1, 1.2, vWorld.y + (small.g - 0.5) * 1.3);
      float desert = smoothstep(0.35, 0.65, vKinds.x + (patches.g - 0.5) * 0.5 + (small.g - 0.5) * 0.25);
      float sandy = max(beach, desert);
      vec3 grain = texture2D(sandMap, landUv).rgb;
      vec3 dunes = mix(vec3(0.85, 0.69, 0.37), mix(vec3(0.72, 0.4, 0.17), vec3(0.8, 0.52, 0.25), broad.r), desert);
      dunes *= mix(1.0, 0.62, smoothstep(0.1, -0.7, vWorld.y) * (1.0 - desert));
      ground = mix(ground, grain * dunes * (0.86 + 0.24 * patches.r), sandy);

      // Rock where it is steep: grey in the mountains, in red layers in the desert
      float crack = cracks(vWorld, up), steep = 1.0 - up.y;
      // The same cracks come again every 20 m. Something much bigger lies over them, or a whole mountain looks like wallpaper.
      vec4 cliff = texture2D(noise, vec2(vWorld.x - vWorld.z, vWorld.y * 1.6) * 0.0083);
      // At the foot of a table mountain one corner of the ground is steep and the next one is not: without \`small\` the sand climbs up in clean triangles.
      // Only there: on flat sand it would paint red spots.
      float stony = smoothstep(0.17, 0.27, steep + (crack - 0.5) * 0.2 + (patches.b - 0.5) * 0.1 + smoothstep(70.0, 190.0, high) * 0.07
        + ((small.r - 0.5) * 0.22 + (cliff.b - 0.5) * 0.3 + 0.1) * desert * smoothstep(0.03, 0.12, steep));
      vec3 grey = mix(vec3(0.17, 0.16, 0.15), vec3(0.4, 0.375, 0.34), clamp(crack * 0.75 + cliff.r * 0.7 - 0.22, 0.0, 1.0)) * (0.62 + 0.5 * cliff.g + 0.26 * patches.r);
      // Old beds of stone, a little tilted: some are darker, and they go through a whole mountainside.
      float bed = texture2D(noise, vec2((vWorld.y + vWorld.x * 0.11 - vWorld.z * 0.07) * 0.0125 + patches.r * 0.02, 0.61)).b;
      grey *= mix(0.74, 1.16, smoothstep(0.36, 0.64, bed + (crack - 0.5) * 0.3));
      float layer = texture2D(noise, vec2(vWorld.y * 0.021 + patches.r * 0.03, 0.37)).b + (crack - 0.5) * 0.35;
      vec3 red = mix(vec3(0.38, 0.135, 0.06), vec3(0.74, 0.39, 0.19), smoothstep(0.3, 0.7, layer)) * (0.6 + 0.44 * crack + 0.36 * cliff.g);
      ground = mix(ground, mix(grey, red, desert), stony);

      // Snow lies on top, not on walls
      float snow = smoothstep(${(SNOW_LINE - 14).toFixed(1)}, ${(SNOW_LINE + 8).toFixed(1)}, high) * smoothstep(0.42, 0.26, steep + (crack - 0.5) * 0.25);
      ground = mix(ground, vec3(0.8, 0.85, 0.92) * (0.93 + 0.1 * small.b), snow);
      diffuseColor.rgb *= ground;`,
    );
    f = swap(
      f,
      '#include <normal_fragment_maps>',
      `vec3 bumps = mix(texture2D(grassBumps, landUv).xyz, texture2D(sandBumps, landUv).xyz, max(sandy, snow)) * 2.0 - 1.0;
      float near = exp(-away * 0.012);
      vec3 tilt = vec3(bumps.x, 0.0, -bumps.y) * (1.0 - stony) * (1.0 - 0.6 * snow) * near;
      if (stony > 0.01) {
        float e = 0.35 + away * 0.004;
        vec3 slope = vec3(cracks(vWorld + vec3(e, 0.0, 0.0), up), cracks(vWorld + vec3(0.0, e, 0.0), up), cracks(vWorld + vec3(0.0, 0.0, e), up)) - crack;
        tilt -= (slope - up * dot(slope, up)) / e * stony * (1.0 - snow) * 1.6;
      }
      normal = normalize((viewMatrix * vec4(normalize(up + tilt), 0.0)).xyz);`,
    );
    f = swap(f, '#include <roughnessmap_fragment>', 'float roughnessFactor = mix(1.0, 0.62, snow);');
    shader.fragmentShader = f;
  });
}
