import * as THREE from 'three';
import { Batch } from '../../graphics/batch';
import { surface } from '../../graphics/textures';
import type { Collider } from '../colliders';
import { land, type RoadPoint, SHELL } from '../plan';
import { wallBetween } from './bridges';
import type { Hole } from './landMaterial';
import { type Station, stations, sweep } from './sweep';

/** Half the width inside, and how thick the walls are. */
const INSIDE = 6.5,
  THICK = 0.9;
/** The tunnel comes out of the mountain so many metres: there it is covered by a roof of its own. */
const OUTSIDE = 46,
  COVERED = 14;
/** Metres from lamp to lamp under the ceiling. */
export const LAMP_EVERY = 14;

/** A round ceiling on straight walls. */
const arch = (r: number, up: number, steps = 12): [number, number][] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const a = Math.PI * (i / steps);
    return [-Math.cos(a) * r, SHELL.walls + Math.sin(a) * up];
  });

export interface Tunnel {
  line: Station[];
  half: number;
}
export function findTunnels(): Tunnel[] {
  return land.roads.roads.flatMap((road) => {
    const inside = road.points.filter(
      (p: RoadPoint, i) => p.over === 'tunnel' || road.points[i - 1]?.over === 'tunnel',
    );
    return inside.length ? [{ line: stations(inside), half: road.half }] : [];
  });
}
/** Where the ground has to stay away. */
export const tunnelMouths = (): Hole[] =>
  findTunnels().flatMap(({ line }) =>
    [line, [...line].reverse()].map((way) => {
      const [{ x, y, z, s }] = way,
        // The way in is that of the first metres, and further in one sees how much the tunnel bends.
        next = way[1],
        far = way.find((p) => Math.abs(p.s - s) >= OUTSIDE) ?? way[way.length - 1],
        first = Math.hypot(next.x - x, next.z - z),
        [dx, dz] = [(next.x - x) / first, (next.z - z) / first],
        into = (far.x - x) * dx + (far.z - z) * dz,
        across = (far.x - x) * dz - (far.z - z) * dx;
      return {
        x,
        y,
        z,
        dx,
        dz,
        half: INSIDE + THICK * 0.6,
        long: OUTSIDE,
        bend: across / into ** 2,
        rise: (far.y - y) / into,
      };
    }),
  );

