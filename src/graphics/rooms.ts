import * as THREE from 'three';
import { makeRng, pick, type Rng } from '../core/math';
import { addWorldPosition, patch, type Shader, swap } from './shaders';

/**
 * Rooms behind windows. There is no room: the shader follows the look through the pane into a box and paints
 * the wall, floor or ceiling that it would hit. So a window looks deep from everywhere, and costs two triangles.
 */
const CELL = 256;

type Draw = (c: CanvasRenderingContext2D, rng: Rng) => void;
const box = (c: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number) => {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
};
const disc = (c: CanvasRenderingContext2D, color: string, x: number, y: number, r: number, squash = 1) => {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, r, r * squash, 0, 0, 7);
  c.fill();
};
const GOODS = ['#e4573d', '#f2b134', '#4f9e63', '#3f7fc0', '#efe6d2', '#9a5fb0', '#2f9ea8', '#e58aa8'];
function goods(c: CanvasRenderingContext2D, rng: Rng, x: number, floor: number, w: number, tall: number) {
  for (let at = x; at < x + w - 8; ) {
    const gw = 7 + rng() * 15,
      gh = tall * (0.45 + rng() * 0.5),
      color = pick(GOODS, rng);
    if (rng() < 0.25) disc(c, color, at + gw / 2, floor - gw / 2, gw / 2);
    else {
      box(c, color, at, floor - gh, gw, gh);
      box(c, 'rgba(255,255,255,.55)', at + 2, floor - gh * 0.65, gw - 4, gh * 0.25);
    }
    box(c, 'rgba(0,0,0,.18)', at + gw - 2, floor - gh, 2, gh);
    at += gw + 2 + rng() * 5;
  }
}
const lamp = (c: CanvasRenderingContext2D, x: number, y: number) => {
  box(c, '#4a3b30', x - 2, y, 4, 256 - y);
  const glow = c.createRadialGradient(x, y, 4, x, y, 60);
  glow.addColorStop(0, 'rgba(255,226,160,.9)');
  glow.addColorStop(1, 'rgba(255,226,160,0)');
  c.fillStyle = glow;
  c.fillRect(x - 60, y - 60, 120, 120);
  c.fillStyle = '#ffeec2';
  c.beginPath();
  c.moveTo(x - 11, y - 14);
  c.lineTo(x + 11, y - 14);
  c.lineTo(x + 20, y + 12);
  c.lineTo(x - 20, y + 12);
  c.fill();
};
const picture = (c: CanvasRenderingContext2D, rng: Rng, x: number, y: number, w: number, h: number) => {
  box(c, '#5a4030', x, y, w, h);
  box(c, '#f4efe2', x + 4, y + 4, w - 8, h - 8);
  box(c, pick(GOODS, rng), x + 10, y + 10, w - 20, (h - 20) * 0.6);
  box(c, pick(GOODS, rng), x + 10, y + 10 + (h - 20) * 0.6, w - 20, (h - 20) * 0.4);
};
const plant = (c: CanvasRenderingContext2D, rng: Rng, x: number, floor: number, s: number) => {
  box(c, '#b5653f', x - 11 * s, floor - 22 * s, 22 * s, 22 * s);
  for (let i = 0; i < 12; i++)
    disc(
      c,
      pick(['#3f8f4a', '#2f7a3f', '#5aa855'], rng),
      x + (rng() - 0.5) * 40 * s,
      floor - (30 + rng() * 45) * s,
      9 * s,
      1.5,
    );
};
const books = (c: CanvasRenderingContext2D, rng: Rng, x: number, w: number) => {
  box(c, '#6b4a33', x, 70, w, 186);
  for (let r = 0; r < 4; r++) {
    box(c, '#3a2a20', x + 5, 76 + r * 45, w - 10, 38);
    goods(c, rng, x + 6, 114 + r * 45, w - 12, 34);
  }
};
const sofa = (c: CanvasRenderingContext2D, color: string, x: number, w: number) => {
  box(c, color, x, 178, w, 50);
  box(c, color, x - 12, 192, 18, 50);
  box(c, color, x + w - 6, 192, 18, 50);
  box(c, 'rgba(0,0,0,.22)', x, 212, w, 5);
  box(c, 'rgba(255,255,255,.2)', x + 8, 186, w / 2 - 12, 24);
  box(c, 'rgba(255,255,255,.2)', x + w / 2 + 4, 186, w / 2 - 12, 24);
};
const shelves = (c: CanvasRenderingContext2D, rng: Rng, wood: string, rows: number) => {
  box(c, wood, 0, 40, 256, 216);
  const h = 206 / rows;
  for (let r = 0; r < rows; r++) {
    box(c, 'rgba(0,0,0,.45)', 6, 46 + r * h, 244, h - 7);
    goods(c, rng, 9, 46 + r * h + h - 7, 238, h - 14);
  }
  for (const x of [83, 169]) box(c, wood, x, 40, 5, 216);
};

