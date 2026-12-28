import * as THREE from 'three';
import { makeRng, type Rng } from '../core/math';

/**
 * Surfaces painted in code. Every surface is drawn three times at once: its colour, its height (which
 * becomes a normal map, so light catches bricks and window frames) and its material: how rough and how
 * metallic it is, and where the colour of the house shows through.
 */
export type SurfaceKind =
  'brick' | 'plaster' | 'panel' | 'office' | 'siding' | 'stucco' | 'bricks' | 'tiles' | 'paving' | 'asphalt' | 'grass';
/** One picture covers this many metres. */
export const TILE = 6.4;

interface Look {
  color: string;
  height?: number;
  rough?: number;
  metal?: number;
  tint?: number;
}
type Rect = (x: number, y: number, w: number, h: number, look: Look) => void;
const grey = (v: number) => `rgb(${v},${v},${v})`;

class Painter {
  readonly c: CanvasRenderingContext2D;
  readonly h: CanvasRenderingContext2D;
  readonly m: CanvasRenderingContext2D;
  constructor(readonly size: number) {
    const make = () => {
      const e = document.createElement('canvas');
      e.width = e.height = size;
      return e.getContext('2d', { willReadFrequently: true })!;
    };
    this.c = make();
    this.h = make();
    this.m = make();
  }
  rect: Rect = (x, y, w, h, look) => {
    this.c.fillStyle = look.color;
    this.c.fillRect(x, y, w, h);
    if (look.height !== undefined) {
      this.h.fillStyle = grey(Math.round(look.height * 255));
      this.h.fillRect(x, y, w, h);
    }
    this.m.fillStyle = `rgb(${Math.round((look.tint ?? 0) * 255)},${Math.round((look.rough ?? 0.85) * 255)},${Math.round((look.metal ?? 0) * 255)})`;
    this.m.fillRect(x, y, w, h);
  };
  shade(x: number, y: number, w: number, h: number, alpha: number, down = true) {
    const g = down ? this.c.createLinearGradient(0, y, 0, y + h) : this.c.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, `rgba(0,0,0,${alpha})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    this.c.fillStyle = g;
    this.c.fillRect(x, y, w, h);
  }
  /** Small irregular spots, so that nothing looks printed. */
  noise(rng: Rng, count: number, size: number, alpha: number, height = 0) {
    for (let i = 0; i < count; i++) {
      const x = rng() * this.size,
        y = rng() * this.size,
        r = size * (0.4 + rng()),
        v = rng() < 0.5 ? 0 : 255;
      this.c.fillStyle = `rgba(${v},${v},${v},${alpha * rng()})`;
      this.c.fillRect(x, y, r, r);
      if (height) {
        this.h.fillStyle = `rgba(${v},${v},${v},${height * rng()})`;
        this.h.fillRect(x, y, r, r);
      }
    }
  }

  textures(depth: number): { map: THREE.Texture; normalMap: THREE.Texture; material: THREE.Texture } {
    const n = this.size,
      src = this.h.getImageData(0, 0, n, n).data,
      out = this.h.createImageData(n, n),
      d = out.data;
    const at = (x: number, y: number) => src[(((y + n) % n) * n + ((x + n) % n)) * 4];
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const dx = ((at(x - 1, y) - at(x + 1, y)) / 255) * depth,
          dy = ((at(x, y + 1) - at(x, y - 1)) / 255) * depth,
          l = 1 / Math.hypot(dx, dy, 1),
          i = (y * n + x) * 4;
        d[i] = (dx * l * 0.5 + 0.5) * 255;
        d[i + 1] = (dy * l * 0.5 + 0.5) * 255;
        d[i + 2] = (l * 0.5 + 0.5) * 255;
        d[i + 3] = 255;
      }
    this.h.putImageData(out, 0, 0);
    const tex = (c: CanvasRenderingContext2D, srgb = false) => {
      const t = new THREE.CanvasTexture(c.canvas);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    return { map: tex(this.c, true), normalMap: tex(this.h), material: tex(this.m) };
  }
}

function bricks(p: Painter, rng: Rng, tint = 0.9) {
  p.rect(0, 0, p.size, p.size, { color: '#b9b2a8', height: 0.35, rough: 0.95, tint: 0.35 });
  const h = p.size / 78,
    w = p.size / 26;
  for (let r = 0; r < 78; r++)
    for (let i = -1; i < 26; i++) {
      const v = 185 + rng() * 62,
        warm = rng() * 16;
      p.rect((i + (r % 2) / 2) * w + 1.2, r * h + 1.2, w - 2.4, h - 2.4, {
        color: `rgb(${v},${v - warm},${v - warm})`,
        height: 0.55 + rng() * 0.08,
        rough: 0.8 + rng() * 0.15,
        tint,
      });
    }
}

/** A window with frame, glass, a curtain or blind behind it, and the shadow of the wall above. */
function pane(
  p: Painter,
  rng: Rng,
  x: number,
  y: number,
  w: number,
  h: number,
  frame: string,
  bars: { v: number; h: number[] },
  f = 9,
) {
  p.rect(x - 3, y - 3, w + 6, h + 6, { color: '#3a3733', height: 0.1, tint: 0 });
  p.rect(x, y, w, h, { color: frame, height: 0.36, rough: 0.45 });
  const g = p.c.createLinearGradient(x, y, x + w * 0.4, y + h);
  g.addColorStop(0, '#22384a');
  g.addColorStop(1, '#4b6b80');
  p.rect(x + f, y + f, w - f * 2, h - f * 2, { color: '#30495c', height: 0.22, rough: 0.07, metal: 0.55 });
  p.c.fillStyle = g;
  p.c.fillRect(x + f, y + f, w - f * 2, h - f * 2);
  const kind = rng();
  p.c.fillStyle = rng() < 0.5 ? 'rgba(240,232,214,.75)' : 'rgba(214,200,190,.7)';
  if (kind < 0.35) {
    const cw = (w - f * 2) * 0.24;
    p.c.fillRect(x + f, y + f, cw, h - f * 2);
    p.c.fillRect(x + w - f - cw, y + f, cw, h - f * 2);
  } else if (kind < 0.6) p.c.fillRect(x + f, y + f, w - f * 2, (h - f * 2) * (0.25 + rng() * 0.4));
  p.shade(x + f, y + f, w - f * 2, h * 0.2, 0.55);
  p.shade(x + f, y + f, w * 0.14, h - f * 2, 0.35, false);
  for (let i = 1; i <= bars.v; i++)
    p.rect(x + (w * i) / (bars.v + 1) - f * 0.4, y + f, f * 0.8, h - f * 2, {
      color: frame,
      height: 0.34,
      rough: 0.45,
    });
  for (const b of bars.h)
    p.rect(x + f, y + h * b - f * 0.4, w - f * 2, f * 0.8, { color: frame, height: 0.34, rough: 0.45 });
}

/** Each facade picture shows two floors of two windows, all a little different. */
function bays(size: number, draw: (x: number, y: number, s: number, i: number) => void) {
  const s = size / 2;
  [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ].forEach(([i, j], n) => draw(i * s, j * s, s, n));
}

const DRAW: Record<SurfaceKind, { size: number; depth: number; draw: (p: Painter, rng: Rng) => void }> = {
  brick: {
    size: 1024,
    depth: 2.6,
    draw: (p, rng) => {
      bricks(p, rng);
      bays(p.size, (x, y, s) => {
        const w = s * 0.42,
          h = s * 0.58,
          wx = x + (s - w) / 2,
          wy = y + s * 0.2;
        p.rect(wx - 14, wy - 30, w + 28, 28, { color: '#ddd3c2', height: 0.75, rough: 0.8, tint: 0.15 });
        p.rect(wx + w / 2 - 14, wy - 36, 28, 36, { color: '#e8dfcf', height: 0.85, rough: 0.8, tint: 0.1 });
        pane(p, rng, wx, wy, w, h, '#efece4', { v: 1, h: [0.5] });
        p.rect(wx - 16, wy + h, w + 32, 16, { color: '#ddd3c2', height: 0.9, rough: 0.8, tint: 0.15 });
        p.shade(wx - 16, wy + h + 16, w + 32, 16, 0.4);
      });
      p.noise(rng, 900, 18, 0.05);
    },
  },
  plaster: {
    size: 1024,
    depth: 3,
    draw: (p, rng) => {
      p.rect(0, 0, p.size, p.size, { color: '#f1eee8', height: 0.5, rough: 0.92, tint: 1 });
      p.noise(rng, 5000, 7, 0.045, 0.05);
      bays(p.size, (x, y, s) => {
        const w = s * 0.38,
          h = s * 0.62,
          wx = x + (s - w) / 2,
          wy = y + s * 0.2;
        p.rect(x, y + s - 14, s, 14, { color: '#fbf8f1', height: 0.72, rough: 0.8, tint: 0.35 });
        p.shade(x, y, s, 14, 0.25);
        p.rect(wx - 20, wy - 18, w + 40, h + 28, { color: '#fdfaf3', height: 0.7, rough: 0.8, tint: 0.2 });
        p.rect(wx - 30, wy - 36, w + 60, 20, { color: '#fdfaf3', height: 0.9, rough: 0.8, tint: 0.2 });
        p.shade(wx - 30, wy - 16, w + 60, 12, 0.35);
        pane(p, rng, wx, wy, w, h, '#f7f5ee', { v: 1, h: [0.3] });
        p.rect(wx - 28, wy + h + 4, w + 56, 13, { color: '#fdfaf3', height: 0.92, rough: 0.8, tint: 0.2 });
        p.shade(wx - 28, wy + h + 17, w + 56, 16, 0.35);
      });
    },
  },
  panel: {
    size: 1024,
    depth: 2.4,
    draw: (p, rng) => {
      p.rect(0, 0, p.size, p.size, { color: '#e9e6e0', height: 0.5, rough: 0.9, tint: 0.9 });
      p.noise(rng, 5000, 5, 0.08, 0.06);
      bays(p.size, (x, y, s) => {
        const w = s * 0.68,
          h = s * 0.46,
          wx = x + (s - w) / 2,
          wy = y + s * 0.22;
        p.rect(x, y, s, 5, { color: '#77736c', height: 0.2 });
        p.rect(x, y, 5, s, { color: '#77736c', height: 0.2 });
        p.rect(wx - 12, wy - 12, w + 24, h + 24, { color: '#f4f1ea', height: 0.62, rough: 0.8, tint: 0.3 });
        pane(p, rng, wx, wy, w, h, '#e9ecee', { v: 2, h: [] });
        p.rect(wx - 10, wy + h + 6, w + 20, 9, { color: '#9da3a8', height: 0.85, rough: 0.4, metal: 0.5 });
        p.shade(wx, wy + h + 15, w, 60, 0.13);
      });
    },
  },
  office: {
    size: 1024,
    depth: 2.2,
    draw: (p, rng) => {
      p.rect(0, 0, p.size, p.size, { color: '#c8ccd0', height: 0.7, rough: 0.35, metal: 0.7, tint: 0.2 });
      bays(p.size, (x, y, s) => {
        for (const k of [0, 1]) {
          const gx = x + (k * s) / 2 + 6,
            gw = s / 2 - 12,
            gh = s * 0.72,
            v = rng() * 26;
          p.rect(gx, y + 10, gw, gh, {
            color: `rgb(${46 + v},${82 + v},${104 + v})`,
            height: 0.3,
            rough: 0.04 + rng() * 0.04,
            metal: 0.75,
          });
          p.shade(gx, y + 10, gw, gh * 0.25, 0.35);
          if (rng() < 0.4) {
            p.c.fillStyle = 'rgba(235,235,225,.3)';
            p.c.fillRect(gx, y + 10, gw, gh * (0.2 + rng() * 0.5));
          }
          p.rect(gx, y + gh + 18, gw, s - gh - 26, {
            color: '#e2e6ea',
            height: 0.45,
            rough: 0.3,
            metal: 0.3,
            tint: 0.9,
          });
        }
      });
    },
  },
  siding: {
    size: 512,
    depth: 2.5,
    draw: (p, rng) => {
      p.rect(0, 0, p.size, p.size, { color: '#f0eee9', height: 0.5, rough: 0.7, tint: 1 });
      const n = 32,
        h = p.size / n;
      for (let i = 0; i < n; i++) {
        const v = 232 + rng() * 14;
        for (let k = 0; k < h; k += 2)
          p.rect(0, i * h + k, p.size, 2, { color: grey(v), height: 0.3 + (0.5 * k) / h, rough: 0.65, tint: 1 });
        p.shade(0, i * h, p.size, 4, 0.35);
        p.rect(rng() * p.size, i * h, 1.5, h, { color: '#a8a49c', height: 0.2, tint: 1 });
      }
    },
  },
  stucco: {
    size: 512,
    depth: 1.6,
    draw: (p, rng) => {
      p.rect(0, 0, p.size, p.size, { color: '#efece6', height: 0.5, rough: 0.95, tint: 1 });
      p.noise(rng, 14000, 3, 0.05, 0.2);
    },
  },
  bricks: {
    size: 1024,
    depth: 2.6,
    draw: (p, rng) => {
      bricks(p, rng);
      p.noise(rng, 900, 18, 0.05);
    },
  },
  tiles: {
    size: 512,
    depth: 3.5,
    draw: (p, rng) => {
      p.rect(0, 0, p.size, p.size, { color: '#8d8580', height: 0.1, rough: 0.9, tint: 1 });
      const rows = 20,
        cols = 28,
        h = p.size / rows,
        w = p.size / cols;
      for (let r = 0; r < rows; r++)
        for (let i = -1; i < cols; i++) {
          const v = 190 + rng() * 60,
            x = (i + (r % 2) / 2) * w;
          for (let k = 0; k < 6; k++)
            p.rect(x + 1, r * h + (k * h) / 6, w - 2, h / 6 + 1, {
              color: grey(v),
              height: 0.3 + k * 0.1,
              rough: 0.75,
              tint: 1,
            });
          p.shade(x, r * h, w, h * 0.35, 0.45);
        }
    },
  },
  paving: {
    size: 512,
    depth: 1.6,
    draw: (p, rng) => {
      p.rect(0, 0, p.size, p.size, { color: '#9d968a', height: 0.25, rough: 0.95, tint: 1 });
      const n = 8,
        s = p.size / n;
      for (let r = 0; r < n; r++)
        for (let i = -1; i < n; i++) {
          const v = 226 + rng() * 24;
          p.rect((i + (r % 2) / 2) * s + 1.5, r * s + 1.5, s - 3, s - 3, {
            color: grey(v),
            height: 0.55,
            rough: 0.9,
            tint: 1,
          });
        }
      p.noise(rng, 5000, 4, 0.09, 0.05);
    },
  },
  asphalt: {
    size: 512,
    depth: 1.3,
    draw: (p, rng) => {
      p.rect(0, 0, p.size, p.size, { color: '#e4e4e6', height: 0.5, rough: 0.93, tint: 1 });
      p.noise(rng, 40000, 1.8, 0.16, 0.25);
      p.noise(rng, 40, 90, 0.03);
    },
  },
  grass: {
    size: 512,
    depth: 1.2,
    draw: (p, rng) => {
      p.rect(0, 0, p.size, p.size, { color: '#ececec', height: 0.5, rough: 1, tint: 1 });
      p.noise(rng, 300, 60, 0.03);
      for (let i = 0; i < 16000; i++) {
        const v = 200 + rng() * 55;
        p.c.fillStyle = `rgba(${v},${v},${v * 0.8},.5)`;
        p.c.fillRect(rng() * p.size, rng() * p.size, 1.4, 3 + rng() * 5);
      }
    },
  },
};

export const SURFACES = Object.keys(DRAW) as SurfaceKind[];
const made = new Map<SurfaceKind, THREE.MeshStandardMaterial>();
export function surface(kind: SurfaceKind): THREE.MeshStandardMaterial {
  const known = made.get(kind);
  if (known) return known;
  const { size, depth, draw } = DRAW[kind],
    p = new Painter(size);
  draw(p, makeRng(kind.length * 31 + kind.charCodeAt(0)));
  const { map, normalMap, material } = p.textures(depth);
  const m = new THREE.MeshStandardMaterial({
    map,
    normalMap,
    roughnessMap: material,
    metalnessMap: material,
    roughness: 1,
    metalness: 1,
    vertexColors: true,
  });
  if (kind === 'stucco' || kind === 'asphalt') m.normalScale.setScalar(0.45);
  // Vertex colours tint only what the red channel marks, so window glass and frames keep their own colour.
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      'diffuseColor.rgb *= mix(vec3(1.0), vColor.rgb, texture2D(roughnessMap, vRoughnessMapUv).r);',
    );
  };
  made.set(kind, m);
  return m;
}
