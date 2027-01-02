import * as THREE from 'three';
import { pick } from '../../core/math';
import type { Architect, DrawBuilding } from './architect';
import { CONCRETE, METAL, mix, WHITE } from './colors';

/** A round or six-cornered wall with the picture of windows laid around it. */
function drum(a: Architect, color: number, r: number, h: number, y: number, sides: number, top = r) {
  const g = new THREE.CylinderGeometry(top, r, h, sides, 1, true),
    uv = g.attributes.uv,
    around = Math.max(1, Math.round((r * 6.283) / 3.2 / 2)),
    floors = Math.round(h / 3.2) / 2;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * around, uv.getY(i) * floors);
  if (sides < 12) g.computeVertexNormals();
  a.get('office').add(sides < 12 ? g.toNonIndexed() : g, color, 0, y + h / 2, 0);
}
const GROUND = 5.4;

/** Glass up to the clouds, in five shapes. The very tall one is the landmark of the island. */
export const skyscraper: DrawBuilding = (a, b) => {
  const { w, d, h, color, accent } = b,
    { rng } = a,
    office = a.get('office'),
    p = a.plain,
    m = a.metal,
    floors = (v: number) => Math.round(v / 3.2) * 3.2;
  p.box(mix(accent, 0x808080, 0.3), w - 0.6, GROUND, d - 0.6);
  for (const s of [0, 1, 2, 3] as const) {
    a.side(b, s, (len) => a.storefront(len - 1, 4.4, mix(accent, 0, 0.2), 0x2d3640, 'lobby'), -0.25);
    a.side(b, s, (len) => {
      const n = Math.round(len / 6);
      for (let i = 0; i <= n; i++) p.box(accent, 0.7, GROUND, 0.7, -len / 2 + 0.35 + (i * (len - 0.7)) / n, 0, -0.3);
    });
  }
  a.side(b, 0, () => {
    a.within(0, 0, -0.1, () => a.lobby(7, 3.9, accent));
    m.box(METAL, 8, 0.3, 3.4, 0, 4.2, 1.7);
    a.glass.box(0x7ea6b8, 7.6, 0.06, 3, 0, 4.5, 1.7);
  });
  p.box(accent, w + 0.4, 0.6, d + 0.4, 0, GROUND - 0.1);
  const y = GROUND + 0.5,
    fins = (W: number, D: number, from: number, high: number, every: number, color = accent) => {
      for (const s of [0, 1, 2, 3] as const)
        a.side({ w: W, d: D }, s, (len) => {
          const n = Math.round(len / every);
          for (let i = 0; i <= n; i++) m.box(color, 0.3, high, 0.5, -len / 2 + (len * i) / n, from, 0.15);
        });
    };
  const mast = (at: number, long: number) => {
    m.cylinder(0xe4e8ea, 0.08, 0.5, long, 0, at, 0, 8);
    for (let i = 1; i < 4; i++)
      m.cylinder(0xe4e8ea, 0.7 - i * 0.14, 0.7 - i * 0.14, 0.2, 0, at + (long * i) / 5, 0, 10);
    p.ball(0xff3b30, 0.35, 0, at + long, 0, 10);
  };

  if (h > 140) {
    // Toot Tower: eight corners, narrower and narrower, with a golden horn on top
    let at = y,
      r = w * 0.5;
    for (const [part, k] of [
      [0.34, 0.86],
      [0.26, 0.72],
      [0.2, 0.57],
      [0.12, 0.42],
    ]) {
      const high = floors(h * part);
      drum(a, color, r, high, at, 8, r * 0.95);
      at += high;
      p.cylinder(accent, r * 0.99, r * 0.99, 1.1, 0, at - 0.3, 0, 8);
      for (let i = 0; i < 8; i++) {
        const t = ((i + 0.5) / 8) * 6.283;
        m.box(0xe8c878, 0.5, high, 0.5, Math.sin(t) * r * 0.965, at - high, Math.cos(t) * r * 0.965, t);
      }
      r = w * 0.5 * k;
    }
    m.turned(
      0xf0c040,
      [
        [r * 0.95, 0],
        [r * 0.5, 2],
        [r * 0.32, 6],
        [r * 0.34, 12],
        [r * 0.55, 17],
        [r * 1.05, 21],
        [r * 1.0, 21.2],
        [r * 0.45, 17.2],
        [0.1, 13],
      ],
      0,
      at,
      0,
      28,
    );
    p.ball(0xff3b30, 0.6, 0, at + 14.5, 0, 12);
    return;
  }
  const shape = pick(['steps', 'round', 'slab', 'wedge', 'crown'] as const, rng),
    tall = floors(h - y);
  if (shape === 'round') {
    const r = Math.min(w, d) / 2 - 0.4;
    drum(a, color, r, tall, y, 32);
    for (let i = 4; i * 3.2 < tall; i += 5) m.cylinder(accent, r + 0.18, r + 0.18, 0.45, 0, y + i * 3.2, 0, 32);
    p.cylinder(accent, r + 0.4, r + 0.4, 1.4, 0, y + tall, 0, 32);
    p.cylinder(CONCRETE, r * 0.5, r * 0.5, 3.4, 0, y + tall + 1, 0, 20);
    mast(y + tall + 4, 12);
  } else if (shape === 'steps') {
    let at = y,
      W = w - 1,
      D = d - 1;
    for (const part of [0.5, 0.3, 0.2]) {
      const high = floors(tall * part);
      office.wall(color, W, high, D, 0, at, 0, 0, 3.2);
      fins(W, D, at, high, 6.4);
      at += high;
      p.box(accent, W + 0.5, 0.9, D + 0.5, 0, at);
      at += 0.4;
      W -= 6;
      D -= 6;
    }
    a.aircon(W * 0.3, at + 0.5, 0, 1.4);
    mast(at + 0.5, 14);
  } else if (shape === 'slab') {
    const W = w - 1,
      D = d * 0.62;
    office.wall(color, W, tall, D, 0, y, 0, 0, 3.2);
    fins(W, D, y, tall, 3.2, 0xc9d1d6);
    for (const s of [-1, 1]) p.box(accent, 1.6, tall + 3, D + 1.4, s * (W / 2 + 0.3), y);
    p.box(CONCRETE, W * 0.5, 3, D * 0.6, 0, y + tall);
    // A helicopter may land here.
    p.cylinder(0x59616a, 5, 5, 0.4, 0, y + tall + 3, 0, 28);
    for (const [bw, bd, x] of [
      [0.6, 4, -1.3],
      [0.6, 4, 1.3],
      [2.6, 0.6, 0],
    ])
      p.box(WHITE, bw, 0.05, bd, x, y + tall + 3.42, 0);
  } else if (shape === 'wedge') {
    const W = w - 2,
      D = d - 2,
      up = Math.min(18, tall * 0.25),
      x = W / 2,
      z = D / 2,
      at = y + tall;
    office.wall(color, W, tall, D, 0, y, 0, 0, 3.2);
    fins(W, D, y, tall, W / 4);
    // The top is cut off at a slant.
    office
      .poly(
        color,
        [
          [-x, at, -z],
          [-x, at, z],
          [-x, at + up, z],
          [-x, at + up, -z],
        ],
        6.4,
      )
      .poly(
        color,
        [
          [-x, at, z],
          [x, at, z],
          [-x, at + up, z],
        ],
        6.4,
      )
      .poly(
        color,
        [
          [x, at, -z],
          [-x, at, -z],
          [-x, at + up, -z],
        ],
        6.4,
      );
    a.glass.poly(0x8fb8c8, [
      [x, at, z],
      [x, at, -z],
      [-x, at + up, -z],
      [-x, at + up, z],
    ]);
    m.box(accent, 0.6, up, 0.6, -x, at, z).box(accent, 0.6, up, 0.6, -x, at, -z);
  } else {
    const W = w - 1.4,
      D = d - 1.4;
    office.wall(color, W, tall, D, 0, y, 0, 0, 3.2);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) p.box(accent, 1.8, tall + 7, 1.8, (sx * W) / 2, y, (sz * D) / 2);
    p.box(accent, W + 0.6, 1, D + 0.6, 0, y + tall);
    office.wall(color, W * 0.6, 6.4, D * 0.6, 0, y + tall + 1, 0, 0, 3.2);
    a.spire(accent, W * 0.6, 9, y + tall + 7.6, 0.4);
    mast(y + tall + 16, 7);
  }
};

