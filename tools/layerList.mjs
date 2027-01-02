// The steps of one picture, for tools/layers.mjs. The page of the game reads this file too: everything but the titles runs there.

/** What is drawn, sorted into parts. Every step says which of them it shows. */
const PARTS = {
  ground: 'Ground, roads, water',
  houses: 'Houses',
  green: 'Trees, bushes, grass',
  cars: 'Cars',
  life: 'People and things',
};
const ALL = Object.keys(PARTS);
/** What lights the scene by day. */
const LIGHTS = { sun: true, shadows: true, sky: true, air: true };

export const STEPS = {
  ground: { title: 'The ground', parts: ['ground'] },
  houses: { title: 'and houses', parts: ['ground', 'houses'] },
  green: { title: 'and plants', parts: ['ground', 'houses', 'green'] },
  life: { title: 'and everybody who lives there', parts: ALL },
  wire: { title: 'Only triangles', wire: true, lights: {} },
  colour: { title: 'Only colours', lights: {} },
  sun: { title: 'The sun', lights: { sun: true } },
  shadows: { title: 'and its shadows', lights: { sun: true, shadows: true } },
  sky: { title: 'and the light of the sky', lights: { sun: true, shadows: true, sky: true } },
  air: { title: 'and the air', lights: LIGHTS, lab: 'raw' },
  shadowmap: { title: 'What the sun sees', lab: 'shadowmap' },
  depth: { title: 'How far away everything is', lab: 'depth' },
  corners: { title: 'Where little light gets in', lab: 'corners' },
  glow: { title: 'What is brighter than white', lab: 'glow' },
  done: { title: 'Developed', lab: 'done' },
  night_map: { title: 'All lamps from above', lab: 'lamps' },
  night_done: { title: 'The same street with its lamps', lab: 'done' },
  // The last one: it wipes the map of the lamps.
  night_dark: { title: 'Moonlight only', lab: 'done', lamps: false },
};
/** These need another hour. */
export const NIGHT = Object.keys(STEPS).filter((id) => id.startsWith('night'));

let scene;
/** A corner of the city with something of everything. Nothing moves from now on. */
export function setScene(bench) {
  const { game } = bench;
  bench.play();
  bench.save.stats.pizzas = 1;
  bench.setHour(17.2);
  bench.place(...PLACE);
  bench.run(1.2, () => ({ gas: 0.2 }));
  bench.hideUi();
  bench.clearToasts();
  for (const p of game.jobs.startPoints) p.marker.group.visible = false;
  scene = { stage: game.stage, parts: sortParts(game), even: evenLight(game.stage), hour: 17.2 };
  look(bench);
}
/** Beside the lake: trees on one side, houses with gardens on the other, and towers behind. */
const PLACE = [200, 68.7, -Math.PI / 2, 8];
function look(bench) {
  const { x, z } = bench.car;
  bench.lookFrom([x + 7.5, 3, z + 3.5], [x - 6, 1.9, z - 1], 55);
}

function sortParts({ stage, city, traffic, countryTraffic, player, people, props, nature, effects, loose }) {
  const { island } = city,
    parts = Object.fromEntries(ALL.map((name) => [name, []]));
  parts.cars.push(traffic.group, countryTraffic.group, player.mesh.root);
  parts.life.push(people.group, props.group, nature.group, effects.group, loose.group);
  parts.houses.push(island.settlements.group);
  parts.green.push(island.forest.group, island.meadow.mesh);
  const known = new Set(Object.values(parts).flat());
  for (const o of [...city.group.children, ...island.group.children]) {
    if (o === island.group || known.has(o)) continue;
    const key = o.material?.customProgramCacheKey?.() ?? '';
    if (/^(leaves|grass-field)|bark/.test(key)) parts.green.push(o);
    else if (o.parent === city.group && !/^(water|surface-(grass|sand|markings))/.test(key) && stands(o))
      parts.houses.push(o);
    else parts.ground.push(o);
  }
  // Whatever is switched off already stays so.
  for (const name of ALL) parts[name] = parts[name].filter((o) => o.visible);
  return { ...parts, sky: [stage.sky.mesh] };
}

/** Higher than a kerb. Small things on a wall throw no shadow, and without their house they would hang in the air. */
function stands(mesh) {
  const of = mesh.isInstancedMesh ? mesh : mesh.geometry;
  if (!of) return false;
  of.computeBoundingBox();
  return of.boundingBox.max.y + mesh.position.y > 1;
}