const noticeboard = (c: CanvasRenderingContext2D, rng: Rng, x: number, y: number, w: number, h: number) => {
  box(c, '#8a6a48', x, y, w, h);
  box(c, '#c9a06a', x + 4, y + 4, w - 8, h - 8);
  for (let at = x + 10; at < x + w - 22; at += 24 + rng() * 6) {
    const top = y + 9 + rng() * 8;
    box(c, pick(['#ffffff', '#f7efc9', '#dcecf4'], rng), at, top, 19, h - 34);
    for (let line = 0; line < 3; line++) box(c, 'rgba(0,0,0,.35)', at + 3, top + 6 + line * 7, 13, 2);
  }
};

/** Transparent where nothing is; the wall shows through there in the colour of the room. */
const CELLS: Draw[] = [
  (c, rng) => {
    picture(c, rng, 90, 70, 76, 56);
    sofa(c, '#4f7f9a', 62, 130);
    lamp(c, 224, 120);
  },
  (c, rng) => {
    books(c, rng, 16, 104);
    plant(c, rng, 190, 246, 1.2);
    picture(c, rng, 160, 66, 56, 66);
  },
  (c, rng) => {
    // Kitchen
    box(c, '#e9e4d8', 0, 60, 256, 60);
    box(c, '#d8d2c4', 0, 168, 256, 88);
    box(c, '#6b5844', 0, 160, 256, 10);
    for (const x of [0, 64, 128, 192]) {
      box(c, 'rgba(0,0,0,.25)', x, 60, 2, 60);
      box(c, 'rgba(0,0,0,.25)', x, 170, 2, 86);
    }
    box(c, '#c9d0d6', 196, 70, 56, 186);
    goods(c, rng, 20, 160, 150, 26);
  },
  (c, rng) => {
    box(c, '#8a5a3a', 40, 150, 170, 106);
    box(c, '#f3ede0', 48, 176, 154, 80);
    box(c, pick(GOODS, rng), 48, 200, 154, 56);
    lamp(c, 24, 150);
    picture(c, rng, 100, 60, 60, 46);
  },
  (c, rng) => {
    // Office
    box(c, '#f4f4f0', 40, 56, 130, 70);
    for (let i = 0; i < 4; i++) box(c, pick(GOODS, rng), 52 + i * 28, 74 + rng() * 20, 18, 26);
    box(c, '#8d6b4a', 20, 186, 170, 9);
    box(c, '#20252c', 84, 142, 58, 38);
    box(c, '#7fb6d8', 88, 146, 50, 30);
    plant(c, rng, 222, 250, 1.3);
  },
  (c, rng) => {
    sofa(c, '#b5603f', 24, 120);
    books(c, rng, 176, 70);
    picture(c, rng, 40, 74, 46, 46);
    picture(c, rng, 98, 74, 46, 46);
  },
  (c, rng) => {
    plant(c, rng, 40, 250, 1.6);
    box(c, '#20252c', 96, 110, 110, 64);
    box(c, '#5f8fb0', 101, 115, 100, 54);
    box(c, '#6b4a33', 90, 196, 124, 40);
  },
  (c, rng) => {
    picture(c, rng, 30, 60, 60, 80);
    lamp(c, 128, 130);
    box(c, '#6b4a33', 150, 180, 90, 76);
    goods(c, rng, 154, 180, 82, 24);
  },
  (c, rng) => shelves(c, rng, '#7a5538', 4),
  (c, rng) => shelves(c, rng, '#d8d4ca', 5),
  (c, rng) => {
    shelves(c, rng, '#4a5a60', 3);
    box(c, '#c98f4e', 40, 200, 176, 56);
    box(c, '#8a5a38', 34, 192, 188, 10);
    box(c, '#2a2f36', 104, 168, 34, 24);
  },
  (c, rng) => {
    box(c, '#efe6d2', 0, 40, 256, 216);
    box(c, '#2a2f36', 22, 56, 212, 50);
    for (let i = 0; i < 9; i++) box(c, 'rgba(255,255,255,.8)', 32 + (i % 3) * 68, 64 + Math.floor(i / 3) * 13, 54, 4);
    box(c, '#8a5a38', 0, 176, 256, 80);
    goods(c, rng, 14, 176, 226, 34);
  },
  // Things in the shop window, in front of the room
  (c, rng) => {
    box(c, '#efe8da', 0, 226, 256, 30);
    goods(c, rng, 14, 226, 100, 70);
    box(c, '#efe8da', 150, 190, 80, 66);
    goods(c, rng, 156, 190, 70, 60);
  },
  (c, rng) => {
    box(c, '#6b4a33', 0, 230, 256, 26);
    for (const x of [60, 176]) {
      disc(c, '#e8d6c0', x, 86, 11, 1.25);
      box(c, pick(GOODS, rng), x - 22, 104, 44, 62);
      box(c, pick(GOODS, rng), x - 18, 166, 36, 52);
      box(c, '#777', x - 2, 218, 4, 12);
    }
    plant(c, rng, 118, 230, 0.7);
  },
  (c, rng) => {
    box(c, '#d9c7a8', 0, 214, 256, 42);
    for (let i = 0; i < 5; i++) {
      box(c, '#b9b4aa', 24 + i * 46, 196, 6, 18);
      disc(c, '#f4f1ea', 27 + i * 46, 194, 20, 0.25);
      disc(c, pick(GOODS, rng), 27 + i * 46, 180, 15, 0.8);
    }
  },
  (c, rng) => {
    plant(c, rng, 40, 246, 1.4);
    plant(c, rng, 216, 246, 1.4);
    box(c, '#f5efe0', 90, 150, 76, 84);
    box(c, pick(GOODS, rng), 98, 160, 60, 24);
    box(c, 'rgba(0,0,0,.4)', 100, 194, 56, 5);
    box(c, 'rgba(0,0,0,.4)', 100, 206, 40, 5);
    box(c, '#8a5a38', 0, 238, 256, 18);
  },
  // Where nobody buys anything: a desk with somebody's computer below a board, and chairs to wait on
  (c, rng) => {
    noticeboard(c, rng, 40, 62, 176, 74);
    box(c, '#c9a878', 24, 168, 208, 12);
    box(c, '#eef1f3', 30, 180, 196, 76);
    box(c, '#8fb3c9', 30, 206, 196, 8);
    box(c, '#20252c', 150, 132, 48, 34);
    box(c, '#7fb6d8', 154, 136, 40, 26);
    plant(c, rng, 56, 168, 0.5);
  },
  (c, rng) => {
    box(c, '#5a8fb0', 34, 74, 70, 54);
    box(c, '#f4f7fa', 63, 82, 12, 38);
    box(c, '#f4f7fa', 50, 95, 38, 12);
    noticeboard(c, rng, 130, 66, 96, 66);
    for (const x of [22, 78, 134]) {
      box(c, '#3f7fa0', x, 172, 46, 34);
      box(c, '#356c89', x, 206, 46, 9);
      for (const leg of [4, 38]) box(c, '#8d949a', x + leg, 215, 4, 41);
    }
    plant(c, rng, 220, 254, 1.2);
  },
  (c, rng) => noticeboard(c, rng, 70, 80, 116, 70),
  (c) => {
    // A band of frosted glass, so that people who wait do not feel watched
    box(c, 'rgb(214,228,234)', 0, 150, 256, 62);
    for (const y of [140, 218]) box(c, 'rgb(214,228,234)', 0, y, 256, 5);
  },
];

