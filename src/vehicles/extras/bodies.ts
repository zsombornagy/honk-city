import * as THREE from 'three';
import type { Batch } from '../../graphics/batch';
import { CAR_CATALOG, type CarSpec } from '../catalog';
import type { Flank, Nose, Surface } from './surface';

const IRON = 0x6f757c,
  RIVET = 0xb4b9be,
  STEEL = 0xc4c9ce,
  TAPE = 0xf0dfae;
/** Plates with rivets on both sides and on the roof, and a ram in front. */
export function ironOn(
  b: Batch,
  at: Surface,
  over: Surface,
  flank: Flank,
  nose: Nose,
  { id, length, width, wheelRadius }: CarSpec,
) {
  const between = (length * 0.32 - wheelRadius - 0.14) * 2,
    { sill } = CAR_CATALOG[id].body,
    low = Math.max(wheelRadius * 0.85, sill + 0.06);
  const n = Math.max(2, Math.round(between / 0.75)),
    each = between / n;
  for (let i = 0; i < n; i++) {
    const z = -between / 2 + (i + 0.5) * each,
      // On the widest place behind the plate
      wide = Math.max(
        ...[0.05, 0.18, 0.31].flatMap((h) => [-0.4, 0, 0.4].map((e) => flank(low + h, z + e * each) ?? 0)),
      );
    if (!wide) continue;
    for (const s of [-1, 1]) {
      const x = s * (wide + 0.005);
      b.soft(i % 2 ? IRON : 0x62686f, 0.05, 0.36, each - 0.03, x, low, z, 0.012);
      for (const e of [-1, 1])
        for (const h of [0.05, 0.31]) b.ball(RIVET, 0.02, x + s * 0.028, low + h, z + e * (each / 2 - 0.07), 6);
    }
  }
  // Over the roof, where it is highest
  let top = 0;
  for (let k = -1.2; k <= 0.8; k += 0.1) if ((at(0, k) ?? 0) > (at(0, top) ?? 0) + 0.01) top = k;
  // On what stands there already, if that is as flat and as large as the plate. Not on a sign, and not on a giant ice cream.
  const roof = at(0, top) ?? 1.2,
    above = over(0, top) ?? roof,
    flat = [-1, 1].every((s) =>
      [-1, 1].every((e) => Math.abs((over(s * width * 0.2, top + e * 0.2) ?? 0) - above) < 0.06),
    ),
    y = flat && above - roof < 0.35 ? above : roof;
  b.soft(IRON, width * 0.5, 0.035, 0.5, 0, y - 0.005, top, 0.012);
  for (const s of [-1, 1]) for (const e of [-1, 1]) b.ball(RIVET, 0.022, s * width * 0.21, y + 0.03, top + e * 0.19, 6);
  // The ram: a beam with teeth, held by two arms
  const beam = Math.max(wheelRadius + 0.1, sill + 0.2),
    front = Math.max(...[0, 0.3, 0.6].map((k) => nose((width / 2) * k, beam) ?? length / 2 - 0.1)) + 0.07;
  b.soft(IRON, width * 0.92, 0.2, 0.13, 0, beam - 0.1, front, 0.03);
  for (const s of [-1, 1]) b.box(0x3c4046, 0.1, 0.1, 0.4, s * width * 0.28, beam - 0.05, front - 0.22);
  for (let i = 0; i < 5; i++)
    b.add(new THREE.ConeGeometry(0.06, 0.2, 7), STEEL, ((i - 2) * width * 0.84) / 4.6, beam, front + 0.15, Math.PI / 2);
}
/** A body of paper: it is held together with sticky tape, more or less straight. */
export function tapeOn(b: Batch, at: Surface, flank: Flank, { id, length, width, wheelRadius }: CarSpec) {
  const low = Math.max(wheelRadius * 1.4, CAR_CATALOG[id].body.sill + 0.28);
  const strip = (x: number, z: number, long: number, turn: number) => {
    const parts = 6;
    for (let i = 0; i < parts; i++) {
      // In short pieces, so that it follows the car
      const k = ((i + 0.5) / parts - 0.5) * long,
        px = x + Math.cos(turn) * k,
        pz = z - Math.sin(turn) * k,
        y = at(px, pz, true);
      if (y !== undefined) b.box(TAPE, long / parts + 0.012, 0.014, 0.12, px, y + 0.005, pz, turn);
    }
  };
  for (const [x, z, turn] of [
    [0.25, 0.36, 0.5],
    [0.12, 0.3, -0.8],
    [-0.3, 0.02, 0.9],
    [0.2, -0.06, -0.35],
    [-0.1, -0.3, 0.4],
    [-0.28, 0.38, 1.4],
    [-0.1, 0.4, -0.5],
    [0.15, -0.42, -0.9],
    [-0.12, -0.44, 0.7],
  ])
    strip(x * width, z * length, 0.6, turn);
  // Crosses on the doors, as on a knee
  for (const z of [0.1, -0.08]) {
    const wide = flank(low, z * length);
    if (!wide) continue;
    for (const s of [-1, 1])
      for (const turn of [0.75, -0.75])
        b.add(new THREE.BoxGeometry(0.014, 0.1, 0.5), TAPE, s * (wide + 0.006), low, z * length, turn);
  }
}
