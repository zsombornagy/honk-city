import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERTEX = 'varying vec2 at; void main(){ at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const GLOWS = 4;

function pass(
  uniforms: Record<string, THREE.IUniform>,
  fragmentShader: string,
  extra: THREE.ShaderMaterialParameters = {},
) {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: `varying vec2 at;\n${fragmentShader}`,
    depthTest: false,
    depthWrite: false,
    ...extra,
  });
}
const nothing = () => ({ value: null as THREE.Texture | null });

/**
 * Turns the scene into the picture on the screen, like a photo lab. The scene is drawn with all its brightness
 * first. Then corners and gaps get darker, because less of the sky reaches them; what is brighter than white
 * glows; and at last the colours are fitted to the screen.
 */
export class Picture {
  /** Shade in the corners costs the most, so slow computers do without. */
  shade = true;
  private readonly scene: THREE.WebGLRenderTarget;
  private readonly corners: THREE.WebGLRenderTarget;
  private readonly smooth: THREE.WebGLRenderTarget;
  private readonly glows: THREE.WebGLRenderTarget[];
  private readonly quad = new FullScreenQuad();

  private readonly findCorners = pass(
    {
      depth: nothing(),
      back: { value: new THREE.Matrix4() },
      pixel: { value: new THREE.Vector2() },
      zoom: { value: 1 },
    },
    `uniform sampler2D depth;
    uniform mat4 back;
    uniform vec2 pixel;
    uniform float zoom;
    vec3 spot(vec2 q){
      float far = texture2D(depth, q).r;
      #ifndef USE_REVERSED_DEPTH_BUFFER
        far = far * 2.0 - 1.0;
      #endif
      vec4 p = back * vec4(q * 2.0 - 1.0, far, 1.0);
      return p.xyz / p.w;
    }
    void main(){
      vec3 p = spot(at);
      float away = -p.z;
      if (away > 130.0) { gl_FragColor = vec4(1.0, away, 0.0, 1.0); return; }
      vec3 l = spot(at - vec2(pixel.x, 0.0)), r = spot(at + vec2(pixel.x, 0.0));
      vec3 d = spot(at - vec2(0.0, pixel.y)), u = spot(at + vec2(0.0, pixel.y));
      vec3 dx = abs(l.z - p.z) < abs(r.z - p.z) ? p - l : r - p, dy = abs(d.z - p.z) < abs(u.z - p.z) ? p - d : u - p;
      vec3 n = normalize(cross(dx, dy));
      float reach = 1.1 + away * 0.018, size = min(0.16, reach * zoom / away), dark = 0.0;
      float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
      for (int i = 0; i < 12; i++) {
        float k = (float(i) + 0.5) / 12.0, a = turn + float(i) * 2.399963;
        vec3 v = spot(at + vec2(cos(a) * pixel.x / pixel.y, sin(a)) * size * k) - p;
        float dd = dot(v, v), fade = max(0.0, 1.0 - dd / (reach * reach));
        dark += max(0.0, dot(v, n) - 0.024 - away * 0.0018) / (sqrt(dd) + 0.05) * fade;
      }
      gl_FragColor = vec4(clamp(1.0 - dark / 12.0 * 1.9, 0.0, 1.0), away, 0.0, 1.0);
    }`,
  );
  private readonly smoothCorners = pass(
    { corners: nothing(), pixel: { value: new THREE.Vector2() } },
    `uniform sampler2D corners;
    uniform vec2 pixel;
    void main(){
      vec2 here = texture2D(corners, at).rg;
      float sum = here.r, weight = 1.0;
      for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
        vec2 c = texture2D(corners, at + vec2(x, y) * pixel).rg;
        float w = max(0.0, 1.0 - abs(c.g - here.g) / (0.05 + here.g * 0.03));
        sum += c.r * w;
        weight += w;
      }
      gl_FragColor = vec4(sum / weight, here.g, 0.0, 1.0);
    }`,
  );
  private readonly findLight = pass(
    { from: nothing(), pixel: { value: new THREE.Vector2() }, first: { value: 1 } },
    `uniform sampler2D from;
    uniform vec2 pixel;
    uniform float first;
    vec3 light(vec2 q){
      vec3 c = min(texture2D(from, q).rgb, vec3(12.0));
      float most = max(c.r, max(c.g, c.b));
      return first > 0.5 ? c * smoothstep(0.95, 1.9, most) : c;
    }
    void main(){
      gl_FragColor = vec4((light(at + pixel * vec2(1.0, 1.0)) + light(at + pixel * vec2(-1.0, 1.0))
        + light(at + pixel * vec2(1.0, -1.0)) + light(at + pixel * vec2(-1.0, -1.0))) * 0.25, 1.0);
    }`,
  );
  private readonly spreadLight = pass(
    { from: nothing(), pixel: { value: new THREE.Vector2() } },
    `uniform sampler2D from;
    uniform vec2 pixel;
    void main(){
      vec3 c = texture2D(from, at).rgb * 4.0;
      c += (texture2D(from, at + vec2(pixel.x, 0.0)).rgb + texture2D(from, at - vec2(pixel.x, 0.0)).rgb
        + texture2D(from, at + vec2(0.0, pixel.y)).rgb + texture2D(from, at - vec2(0.0, pixel.y)).rgb) * 2.0;
      c += texture2D(from, at + pixel).rgb + texture2D(from, at - pixel).rgb
        + texture2D(from, at + vec2(pixel.x, -pixel.y)).rgb + texture2D(from, at - vec2(pixel.x, -pixel.y)).rgb;
      gl_FragColor = vec4(c / 16.0 * 0.8, 1.0);
    }`,
    { blending: THREE.AdditiveBlending, transparent: true },
  );
  private readonly develop = pass(
    { scene: nothing(), corners: nothing(), glow: nothing(), shade: { value: 1 } },
    `uniform sampler2D scene;
    uniform sampler2D corners;
    uniform sampler2D glow;
    uniform float shade;
    uniform float airNight;
    void main(){
      vec3 c = texture2D(scene, at).rgb;
      if (shade > 0.5) {
        vec2 corner = texture2D(corners, at).rg;
        float dark = (1.0 - corner.r) * smoothstep(130.0, 60.0, corner.g) * smoothstep(0.4, 2.5, corner.g);
        // Sunlight reaches into corners too, so bright places lose less.
        dark *= mix(1.0, 0.55, smoothstep(0.25, 0.9, dot(c, vec3(0.3, 0.59, 0.11))));
        c *= mix(vec3(1.0), vec3(0.16, 0.17, 0.22), dark);
      }
      c += texture2D(glow, at).rgb * 0.22;
      // Eyes see hardly any colour in moonlight, but all of it under a lamp.
      float dim = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(c, dim * vec3(0.72, 0.92, 1.42), airNight * 0.62 * smoothstep(0.16, 0.02, dim));
      // Like film: a little more contrast and colour, warm light and cool shadows
      float grey = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = max(vec3(0.0), mix(vec3(grey), c, 1.1));
      c *= mix(vec3(0.95, 0.985, 1.06), vec3(1.035, 1.0, 0.955), smoothstep(0.05, 0.75, grey));
      c = mix(c, c * c * (3.0 - 2.0 * min(c, vec3(1.0))), 0.18 * step(c, vec3(1.0)));
      vec2 off = at - 0.5;
      c *= 1.0 - dot(off, off) * 0.32;
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  );

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    // Very old graphics cards cannot store more than white; they only lose the glow.
    const type = renderer.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.scene = new THREE.WebGLRenderTarget(1, 1, {
      type,
      samples: 4,
      depthTexture: new THREE.DepthTexture(
        1,
        1,
        // Depth that is counted backwards needs numbers that are finest near zero.
        renderer.capabilities.reversedDepthBuffer ? THREE.FloatType : THREE.UnsignedIntType,
      ),
    });
    const small = { type, depthBuffer: false };
    this.corners = new THREE.WebGLRenderTarget(1, 1, small);
    this.smooth = new THREE.WebGLRenderTarget(1, 1, small);
    this.glows = Array.from({ length: GLOWS }, () => new THREE.WebGLRenderTarget(1, 1, small));
    // One picture is several passes; the numbers for the tools count all of them.
    renderer.info.autoReset = false;
  }

  /** In real pixels. */
  resize(width: number, height: number) {
    const part = (n: number) => [Math.max(1, Math.ceil(width / n)), Math.max(1, Math.ceil(height / n))] as const;
    this.scene.setSize(...part(1));
    this.corners.setSize(...part(2));
    this.smooth.setSize(...part(2));
    this.glows.forEach((g, i) => g.setSize(...part(4 << i)));
  }

  /** Begins with the shaders of some things that will be in the scene later. */
  learn(things: readonly THREE.Object3D[], camera: THREE.Camera, scene: THREE.Scene) {
    this.renderer.setRenderTarget(this.scene);
    for (const thing of things) this.renderer.compile(thing, camera, scene);
    this.renderer.setRenderTarget(null);
  }
  /** Shaders are made for the place they draw to: prepare them for this one. */
  async prepare(scene: THREE.Scene, camera: THREE.Camera) {
    this.renderer.setRenderTarget(this.scene);
    const ready = this.renderer.compileAsync(scene, camera);
    this.renderer.setRenderTarget(null);
    await ready;
  }

  private run(material: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.quad.material = material;
    this.renderer.setRenderTarget(to);
    this.quad.render(this.renderer);
  }

  draw(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    const { renderer, glows } = this;
    renderer.info.reset();
    renderer.setRenderTarget(this.scene);
    renderer.render(scene, camera);
    const clear = renderer.autoClear;
    renderer.autoClear = false;
    if (this.shade) {
      const u = this.findCorners.uniforms;
      u.depth.value = this.scene.depthTexture;
      u.back.value = camera.projectionMatrixInverse;
      u.pixel.value.set(1 / this.corners.width, 1 / this.corners.height);
      u.zoom.value = camera.projectionMatrix.elements[5] / 2;
      this.run(this.findCorners, this.corners);
      this.smoothCorners.uniforms.corners.value = this.corners.texture;
      this.smoothCorners.uniforms.pixel.value.copy(u.pixel.value);
      this.run(this.smoothCorners, this.smooth);
    }
    // Smaller and smaller pictures of the light, then added up again from the smallest
    let from = this.scene;
    glows.forEach((to, i) => {
      const u = this.findLight.uniforms;
      u.from.value = from.texture;
      u.first.value = i === 0 ? 1 : 0;
      u.pixel.value.set(1 / from.width, 1 / from.height);
      this.run(this.findLight, to);
      from = to;
    });
    for (let i = GLOWS - 1; i > 0; i--) {
      const u = this.spreadLight.uniforms;
      u.from.value = glows[i].texture;
      u.pixel.value.set(1 / glows[i].width, 1 / glows[i].height);
      this.run(this.spreadLight, glows[i - 1]);
    }
    const u = this.develop.uniforms;
    u.scene.value = this.scene.texture;
    u.corners.value = this.smooth.texture;
    u.glow.value = glows[0].texture;
    u.shade.value = this.shade ? 1 : 0;
    this.run(this.develop, null);
    renderer.autoClear = clear;
  }
}