export function makeTunnels(): THREE.Object3D[] {
  const all: THREE.Object3D[] = [];
  for (const { line } of findTunnels()) {
    const inner = new Batch(),
      lamps = new Batch(),
      from = line[0].s,
      to = line[line.length - 1].s;
    // Seen from inside: the outline runs the other way round.
    const walls: [number, number][] = [[-INSIDE, -0.6], ...arch(INSIDE, 4.2), [INSIDE, -0.6]];
    inner.shape(sweep(line, [...walls].reverse(), 0xb9b2a4, 5));
    for (const s of [-1, 1]) {
      // A kerb, and a stripe of tiles in the colours of the island
      const w = s * (INSIDE - 0.55);
      inner.shape(
        sweep(
          line,
          [
            [w - 0.55, -0.3],
            [w - 0.55, 0.24],
            [w + 0.55, 0.24],
            [w + 0.55, -0.3],
          ],
          0x8f8a80,
          5,
        ),
      );
      const at = s * (INSIDE - 0.03),
        stripe: [number, number][] = [
          [at, 1.0],
          [at, 1.7],
        ];
      inner.shape(sweep(line, s > 0 ? stripe : stripe.reverse(), 0xd9a441));
    }
    for (let i = 1; i < line.length; i++)
      for (let s = Math.ceil(line[i - 1].s / LAMP_EVERY) * LAMP_EVERY; s < line[i].s; s += LAMP_EVERY) {
        if (s < from + 4 || s > to - 4) continue;
        const a = line[i - 1],
          t = (s - a.s) / (line[i].s - a.s),
          x = a.x + (line[i].x - a.x) * t,
          y = a.y + (line[i].y - a.y) * t,
          z = a.z + (line[i].z - a.z) * t;
        lamps.origin(x, y, z, Math.atan2(a.rz, -a.rx)).box(0xffe2ae, 0.9, 0.12, 2.2, 0, 7.35, 0);
      }
    lamps.origin(0, 0, 0);
    // A shell on the outside, as long as the mountain does not cover it, and a front of big stones
    for (const [end, way] of [
      // Longer than the hole in the ground, or one would look down on the road behind its end.
      [line.filter((p) => p.s < from + OUTSIDE + COVERED), 1],
      [line.filter((p) => p.s > to - OUTSIDE - COVERED), -1],
    ] as const) {
      const R = SHELL.half;
      inner.shape(sweep(end, [[-R, -3], ...arch(R, SHELL.up), [R, -3]], 0x9c9484, 4));
      for (const side of [-1, 1])
        for (let i = 1; i < end.length; i++) {
          const piece = [end[i - 1], end[i]];
          if (!piece.some((p) => falls(p, side))) continue;
          const [near, far] = [side * (INSIDE - 0.35), side * (R - 0.1)],
            parapet: [number, number][] = [
              [near, 5.4],
              [near, PARAPET],
              [far, PARAPET],
              [far, 3],
            ];
          inner.shape(sweep(piece, side > 0 ? parapet : parapet.reverse(), 0xa39781, 4));
        }
      const s = way > 0 ? end[0] : end[end.length - 1];
      // The front looks out, along (0, 0, -1) in its own space.
      const f = new Batch().origin(s.x, s.y, s.z, Math.atan2(s.rz * way, -s.rx * way));
      const opening = arch(INSIDE, 4.2, 18),
        outer = arch(R + 1.1, 6.2, 18),
        front: [number, number][] = [[-INSIDE, -1], ...opening, [INSIDE, -1]],
        back: [number, number][] = [[-R - 1.1, -1], ...outer, [R + 1.1, -1]];
      for (let i = 1; i < front.length; i++) {
        const [a, b, c, d] = [front[i - 1], front[i], back[i], back[i - 1]],
          hex = i % 2 ? 0xa89a80 : 0xb9ac92;
        f.poly(
          hex,
          [
            [b[0], b[1], -0.7],
            [a[0], a[1], -0.7],
            [d[0], d[1], -0.7],
            [c[0], c[1], -0.7],
          ],
          4,
        );
        f.poly(
          0x8d8272,
          [
            [a[0], a[1], -0.7],
            [b[0], b[1], -0.7],
            [b[0], b[1], 0.6],
            [a[0], a[1], 0.6],
          ],
          4,
        );
        f.poly(
          0xa19680,
          [
            [c[0], c[1], -0.7],
            [d[0], d[1], -0.7],
            [d[0], d[1], 1.2],
            [c[0], c[1], 1.2],
          ],
          4,
        );
      }
      // Walls that hold the slope back on both sides
      for (const side of [-1, 1])
        for (let k = 0; k < 4; k++)
          f.wall(
            k % 2 ? 0xa39781 : 0xaca089,
            3.2,
            8.4 - k * 1.9,
            1.3,
            side * (R + 2.5 + k * 3.1),
            -2.2,
            0.35 + k * 0.5,
            4,
          );
      const m = f.mesh(surface('stucco'));
      if (m) all.push(m);
    }
    const shell = inner.mesh(surface('stucco'))!,
      light = lamps.mesh(
        new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(2.2, 2, 1.7) }),
        false,
      )!;
    light.name = 'tunnel-lamps';
    all.push(shell, light);
  }
  return all;
}
/**
 * The walls of a tunnel are so high over its road, and so much higher where one could fall down beside the roof. The parapet is as high as it
 * is drawn, or there would be a wall in the meadow that nobody sees.
 */
const WALL = 7,
  PARAPET = 8.5;
/**
 * Beside the roof the meadow is lower here. Whoever slid down at the side came to stand across the wall, half in the roof. So there is a parapet. Where the meadow is as high as the walls, one can cross.
 */
const falls = (p: Station, side: number) =>
  [INSIDE, INSIDE + 1.5, INSIDE + 3].some((r) => {
    const x = p.x + p.rx * r * side,
      z = p.z + p.rz * r * side;
    return land.open(x, z) < p.y + WALL;
  });
export const tunnelWalls = (): Collider[] =>
  findTunnels().flatMap(({ line }) =>
    line.slice(1).flatMap((b, i) => {
      const a = line[i];
      return [-1, 1].map((s) => {
        const r = s * (INSIDE + 0.1),
          high = falls(a, s) || falls(b, s) ? PARAPET : WALL;
        return wallBetween(a.x + a.rx * r, a.z + a.rz * r, b.x + b.rx * r, b.z + b.rz * r, 0.4, a.y - 3, a.y + high);
      });
    }),
  );
