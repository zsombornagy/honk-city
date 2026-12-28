import * as THREE from 'three';
import { HAZE, HAZE_GLOW, SUN } from './air';
import { noiseTexture } from './shaders';

const SKY = `
uniform sampler2D noise;
uniform vec3 sun;
uniform vec3 hazeColor;
varying vec3 p;
${HAZE_GLOW}
float puffs(vec2 q){
  return texture2D(noise, q).r * 0.6 + texture2D(noise, q * 2.3 + 0.3).g * 0.28 + texture2D(noise, q * 3.7 + 0.7).b * 0.12
    + (texture2D(noise, q * 5.1).a - 0.5) * 0.08;
}
vec3 skyAt(vec3 d){
  vec3 haze = hazeGlow(hazeColor, d);
  float y = max(d.y, 0.0), toSun = max(dot(d, sun), 0.0);
  vec3 c = mix(vec3(0.33, 0.62, 0.9), vec3(0.06, 0.235, 0.66), pow(y, 0.62));
  c = mix(c, haze, exp(-y * 9.0));
  c += vec3(1.0, 0.85, 0.6) * (pow(toSun, 5.0) * 0.16 + pow(toSun, 60.0) * 0.5);

  // Thin veils high up
  vec2 high = d.xz / (y + 0.25);
  float veil = texture2D(noise, high * vec2(0.05, 0.16) + 0.4).g * texture2D(noise, high * vec2(0.13, 0.5)).b;
  c = mix(c, vec3(0.95), smoothstep(0.25, 0.75, veil) * 0.38 * smoothstep(0.08, 0.4, y));

  // Heaps with a bright side towards the sun and a grey belly
  vec2 low = d.xz / (y + 0.2) * 0.042 + vec2(0.31, 0.62);
  float edge = 0.53, body = puffs(low), thick = smoothstep(edge, edge + 0.075, body);
  float lit = clamp((body - puffs(low + sun.xz * 0.014)) * 6.0 + 0.6, 0.0, 1.0);
  vec3 cloud = mix(vec3(0.6, 0.67, 0.78), vec3(1.16, 1.09, 1.0), lit);
  cloud = mix(cloud, vec3(0.72, 0.77, 0.85), smoothstep(edge + 0.09, edge + 0.32, body) * 0.45);
  cloud += vec3(0.5, 0.4, 0.25) * pow(toSun, 8.0) * (1.0 - smoothstep(edge, edge + 0.2, body));
  cloud = mix(cloud, haze, exp(-y * 7.0) * 0.8);
  c = mix(c, cloud, thick * smoothstep(0.02, 0.12, d.y) * 0.96);
  c += vec3(16.0, 13.5, 9.5) * smoothstep(0.9993, 0.9997, toSun) * (1.0 - thick * 0.9);

  // Other islands far away
  float a = atan(d.x, d.z) / 6.2831853;
  for (int i = 0; i < 2; i++) {
    float k = float(i), ridge = texture2D(noise, vec2(a * (2.0 + k), 0.13 + k * 0.4)).r;
    ridge = (ridge - 0.42 - k * 0.04) * (0.17 - k * 0.05) + (texture2D(noise, vec2(a * 9.0, 0.6 + k * 0.2)).g - 0.5) * 0.012;
    vec3 far = mix(haze, vec3(0.2, 0.42, 0.5), 0.3 + k * 0.17);
    c = mix(c, mix(haze, far, smoothstep(0.0, 0.03, d.y)), smoothstep(0.0, 0.0022, ridge - d.y) * step(0.0, d.y));
  }
  return d.y < 0.0 ? haze : c;
}`;

function dome(main: string) {
  return new THREE.Mesh(
    new THREE.SphereGeometry(50, 48, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { noise: { value: noiseTexture() }, sun: { value: SUN }, hazeColor: { value: new THREE.Color(HAZE) } },
      vertexShader: `varying vec3 p;
      void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `${SKY}\nvoid main(){ vec3 d = normalize(p); vec3 c; ${main} gl_FragColor = vec4(c, 1.0); }`,
    }),
  );
}
function discard(mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>) {
  mesh.geometry.dispose();
  mesh.material.dispose();
}

/** The sky behind everything. It is drawn once, into the six sides of a cube, and costs nothing after that. */
export function paintSky(renderer: THREE.WebGLRenderer): THREE.Texture {
  const target = new THREE.WebGLCubeRenderTarget(1024, { type: THREE.HalfFloatType }),
    scene = new THREE.Scene(),
    mesh = dome('c = skyAt(d);'),
    mapping = renderer.toneMapping;
  scene.add(mesh);
  renderer.toneMapping = THREE.NoToneMapping;
  new THREE.CubeCamera(1, 100, target).update(renderer, scene);
  renderer.toneMapping = mapping;
  discard(mesh);
  return target.texture;
}

/** The same sky with rooftops, a street and the sun itself: what paint and glass reflect. */
export function skyReflections(renderer: THREE.WebGLRenderer): THREE.Texture {
  const scene = new THREE.Scene(),
    mesh = dome(`
      float a = atan(d.x, d.z);
      float roofs = 0.07 + 0.09 * step(0.2, sin(a * 9.0)) + 0.06 * step(0.5, sin(a * 23.0 + 1.0));
      vec3 town = vec3(0.32, 0.29, 0.27) * (0.8 + 0.3 * sin(a * 17.0));
      town *= 0.75 + 0.35 * step(0.0, sin(a * 90.0)) * step(0.0, sin(d.y * 190.0));
      c = d.y > roofs ? skyAt(d) * 1.12 : d.y > 0.0 ? town : vec3(0.2, 0.2, 0.21);
      c += vec3(14.0, 12.5, 10.0) * smoothstep(0.985, 0.995, dot(d, sun));`);
  scene.add(mesh);
  const pmrem = new THREE.PMREMGenerator(renderer),
    texture = pmrem.fromScene(scene, 0.01).texture;
  pmrem.dispose();
  discard(mesh);
  return texture;
}
