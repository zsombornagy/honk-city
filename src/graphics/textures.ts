import * as THREE from 'three';
import { makeRng, type Rng } from '../core/math';
import { addRooms, PANE_SHINE } from './rooms';
import { addWorldPosition, noiseTexture, patch, swap } from './shaders';

/**
 * Surfaces painted in code. Every surface is drawn three times at once: its colour, its height (which
 * becomes a normal map, so light catches bricks and window frames) and its material: how rough and how
 * metallic it is, and where the colour of the house shows through.
 */
export type SurfaceKind =
  | 'brick'
  | 'plaster'
  | 'panel'
  | 'office'
  | 'siding'
  | 'stucco'
  | 'bricks'
  | 'tiles'
  | 'paving'
  | 'asphalt'
  | 'grass'
  | 'sand'
  | 'bark'
  | 'markings';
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
    // Millions of pixels: no function for each of them, and no `Math.hypot`, which is many times slower than a square root.
    for (let y = 0; y < n; y++) {
      const row = y * n,
        above = ((y + n - 1) % n) * n,
        below = ((y + 1) % n) * n;
      for (let x = 0; x < n; x++) {
        const left = x ? x - 1 : n - 1,
          right = x < n - 1 ? x + 1 : 0,
          dx = ((src[(row + left) * 4] - src[(row + right) * 4]) / 255) * depth,
          dy = ((src[(below + x) * 4] - src[(above + x) * 4]) / 255) * depth,
          l = 1 / Math.sqrt(dx * dx + dy * dy + 1),
          i = (row + x) * 4;
        d[i] = (dx * l * 0.5 + 0.5) * 255;
        d[i + 1] = (dy * l * 0.5 + 0.5) * 255;
        d[i + 2] = (l * 0.5 + 0.5) * 255;
        d[i + 3] = 255;
      }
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
  const cloth: Look = { color: rng() < 0.5 ? '#cfc6b4' : '#b9aca2', rough: 0.25 };
  if (kind < 0.4) {
    const cw = (w - f * 2) * 0.2;
    for (const cx of [x + f, x + w - f - cw]) {
      p.rect(cx, y + f, cw, h - f * 2, cloth);
      // Folds
      for (let k = 0; k < 4; k++) p.shade(cx + (k * cw) / 4, y + f, cw / 4, h - f * 2, 0.3, false);
    }
  } else if (kind < 0.65) {
    const bh = (h - f * 2) * (0.2 + rng() * 0.4);
    p.rect(x + f, y + f, w - f * 2, bh, cloth);
    for (let k = 0; k < bh; k += 7) p.shade(x + f, y + f + k, w - f * 2, 5, 0.28);
  }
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
    size: 1024,
    depth: 1.8,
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
      // Chipped corners and moss in the joints
      for (let i = 0; i < 260; i++) {
        const x = Math.round(rng() * n * 2) * (s / 2),
          y = Math.round(rng() * n) * s;
        p.rect(x - 2 + rng() * 4, y - 2 + rng() * 4, 2 + rng() * 7, 2 + rng() * 4, {
          color: rng() < 0.5 ? '#8f9a72' : '#8f8a80',
          height: 0.2,
          tint: 0.6,
        });
      }
    },
  },
  asphalt: {
    size: 1024,
    depth: 1.5,
    draw: (p, rng) => {
      p.rect(0, 0, p.size, p.size, { color: '#d6d6d8', height: 0.45, rough: 0.93, tint: 1 });
      // Small stones in tar
      for (let i = 0; i < 52000; i++) {
        const x = rng() * p.size,
          y = rng() * p.size,
          s = 1.2 + rng() * 2.6,
          v = 150 + rng() * 105;
        p.c.fillStyle = `rgba(${v},${v},${v + 4},.75)`;
        p.c.fillRect(x, y, s, s);
        p.h.fillStyle = `rgba(255,255,255,${0.15 + rng() * 0.4})`;
        p.h.fillRect(x, y, s, s);
      }
      p.noise(rng, 9000, 2.4, 0.4, 0.3);
      p.noise(rng, 40, 120, 0.03);
    },
  },
  markings: {
    size: 512,
    depth: 1,
    draw: (p, rng) => {
      p.rect(0, 0, p.size, p.size, { color: '#ffffff', height: 0.5, rough: 0.6, tint: 1 });
      p.noise(rng, 9000, 2.5, 0.12, 0.3);
    },
  },
  sand: {
    size: 512,
    depth: 1.5,
    draw: (p, rng) => {
      p.rect(0, 0, p.size, p.size, { color: '#f0f0f0', height: 0.5, rough: 1, tint: 1 });
      // Ripples that close at the edges of the picture
      for (let y = 0; y < p.size; y += 2)
        for (let x = 0; x < p.size; x += 4) {
          const t = Math.PI * 2,
            v = Math.sin(
              (y / p.size) * t * 14 + Math.sin((x / p.size) * t * 2) * 1.6 + Math.sin((x / p.size) * t * 5) * 0.5,
            );
          p.h.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v) * 0.16})`;
          p.h.fillRect(x, y, 4, 2);
        }
      p.noise(rng, 16000, 1.8, 0.14, 0.2);
      for (let i = 0; i < 60; i++) {
        const v = 160 + rng() * 95;
        p.rect(rng() * p.size, rng() * p.size, 3 + rng() * 4, 2 + rng() * 3, {
          color: grey(v),
          height: 0.8,
          tint: 0.5,
        });
      }
    },
  },
  bark: {
    size: 256,
    depth: 3,
    draw: (p, rng) => {
      p.rect(0, 0, p.size, p.size, { color: '#cfcac4', height: 0.5, rough: 0.95, tint: 1 });
      for (let i = 0; i < 900; i++) {
        const x = rng() * p.size,
          y = rng() * p.size,
          w = 2 + rng() * 5,
          h = 14 + rng() * 40;
        p.rect(x, y, w, h, { color: grey(120 + rng() * 120), height: 0.25 + rng() * 0.6, tint: 1 });
      }
    },
  },
  grass: {
    size: 1024,
    depth: 1.6,
    draw: (p, rng) => {
      p.rect(0, 0, p.size, p.size, { color: '#ececec', height: 0.5, rough: 1, tint: 1 });
      p.noise(rng, 300, 60, 0.03);
      p.c.lineWidth = p.h.lineWidth = 1.7;
      for (let i = 0; i < 26000; i++) {
        const v = 135 + rng() * 120,
          x = rng() * p.size,
          y = rng() * p.size,
          dx = (rng() - 0.5) * 9,
          dy = -4 - rng() * 9;
        p.c.strokeStyle = `rgba(${v},${v},${v * 0.72},.55)`;
        p.h.strokeStyle = `rgba(${v},${v},${v},.5)`;
        for (const c of [p.c, p.h]) {
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x + dx, y + dy);
          c.stroke();
        }
      }
    },
  },
};

/** These have windows painted on them. */
const WITH_WINDOWS: SurfaceKind[] = ['brick', 'plaster', 'panel', 'office'];
/** Walls get darker near the ground, and rain leaves streaks: no two houses look the same. */
/** `vEnds` is how far the foot and the top of this wall are away, plus 1; see `Batch.wall`. */
const WALL = `
      vec2 along = vec2(vWorld.x + vWorld.z, vWorld.y);
      float age = texture2D(noise, along * 0.017).g;
      float streaks = texture2D(noise, along * vec2(0.13, 0.009)).b;
      float dirt = smoothstep(0.5, 0.95, streaks) * 0.1;
      vec3 worn = vec3(1.0);
      if (vEnds.x > 0.5) {
        float up = max(0.0, vEnds.x - 1.0), down = vEnds.y - 1.0, patchy = texture2D(noise, along * vec2(0.21, 0.05)).a;
        // Splashes from the street: dark and a little cool, and not everywhere equally high
        worn = mix(worn, vec3(0.66, 0.69, 0.74), exp(-up / (0.22 + 0.5 * patchy)) * 0.75);
        // The shade of whatever sticks out above the wall
        worn *= 1.0 - 0.34 * smoothstep(0.55, 0.0, down);
        // Where rain runs over the edge it leaves a few long stripes.
        float drips = smoothstep(0.6, 0.76, texture2D(noise, vec2(along.x * 0.31, 0.37)).a);
        worn *= 1.0 - 0.2 * drips * exp(-down / (1.2 + 2.6 * patchy));
      } else {
        // No house: the piers of bridges, damp near the sea
        dirt += smoothstep(2.4, 0.1, vWorld.y + age * 1.2) * 0.3;
      }
      diffuseColor.rgb *= (0.9 + 0.2 * age) * mix(vec3(1.0), worn * (1.0 - dirt), step(0.05, tint));`;
/**
 * No meadow is one colour: `turf` is fresh and dark where it is damp, yellow where it is dry, with clover and a few bare spots. City and
 * country use the same, so that nobody sees where one ends. It needs `broad`, `patches` and `small`: noise of three sizes.
 */
export const TURF = `
      float damp = smoothstep(0.3, 0.7, broad.g * 0.6 + patches.b * 0.4), dry = smoothstep(0.42, 0.78, patches.r * 0.55 + small.g * 0.25 + broad.r * 0.2);
      vec3 turf = mix(vec3(0.98, 1.0, 0.86), vec3(0.6, 0.8, 0.62), damp);
      turf = mix(turf, vec3(1.42, 1.13, 0.74), dry * (1.0 - 0.55 * damp));
      turf = mix(turf, vec3(0.62, 0.92, 0.95), smoothstep(0.6, 0.72, patches.a * 0.6 + small.r * 0.4) * 0.5);
      turf *= 0.84 + 0.32 * small.b;
      float bare = smoothstep(0.7, 0.8, small.a * 0.45 + patches.g * 0.55) * 0.55;
      turf = mix(turf, vec3(1.5, 0.98, 0.95), bare);`;
/** Seen from far away the ground must not look like a repeated picture. */
const WEATHER: Partial<Record<SurfaceKind, string>> = {
  grass: `
      vec4 broad = texture2D(noise, vWorld.xz * 0.0031), patches = texture2D(noise, vWorld.xz * 0.011), small = texture2D(noise, vWorld.xz * 0.05);
      ${TURF}
      diffuseColor.rgb *= turf;`,
  sand: `
      vec4 patches = texture2D(noise, vWorld.xz * 0.013), small = texture2D(noise, vWorld.xz * 0.06);
      diffuseColor.rgb *= (0.84 + 0.24 * patches.r) * mix(vec3(1.0), vec3(0.94, 0.88, 0.8), smoothstep(0.5, 0.75, small.g));`,
  asphalt: `
      vec4 patches = texture2D(noise, vWorld.xz * 0.009), small = texture2D(noise, vWorld.xz * 0.043);
      diffuseColor.rgb *= 0.78 + 0.26 * patches.g + 0.2 * small.g;`,
  markings: `
      vec4 worn = texture2D(noise, vWorld.xz * 0.21), patches = texture2D(noise, vWorld.xz * 0.017);
      float gone = smoothstep(0.62, 0.8, worn.b * 0.6 + worn.a * 0.4 + (patches.g - 0.5) * 0.35);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.135, 0.15), gone * 0.8);`,
  paving: `
      vec4 patches = texture2D(noise, vWorld.xz * 0.013), small = texture2D(noise, vWorld.xz * 0.09);
      diffuseColor.rgb *= 0.8 + 0.22 * patches.r + 0.16 * small.g;`,
  bark: '',
  tiles: `
      vec4 patches = texture2D(noise, vec2(vWorld.x + vWorld.y * 0.7, vWorld.z + vWorld.y) * 0.03);
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.82 + 0.36 * patches.r), vec3(0.2, 0.23, 0.12), smoothstep(0.62, 0.9, patches.g) * 0.4);`,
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
  if (kind === 'stucco' || kind === 'asphalt') m.normalScale.setScalar(0.6);
  patch(m, `surface-${kind}`, (shader) => {
    addWorldPosition(shader);
    shader.uniforms.noise = { value: noiseTexture() };
    if (!WEATHER[kind]) {
      shader.vertexShader = swap(
        swap(shader.vertexShader, '#include <common>', '#include <common>\nattribute vec2 ends;\nvarying vec2 vEnds;'),
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvEnds = ends;',
      );
      shader.fragmentShader = swap(
        shader.fragmentShader,
        '#include <common>',
        '#include <common>\nvarying vec2 vEnds;',
      );
    }
    let f = swap(shader.fragmentShader, '#include <common>', '#include <common>\nuniform sampler2D noise;');
    // Vertex colours tint only what the red channel marks, so window glass and frames keep their own colour.
    f = swap(
      f,
      '#include <color_fragment>',
      `float tint = texture2D(roughnessMap, vRoughnessMapUv).r;
      diffuseColor.rgb *= mix(vec3(1.0), vColor.rgb, tint);
      ${WEATHER[kind] ?? WALL}`,
    );
    shader.fragmentShader = f;
    if (WITH_WINDOWS.includes(kind)) {
      addRooms(shader);
      f = swap(
        shader.fragmentShader,
        '#include <emissivemap_fragment>',
        `float pane = smoothstep(0.35, 0.5, metalnessFactor) * step(roughnessFactor, 0.2);
        if (pane > 0.0) {
          vec2 bay = vMapUv * 2.0, number = floor(bay);
          vec3 room = roomBehind(fract(bay) * 3.2, vec2(3.2), chance(number + floor(vColor.rg * 255.0 + 0.5) * 0.03 + floor(vFacing.xz * 2.0 + 0.5) * 3.0), 0.0);
          float seen = pane * ${kind === 'office' ? '0.3' : '1.0'};
          totalEmissiveRadiance += room * seen;
          diffuseColor.rgb *= 1.0 - seen * 0.75;
          metalnessFactor *= 1.0 - seen;
        }`,
      );
      shader.fragmentShader = swap(
        f,
        '#include <lights_physical_fragment>',
        `#include <lights_physical_fragment>\nif (pane > 0.5) { ${PANE_SHINE} }`,
      );
    }
  });
  made.set(kind, m);
  return m;
}