const ROWS = Math.ceil(CELLS.length / 4);

let atlas: THREE.CanvasTexture | undefined;
function roomPictures() {
  if (atlas) return atlas;
  const canvas = document.createElement('canvas'),
    rng = makeRng(77);
  canvas.width = CELL * 4;
  canvas.height = CELL * ROWS;
  const c = canvas.getContext('2d')!;
  CELLS.forEach((draw, i) => {
    c.save();
    c.translate((i % 4) * CELL, Math.floor(i / 4) * CELL);
    c.beginPath();
    c.rect(0, 0, CELL, CELL);
    c.clip();
    draw(c, rng);
    c.restore();
  });
  atlas = new THREE.CanvasTexture(canvas);
  atlas.colorSpace = THREE.SRGBColorSpace;
  return atlas;
}

/** Metres from the floor to the ceiling, if the window is not higher. */
export const HIGH = { home: 2.7, shop: 3.1 };
/** So many different rooms are possible. */
const SEEDS = 1024;
/** Gives a shader `roomBehind(...)`. It needs `vWorld` and `vFacing`. */
export function addRooms(shader: Shader) {
  shader.uniforms.rooms = { value: roomPictures() };
  shader.fragmentShader = swap(
    shader.fragmentShader,
    'void main() {',
    `uniform sampler2D rooms;
    float chance(vec2 q){ return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
    vec4 roomPicture(float number, vec2 at, float blur){
      vec2 cell = vec2(mod(number, 4.0), ${ROWS - 1}.0 - floor(number / 4.0));
      return textureLod(rooms, (cell + clamp(at, 0.02, 0.98)) / vec2(4.0, ${ROWS}.0), blur);
    }
    // at: metres from the lower left corner of the room. shop: 0 for a home, 1 for a shop. An office is a shop whose seed is 1 or more.
    vec3 roomBehind(vec2 at, vec2 size, float seed, float shop){
      // A graphics card may round the number a little differently for every pixel, and \`chance\` makes a big thing of it: the room would
      // flicker between two looks. One of ${SEEDS} numbers is always the same.
      seed = floor(seed * ${SEEDS}.0 + 0.5) / ${SEEDS}.0;
      float office = step(1.0, seed);
      vec3 n = normalize(vFacing), look = vWorld - cameraPosition;
      float away = length(look), depth = mix(4.0, 5.0, shop);
      vec3 ray = vec3(dot(look, cross(vec3(0.0, 1.0, 0.0), n)), look.y, max(0.02 * away, -dot(look, n))) / away;
      ray.xy += vec2(1e-4);
      vec3 room = vec3(size, depth), from = vec3(at, 0.0);
      vec3 reach = (step(0.0, ray) * room - from) / ray;
      float far = min(reach.x, min(reach.y, reach.z)), blur = clamp(log2(away * 0.09), 0.0, 5.0);
      vec3 hit = from + ray * far;
      float a = chance(vec2(seed, 3.1)), b = chance(vec2(seed, 7.7));
      vec3 wall = mix(mix(vec3(0.72, 0.6, 0.42), vec3(0.42, 0.55, 0.58), step(0.5, a)), vec3(0.75, 0.7, 0.62), b * 0.7);
      vec3 c;
      if (far == reach.z) {
        float number = office > 0.5 ? 16.0 + floor(a * 1.99) : shop > 0.5 ? 8.0 + floor(a * 3.99) : floor(a * 7.99);
        vec4 there = roomPicture(number, hit.xy / size, blur);
        c = mix(wall, there.rgb, there.a);
      } else if (far == reach.x) {
        c = wall * 0.8;
        if (shop > 0.5) {
          vec4 there = roomPicture(office > 0.5 ? 18.0 : 8.0 + floor(b * 1.99), vec2(hit.z / depth, hit.y / size.y), blur);
          c = mix(c, there.rgb * 0.85, there.a);
        }
      } else if (ray.y > 0.0) {
        c = vec3(0.8);
        vec2 spot = abs(fract(hit.xz / vec2(size.x, 2.0)) - 0.5);
        c += vec3(1.6, 1.45, 1.15) * smoothstep(0.16, 0.1, max(spot.x, spot.y)) * shop;
      } else c = mix(vec3(0.34, 0.2, 0.11), vec3(0.45, 0.42, 0.38), shop) * (0.85 + 0.15 * step(0.5, fract(hit.x * 3.0)));
      c *= mix(0.95 - 0.13 * hit.z, 1.0 - 0.06 * hit.z, shop) * (0.72 + 0.28 * smoothstep(0.0, 0.5, min(hit.y, size.y - hit.y)));
      if (shop > 0.5) {
        vec2 front = at + ray.xy / ray.z * 0.55;
        if (front.x > 0.0 && front.x < size.x) {
          vec4 there = roomPicture(office > 0.5 ? 19.0 : 12.0 + floor(b * 3.99), front / size, blur);
          c = mix(c, there.rgb, smoothstep(0.35, 0.65, there.a));
        }
      }
      vec3 byDay = c * mix(0.34 + 0.4 * step(0.72, chance(vec2(seed, 1.3))), 0.85, shop) * airDaylight;
      // In the evening the homes switch on their lamps one by one, each in its own colour. Shops stay bright.
      float on = mix(step(chance(vec2(seed, 5.5)) + 0.001, townAwake), townLamps, shop);
      vec3 bulb = mix(vec3(1.75, 1.08, 0.5), vec3(1.5, 1.25, 0.85), chance(vec2(seed, 9.1)));
      return mix(byDay, c * bulb * mix(0.62 + 0.5 * b, 0.95, shop), on);
    }
    void main() {`,
  );
}
/** After the light is worked out for a pane: it mirrors a little more than Three.js thinks. */
export const PANE_SHINE = 'material.specularColor = material.specularColorBlended = vec3(0.13);';