/** A rubber duck of gold, five times as high as a car. */
export const statue: DrawBuilding = (a) => {
  const gold = 0xf2bf3a,
    p = a.plain,
    m = a.metal;
  p.cylinder(CONCRETE, 5.6, 6, 0.6, 0, 0, 0, 32)
    .cylinder(0xd8d0c0, 4.4, 4.7, 1.6, 0, 0.6, 0, 32)
    .cylinder(0xe9e2d2, 4.7, 4.7, 0.3, 0, 2.2, 0, 32);
  a.within(0, 2.4, 0, () => {
    m.add(new THREE.SphereGeometry(4, 32, 22).scale(1, 0.72, 1.18), gold, 0, 2.7, -0.4);
    m.add(new THREE.ConeGeometry(1.7, 3.6, 20).scale(1, 1, 0.6), gold, 0, 4.4, -4.6, -0.95);
    m.add(new THREE.SphereGeometry(2.45, 28, 20), gold, 0, 7.3, 1.9);
    for (const s of [-1, 1]) {
      m.add(new THREE.SphereGeometry(2.1, 20, 14).scale(0.35, 0.62, 1.1), 0xe5ae2c, s * 3.6, 3.3, -0.9, -0.25);
      p.ball(WHITE, 0.52, s * 1.05, 8.1, 3.75, 14).ball(0x17181c, 0.3, s * 1.17, 8.15, 4.12, 12);
    }
    p.add(new THREE.SphereGeometry(1, 20, 12).scale(1.35, 0.3, 1.15), 0xf07a2a, 0, 7.2, 4.5, 0.12);
    p.add(new THREE.SphereGeometry(1, 20, 12).scale(1.2, 0.22, 0.95), 0xd9601c, 0, 6.75, 4.3, 0.3);
  });
  // A crown for the king of the ducks
  a.within(0, 11.9, 1.6, () => {
    m.cylinder(0xffd95a, 1.2, 1, 0.6, 0, 0, 0, 20);
    for (let i = 0; i < 6; i++) {
      const t = (i / 6) * 6.283;
      m.add(new THREE.ConeGeometry(0.32, 1, 8), 0xffd95a, Math.sin(t) * 1.05, 1, Math.cos(t) * 1.05);
      p.ball(i % 2 ? 0xd9413a : 0x3f8fd0, 0.17, Math.sin(t) * 1.05, 1.55, Math.cos(t) * 1.05, 8);
    }
  });
};
