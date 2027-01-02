import * as THREE from 'three';
import { HAZE_GLOW } from './air';
import type { Daylight } from './daylight';
import { EVERYWHERE, noiseTexture } from './shaders';

const SKY = `
uniform sampler2D noise;
uniform vec3 sun;
uniform vec3 moon;
uniform vec3 skyTop;
uniform vec3 skyLow;
uniform vec3 haze;
uniform vec3 cloudLit;
uniform vec3 cloudDark;
uniform vec3 sunColor;
uniform float stars;
uniform float clock;
uniform float cover;
uniform float murk;
uniform float bow;
varying vec3 p;
${HAZE_GLOW}
float chance(vec3 q){ return fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float puffs(vec2 q){
  return texture2D(noise, q).r * 0.6 + texture2D(noise, q * 2.3 + 0.3).g * 0.28 + texture2D(noise, q * 3.7 + 0.7).b * 0.12
    + (texture2D(noise, q * 5.1).a - 0.5) * 0.08;
}
/** One star in some cells of a grid, in two sizes. */
vec3 starsAt(vec3 d){
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    float size = i == 0 ? 70.0 : 150.0;
    vec3 q = d * size, cell = floor(q);
    float luck = chance(cell + float(i));
    if (luck < (i == 0 ? 0.968 : 0.955)) continue;
    vec3 at = vec3(chance(cell + 1.7), chance(cell + 5.1), chance(cell + 9.3)) * 0.5 + 0.25;
    float shine = smoothstep(i == 0 ? 0.17 : 0.24, 0.0, length(d - normalize(cell + at)) * size);
    float twinkle = 0.72 + 0.28 * sin(clock * (1.5 + 3.0 * luck) + luck * 900.0);
    sum += mix(vec3(0.7, 0.82, 1.0), vec3(1.0, 0.86, 0.7), chance(cell + 3.3)) * shine * twinkle * (i == 0 ? 1.2 + 9.0 * pow(chance(cell + 4.9), 5.0) : 0.4 + 1.6 * chance(cell + 6.1));
  }
  return sum;
}
vec3 skyAt(vec3 d){
  vec3 far = hazeGlow(haze, d);
  float y = max(d.y, 0.0), toSun = max(dot(d, sun), 0.0), toMoon = max(dot(d, moon), 0.0);
  float power = max(sunColor.r, 0.0) * 0.26;
  vec3 c = mix(skyLow, skyTop, pow(y, 0.62));
  c = mix(c, far, exp(-y * 9.0));
  vec3 glow = sunColor / max(sunColor.r, 0.01);
  c += glow * (pow(toSun, 5.0) * 0.16 + pow(toSun, 60.0) * 0.5) * power;
  if (stars > 0.0) {
    // The band of the Milky Way, and the stars
    // (Not with pow: a graphics card may answer anything for the square of a negative number.)
    float beside = dot(d, normalize(vec3(0.5, 0.35, -0.8))) * 3.4, band = exp(-beside * beside);
    c += vec3(0.02, 0.024, 0.045) * band * (0.35 + texture2D(noise, d.xz * 0.6 + d.y).g) * stars;
    c += starsAt(d) * stars * smoothstep(0.03, 0.22, d.y) * (0.75 + band * 0.5);
    vec3 side = normalize(cross(moon, vec3(0.0, 1.0, 0.0))), top = cross(side, moon);
    vec2 face = vec2(dot(d, side), dot(d, top)) / 0.028;
    float disc = smoothstep(1.0, 0.9, length(face)) * step(0.5, toMoon);
    float seas = texture2D(noise, face * 0.09 + 0.2).r * 0.7 + texture2D(noise, face * 0.23).g * 0.3;
    c = mix(c, vec3(1.45, 1.5, 1.6) * (0.4 + 0.65 * smoothstep(0.62, 0.36, seas)), disc * stars);
    c += vec3(0.16, 0.22, 0.36) * (pow(toMoon, 22.0) * 0.16 + pow(toMoon, 400.0) * 0.55) * stars;
  }

  // Thin veils high up
  vec2 high = d.xz / (y + 0.25) + clock * 0.0006;
  float veil = texture2D(noise, high * vec2(0.05, 0.16) + 0.4).g * texture2D(noise, high * vec2(0.13, 0.5)).b;
  c = mix(c, cloudLit * 0.86, smoothstep(0.25, 0.75, veil) * 0.38 * smoothstep(0.08, 0.4, y));

  // Heaps with a bright side towards the light and a grey belly; at the end of the day they burn from below.
  vec2 low = d.xz / (y + 0.2) * 0.042 + vec2(0.31, 0.62) + clock * vec2(0.00011, 0.00005);
  vec2 lightSide = mix(sun.xz, moon.xz, step(0.5, stars));
  float edge = mix(0.53 + 0.05 * stars, 0.12, cover), body = puffs(low), thick = smoothstep(edge, edge + 0.075, body);
  float lit = clamp((body - puffs(low + lightSide * 0.014)) * 6.0 + 0.6, 0.0, 1.0);
  vec3 cloud = mix(cloudDark, cloudLit, lit);
  cloud = mix(cloud, cloudDark * 1.15, smoothstep(edge + 0.09, edge + 0.32, body) * 0.45);
  cloud += glow * vec3(0.5, 0.47, 0.42) * pow(toSun, 8.0) * (1.0 - smoothstep(edge, edge + 0.2, body)) * power;
  cloud += vec3(0.1, 0.13, 0.2) * pow(toMoon, 30.0) * (1.0 - smoothstep(edge, edge + 0.2, body)) * stars;
  cloud = mix(cloud, far, exp(-y * 7.0) * 0.8);
  c = mix(c, cloud, thick * smoothstep(0.02, 0.12, d.y) * 0.96);
  c += glow * vec3(16.0, 15.0, 13.0) * smoothstep(0.9992, 0.9996, toSun) * (1.0 - thick * 0.9) * (1.0 - cover) * (1.0 - murk) * min(1.0, power * 1.2 + 0.1)
    * step(0.001, sunColor.r);

  // Opposite to the sun, as in reality: red outside, blue inside, and a weaker one around it the other way round.
  if (bow > 0.0) {
    float around = acos(clamp(-dot(d, sun), -1.0, 1.0));
    vec3 band = vec3(0.742, 0.728, 0.712), second = vec3(0.885, 0.9, 0.918);
    vec3 first = (around - band) / 0.0095, other = (around - second) / 0.014;
    c += (exp(-first * first) * 0.5 + exp(-other * other) * 0.13) * bow * skyLow * smoothstep(0.0, 0.08, d.y);
  }
  // Other islands far away. Always the sharpest noise: where the angle jumps from one end of the circle to the other,
  // the graphics card would take the most blurred one, and that is a line of dashes in the south.
  float a = atan(d.x, d.z) / 6.2831853;
  for (int i = 0; i < 2; i++) {
    float k = float(i), ridge = textureLod(noise, vec2(a * (2.0 + k), 0.13 + k * 0.4), 0.0).r;
    ridge = (ridge - 0.42 - k * 0.04) * (0.17 - k * 0.05) + (textureLod(noise, vec2(a * 9.0, 0.6 + k * 0.2), 0.0).g - 0.5) * 0.012;
    vec3 land = mix(far, vec3(0.35, 0.57, 0.6) * haze, 0.3 + k * 0.17);
    c = mix(c, mix(far, land, smoothstep(0.0, 0.03, d.y)), smoothstep(0.0, 0.0022, ridge - d.y) * step(0.0, d.y));
  }
  // Fog and heavy rain hide all of that, straight up last.
  c = mix(c, far, murk * exp(-y * y * 2.2));
  return d.y < 0.0 ? far : c;
}`;
/** The same sky with rooftops, a street and the sun itself: what paint and glass reflect. */
const TOWN = `
  float a = atan(d.x, d.z);
  float roofs = 0.07 + 0.09 * step(0.2, sin(a * 9.0)) + 0.06 * step(0.5, sin(a * 23.0 + 1.0));
  vec3 town = vec3(0.32, 0.29, 0.27) * (0.8 + 0.3 * sin(a * 17.0));
  float window = step(0.0, sin(a * 90.0)) * step(0.0, sin(d.y * 190.0));
  town *= (0.75 + 0.35 * window) * daylight;
  vec2 number = floor(vec2(a * 90.0, d.y * 190.0) / 6.2831853);
  town += vec3(1.5, 0.95, 0.45) * window * step(0.6, chance(vec3(number, 1.0))) * lamps * 0.8;
  c = d.y > roofs ? skyAt(d) * 1.12 : d.y > 0.0 ? town : vec3(0.2, 0.2, 0.21) * daylight + vec3(0.05, 0.035, 0.02) * lamps;
  // Street lamps, as a row of small lights
  c += vec3(9.0, 6.0, 2.8) * smoothstep(0.06, 0.03, length(vec2(abs(fract(a * 1.6) - 0.5) * 0.7, d.y - 0.3))) * lamps;
  c += sunColor * vec3(3.6, 4.3, 5.6) * smoothstep(0.985, 0.995, dot(d, sun)) + vec3(1.2, 1.5, 2.0) * smoothstep(0.99, 0.996, dot(d, moon)) * stars;`;