let panes: THREE.MeshStandardMaterial | undefined;
/** The material for `roomPane`. */
export function roomMaterial(): THREE.MeshStandardMaterial {
  if (panes) return panes;
  panes = new THREE.MeshStandardMaterial({
    color: 0x0b1116,
    roughness: 0.05,
    vertexColors: true,
    envMapIntensity: 1.5,
  });
  panes.defines = { ...panes.defines, USE_UV: '' };
  return patch(panes, 'rooms', (shader) => {
    addWorldPosition(shader);
    addRooms(shader);
    let f = swap(shader.fragmentShader, '#include <color_fragment>', '');
    f = swap(
      f,
      '#include <emissivemap_fragment>',
      `float shop = clamp(vColor.g, 0.0, 1.0);
      totalEmissiveRadiance += roomBehind(vUv, vec2(vColor.b, mix(${HIGH.home}, ${HIGH.shop}, shop) + abs(vColor.g - shop)), vColor.r, shop);`,
    );
    shader.fragmentShader = swap(
      f,
      '#include <lights_physical_fragment>',
      `#include <lights_physical_fragment>\n${PANE_SHINE}`,
    );
  });
}

/** What one sees behind a pane. An office is where nobody buys anything: a desk, a noticeboard, chairs to wait on. */
export type Inside = 'home' | 'shop' | 'office';
/** A window pane, its middle at x and its lower edge at y above the floor of the room behind it. */
export function roomPane(w: number, h: number, x: number, y: number, sill: number, seed: number, inside: Inside) {
  const shop = inside !== 'home',
    g = new THREE.PlaneGeometry(w, h).translate(x, y + h / 2, 0),
    at = g.attributes.position,
    uv = g.attributes.uv,
    room = shop ? w : Math.max(3.2, w + 0.8),
    // Through a window that is higher than the room one would look in above the ceiling, and see nonsense.
    higher = Math.max(0, sill + h + 0.05 - (shop ? HIGH.shop : HIGH.home)),
    data = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) {
    uv.setXY(i, at.getX(i) - x + room / 2, at.getY(i) - y + sill);
    data.set(
      [Math.floor(seed * SEEDS) / SEEDS + (inside === 'office' ? 1 : 0), shop ? 1 + higher : -higher, room],
      i * 3,
    );
  }
  g.setAttribute('color', new THREE.BufferAttribute(data, 3));
  return g;
}