/** Draws one step into the window. */
export function show(bench, id) {
  const {
    parts = ALL,
    lights = LIGHTS,
    wire = false,
    lab = parts === ALL && lights === LIGHTS ? 'done' : 'raw',
    lamps = true,
  } = STEPS[id];
  if (id.startsWith('night') && scene.hour !== 22) {
    scene.hour = 22;
    bench.setHour(22);
    bench.run(1 / 60);
    for (const p of bench.game.jobs.startPoints) p.marker.group.visible = false;
    look(bench);
  }
  const { stage } = scene,
    { sun, heaven, renderer, fog, picture, lamplight } = stage,
    keep = [];
  /** Changes something, and remembers how it was. */
  const set = (thing, key, value) => {
    keep.push([thing, key, thing[key]]);
    thing[key] = value;
  };
  for (const name of ALL) if (!parts.includes(name)) for (const o of scene.parts[name]) set(o, 'visible', false);
  if (!lights.sun) set(sun, 'intensity', 0);
  if (!lights.shadows) set(sun, 'castShadow', false);
  if (!lights.sky) {
    set(stage.scene, 'environmentIntensity', 0);
    // Enough to see the side that the sun does not reach. Without any sun it is so bright that colours are what they are.
    set(heaven, 'intensity', 0);
    if (!lights.sun) stage.scene.add(scene.even);
  }
  if (!lights.air) {
    set(fog, 'near', 1e6);
    set(fog, 'far', 2e6);
    for (const o of scene.parts.sky) set(o, 'visible', false);
  }
  if (!lamps) for (const t of [lamplight.town, lamplight.near]) wipe(renderer, t.target);
  if (wire) stage.scene.traverse((o) => each(o.material, (m) => set(m, 'wireframe', true)));
  picture.draw(stage.scene, stage.camera);
  if (lab !== 'done') develop(stage, lab);
  scene.even.removeFromParent();
  for (const [thing, key, value] of keep.reverse()) thing[key] = value;
}
const each = (material, f) => (Array.isArray(material) ? material.forEach(f) : material && f(material));
/** From everywhere the same. */
function evenLight({ heaven }) {
  const light = heaven.clone();
  light.color.set(0xffffff);
  light.groundColor.set(0xffffff);
  light.intensity = Math.PI;
  return light;
}
function wipe(renderer, target) {
  renderer.setRenderTarget(target);
  renderer.setClearColor(0, 0);
  renderer.clear();
  renderer.setRenderTarget(null);
}

/** Shows something from the middle of the lab instead of its last picture. */
function develop({ picture, renderer, sun, lamplight }, what) {
  const from = {
    raw: [picture.scene.texture, 'c = texture2D(from, at).rgb;\n#define LAST'],
    depth: [picture.corners.texture, 'c = vec3(1.0 - pow(clamp(texture2D(from, at).g / 220.0, 0.0, 1.0), 0.45));'],
    corners: [picture.smooth.texture, 'c = vec3(texture2D(from, at).r);'],
    glow: [picture.glows[0].texture, 'c = texture2D(from, at).rgb * 0.8;\n#define LAST'],
    shadowmap: [sun.shadow.map?.texture, 'c = vec3(texture2D(from, at).r);'],
    lamps: [lamplight.town.target.textures[0], 'c = texture2D(from, at).rgb * 0.5;\n#define LAST'],
  }[what];
  const { constructor: Shader } = picture.develop,
    material = new Shader({
      uniforms: { from: { value: from[0] } },
      vertexShader: picture.develop.vertexShader,
      fragmentShader: `varying vec2 at; uniform sampler2D from;
      void main(){
        vec3 c;
        ${from[1]}
        gl_FragColor = vec4(c, 1.0);
        #ifdef LAST
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        #endif
      }`,
      depthTest: false,
      depthWrite: false,
    });
  const clear = renderer.autoClear;
  renderer.autoClear = false;
  picture.run(material, null);
  renderer.autoClear = clear;
  material.dispose();
}

/**
 * What each step of a picture costs, and what each part of the world adds to it. The clock only stops when the finished picture is really there, and a browser tells that of the last
 * step alone. So no step is timed by itself: it is done twice, and the picture takes so much longer. A part of the world is left out, and the picture is ready so much earlier.
 */
export function measure(rounds = 5) {
  const { stage, parts } = scene,
    { picture, renderer } = stage,
    gl = renderer.getContext(),
    pixel = new Uint8Array(4),
    finish = () => {
      renderer.setRenderTarget(null);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    },
    once = () => {
      finish();
      const start = performance.now();
      picture.draw(stage.scene, stage.camera);
      finish();
      return performance.now() - start;
    },
    often = () => Array.from({ length: rounds }, once).toSorted((a, b) => a - b)[Math.floor(rounds / 2)];
  once();
  const ms = often(),
    { calls, triangles } = renderer.info.render;

  const twice = (thing, key, when = () => true) => {
    const was = thing[key];
    thing[key] = function (...a) {
      was.apply(this, a);
      if (when(...a)) was.apply(this, a);
    };
    const more = often() - ms;
    thing[key] = was;
    return more;
  };
  const step = (...materials) => twice(picture, 'run', (material) => materials.includes(material)),
    steps = {
      'Shadows: the picture of the sun': twice(renderer.shadowMap, 'render'),
      'Dark corners': step(picture.findCorners, picture.smoothCorners),
      Glow: step(picture.findLight, picture.spreadLight),
      Developing: step(picture.develop),
    };

  const without = (name, objects) => {
    for (const o of objects) o.visible = false;
    const less = often(),
      now = renderer.info.render;
    for (const o of objects) o.visible = true;
    return { name, ms: ms - less, calls: calls - now.calls, triangles: triangles - now.triangles };
  };
  return { all: { ms, calls, triangles }, steps, parts: ALL.map((name) => without(PARTS[name], parts[name])) };
}