/** Reflections are made again when the clock has moved on by so many hours. */
const REFRESH = 0.11;

/** The sky with sun, moon, stars and clouds, and what it throws onto shiny things. */
export class Sky {
  readonly mesh: THREE.Mesh;
  /** What paint and glass reflect. The same texture all day, with a new content now and then. */
  readonly reflections: THREE.Texture;
  private readonly uniforms: Record<string, THREE.IUniform> = {
    noise: { value: noiseTexture() },
    sun: { value: new THREE.Vector3() },
    moon: { value: new THREE.Vector3() },
    skyTop: { value: new THREE.Color() },
    skyLow: { value: new THREE.Color() },
    haze: { value: new THREE.Color() },
    cloudLit: { value: new THREE.Color() },
    cloudDark: { value: new THREE.Color() },
    sunColor: { value: new THREE.Color() },
    stars: { value: 0 },
    clock: { value: 0 },
    cover: { value: 0 },
    murk: { value: 0 },
    bow: { value: 0 },
    lamps: { value: 0 },
    airSun: EVERYWHERE.airSun,
    airCool: EVERYWHERE.airCool,
    airWarm: EVERYWHERE.airWarm,
    daylight: EVERYWHERE.airDaylight,
  };
  private readonly around = new THREE.Scene();
  private readonly cube = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
  private readonly eye = new THREE.CubeCamera(1, 100, this.cube);
  private readonly blur: THREE.PMREMGenerator;
  private readonly target: ReturnType<THREE.PMREMGenerator['fromCubemap']>;
  private reflected = -99;
  private grey = 0;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    light: Daylight,
  ) {
    // Always as far away as possible and never behind anything: it is drawn last, where nothing else is.
    this.mesh = this.dome(
      'c = skyAt(d);',
      `gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;
      // Behind everything else. Depth that is counted backwards ends at zero.
      #ifdef USE_REVERSED_DEPTH_BUFFER
        gl_Position.z = 0.0;
      #else
        gl_Position.z *= 0.999999;
      #endif
      `,
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 100;
    this.around.add(
      this.dome(
        TOWN,
        'gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
        'uniform float lamps; uniform float daylight;',
      ),
    );
    this.blur = new THREE.PMREMGenerator(renderer);
    this.show(light);
    this.paintCube();
    this.target = this.blur.fromCubemap(this.cube.texture);
    this.reflections = this.target.texture;
    this.reflected = light.hour;
  }

  private dome(main: string, place: string, more = '') {
    return new THREE.Mesh(
      new THREE.SphereGeometry(50, 48, 32),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: this.uniforms,
        vertexShader: `varying vec3 p;\nvoid main(){ p = position; ${place} }`,
        fragmentShader: `${more}\n${SKY}\nvoid main(){ vec3 d = normalize(p); vec3 c; ${main} gl_FragColor = vec4(c, 1.0); }`,
      }),
    );
  }
  private show(light: Daylight, thick = 0) {
    const u = this.uniforms;
    u.sun.value.copy(light.sun);
    u.moon.value.copy(light.moon);
    for (const k of ['skyTop', 'skyLow', 'haze', 'cloudLit', 'cloudDark'] as const) u[k].value.copy(light.colors[k]);
    u.sunColor.value.copy(light.colors.sun);
    u.stars.value = light.stars;
    u.cover.value = light.weather.clouds;
    u.murk.value = Math.max(thick, light.weather.rain * 0.5);
    // Without sun there is none.
    u.bow.value = light.weather.bow * Math.min(1, light.sun.y * 8) * Number(light.sun.y > 0);
    u.lamps.value = light.lamps;
  }
  private paintCube() {
    const { renderer } = this,
      mapping = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    this.eye.update(renderer, this.around);
    renderer.toneMapping = mapping;
  }
  /** `time` moves the clouds and lets the stars twinkle. `thick`: how much fog there is around the camera. */
  update(light: Daylight, time: number, thick = 0) {
    this.uniforms.clock.value = time;
    this.show(light, thick);
    const passed = Math.abs(light.hour - this.reflected);
    const grey = light.weather.clouds + light.weather.fog;
    if (Math.min(passed, 24 - passed) < REFRESH && Math.abs(grey - this.grey) < REFRESH) return;
    this.reflected = light.hour;
    this.grey = grey;
    this.paintCube();
    this.blur.fromCubemap(this.cube.texture, this.target);
  }
}
