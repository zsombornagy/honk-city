import * as THREE from 'three';
import { Batch } from '../../graphics/batch';
import { CAR_CATALOG, type CarSpec } from '../catalog';

export const rimPaint = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.25, metalness: 0.55 });
/** Racing tyres are smooth, with a yellow ring, and bath soap is pink. */
export function tyreOn(kind: string | undefined, { id, wheelRadius }: CarSpec): THREE.BufferGeometry | undefined {
  if (kind !== 'race' && kind !== 'hard') return undefined;
  // Over the blocks of a knobbly tyre
  const r = wheelRadius + (CAR_CATALOG[id].wheels.tread ? 0.03 : 0);
  const b = new Batch(),
    w = CAR_CATALOG[id].wheels.width * (kind === 'race' ? 1.16 : 1.02),
    flat = Math.PI / 2;
  b.add(
    new THREE.CylinderGeometry(r * 1.006, r * 1.006, w * 0.9, 36, 1, true),
    kind === 'race' ? 0x141416 : 0xf2a9c4,
    0,
    0,
    0,
    0,
    0,
    flat,
  );
  for (const s of [-1, 1]) {
    // From the tread to the side
    b.add(
      new THREE.CylinderGeometry(s > 0 ? r * 0.93 : r * 1.006, s > 0 ? r * 1.006 : r * 0.93, w * 0.06, 36, 1, true),
      kind === 'race' ? 0x141416 : 0xf2a9c4,
      -s * w * 0.48,
      0,
      0,
      0,
      0,
      flat,
    );
    b.add(
      new THREE.TorusGeometry(r * 0.86, r * 0.032, 6, 36),
      kind === 'race' ? 0xffc93c : 0xfbe3ec,
      s * w * 0.49,
      0,
      0,
      0,
      flat,
    );
  }
  return b.geometry();
}
