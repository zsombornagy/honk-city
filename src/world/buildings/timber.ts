import * as THREE from 'three';
import { pick } from '../../core/math';
import type { Architect, DrawBuilding } from './architect';
import { CONCRETE, mix } from './colors';

const BEAM = 0x54382a;
const FLOOR = 2.8;

/** Beams in a wall: posts, rails, and crosses between them. */
function frame(a: Architect, w: number, y: number, h: number, beam: number, crosses: boolean) {
  const n = Math.max(2, Math.round(w / 1.7)),
    bay = w / n,
    p = a.plain;
  p.box(beam, w + 0.06, 0.2, 0.1, 0, y, 0.02).box(beam, w + 0.06, 0.18, 0.1, 0, y + h - 0.18, 0.02);
  for (let i = 0; i <= n; i++) p.box(beam, 0.17, h, 0.1, -w / 2 + i * bay, y, 0.02);
  if (!crosses) return;
  for (const i of [0, n - 1])
    for (const s of i ? [-1] : [1])
      p.add(
        new THREE.BoxGeometry(0.14, Math.hypot(bay, h) * 0.96, 0.07),
        beam,
        -w / 2 + (i + 0.5) * bay,
        y + h / 2,
        0.02,
        0,
        0,
        s * Math.atan2(bay, h),
      );
}

/** A crooked house from long ago: every floor sticks out a little further than the one below it. */
export const timber: DrawBuilding = (a, b) => {
  const { w, d, color, rng } = { ...b, rng: a.rng },
    floors = Math.max(2, Math.round(b.h / FLOOR)),
    beam = pick([BEAM, 0x43302a, 0x6b4a34], rng),
    wall = a.get('stucco'),
    doorAt = (rng() < 0.5 ? -1 : 1) * w * 0.24;
  a.plain.box(CONCRETE, w + 0.1, 0.3, d + 0.1);
  let y = 0,
    W = w,
    D = d;
  for (let f = 0; f < floors; f++) {
    const stone = f === 0 && rng() < 0.45;
    wall.wall(stone ? 0xb8ab96 : color, W, FLOOR, D, 0, y);
    for (const s of [0, 1, 2, 3] as const)
      a.side({ w: W, d: D }, s, (len) => {
        if (!stone) frame(a, len, y, FLOOR, beam, f > 0 && s !== 2);
        if (s === 1 || s === 3) {
          // The neighbours are close: only a small window there
          if (f) a.window(0, y + 0.85, 0.75, 1.1, beam);
          return;
        }
        const n = Math.max(2, Math.round(len / 2.6));
        for (let i = 0; i < n; i++) {
          const x = -len / 2 + ((i + 0.5) * len) / n;
          if (f === 0 && s === 0 && Math.abs(x - doorAt) < 1.3) continue;
          a.window(x, y + 0.8, 1.0, 1.25, 0xf0e8d6, f && rng() < 0.75 ? b.accent : undefined, beam);
          if (s === 0 && f && rng() < 0.55) a.flowerBox(x, y + 0.55, 1.05);
        }
      });
    if (f === 0)
      a.side({ w: W, d: D }, 0, () => {
        a.door(doorAt, mix(b.accent, 0x3a5a4a, rng()), 1.05, 2.1);
        a.plain.box(CONCRETE, 1.6, 0.14, 0.7, doorAt, 0, 0.35);
        // A sign on an iron arm
        if (rng() < 0.3) {
          a.metal.box(0x2b2b2f, 0.05, 0.05, 1, doorAt + 1.1, 2.7, 0.5);
          a.plain.box(pick([0xb8402e, 0x3f6fb0, 0xd9a441, 0x4b7f4a], rng), 0.07, 0.6, 0.6, doorAt + 1.1, 2.05, 0.65);
        }
      });
    y += FLOOR;
    if (f < floors - 1) {
      D += 0.5;
      W += 0.04;
      for (let i = 0; i < 6; i++)
        a.plain.box(beam, 0.2, 0.22, D + 0.24, -W / 2 + 0.25 + (i * (W - 0.5)) / 5, y - 0.2, 0);
    }
  }
  const rise = D * (0.62 + rng() * 0.14);
  if (rng() < 0.6 && w < 8) {
    // The gable looks at the street
    gableToTheStreet(a, W, D, y, W * (0.75 + rng() * 0.15), color, b.accent, beam);
  } else {
    a.gableRoof(b.accent, W, rise, D, y, 0.4);
    a.gables(wall, color, W, rise, D, y);
    for (const x of W > 7 ? [-W * 0.22, W * 0.22] : [0])
      a.within(x, y + 0.5, D * 0.3, () => {
        wall.wall(color, 1.3, 1.3, 1.6);
        a.gables(wall, color, 1.3, 0.7, 1.6, 1.3);
        a.side({ w: 1.3, d: 1.6 }, 0, () => a.window(0, 0.3, 0.7, 0.85, 0xf0e8d6));
        a.gableRoof(b.accent, 1.3, 0.7, 1.6, 1.3, 0.15);
      });
  }
  a.chimney(-w * 0.28, y + rise * 0.35, -D * 0.18, 2.4 + rng());
};

function gableToTheStreet(
  a: Architect,
  w: number,
  d: number,
  y: number,
  rise: number,
  color: number,
  roof: number,
  beam: number,
) {
  // A gable roof has its ridge along x, so work turned by a quarter.
  a.side({ w: 0, d: 0 }, 1, () => {
    a.gableRoof(roof, d, rise, w, y, 0.35);
    a.gables(a.get('stucco'), color, d, rise, w, y);
  });
  a.side({ w, d }, 0, () => {
    a.window(0, y + 0.55, 0.95, 1.15, 0xf0e8d6);
    for (const s of [-1, 1])
      a.plain.add(
        new THREE.BoxGeometry(0.16, Math.hypot(w / 2, rise) * 0.8, 0.08),
        beam,
        (s * w) / 4.4,
        y + rise * 0.44,
        0.03,
        0,
        0,
        s * Math.atan2(w / 2, rise),
      );
    a.plain.box(beam, w * 0.52, 0.15, 0.08, 0, y + rise * 0.45, 0.03);
  });
}
