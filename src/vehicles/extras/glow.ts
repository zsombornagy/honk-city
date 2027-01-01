import * as THREE from 'three';
import type { CarSpec } from '../catalog';
import { NO_PAINT } from '../splats';

export const glowLight = () =>
  new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
/** A soft light on the road, around the shadow of the car. */
export function glow({ length, width }: CarSpec, color: number): THREE.Mesh {
  const g = new THREE.PlaneGeometry(width * 2.3, length * 1.5, 12, 12).rotateX(-Math.PI / 2),
    at = g.attributes.position,
    c = new THREE.Color(color),
    colors: number[] = [];
  for (let i = 0; i < at.count; i++) {
    // Brightest below the sills, and nothing at the edge
    const d = Math.hypot(at.getX(i) / (width * 1.15), at.getZ(i) / (length * 0.75)),
      light = Math.max(0, 1 - d) ** 1.2;
    // How much light there is goes into the alpha: in a picture for the garage there is nothing behind it, and dark light would be a black patch.
    colors.push(c.r, c.g, c.b, light);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  const mesh = new THREE.Mesh(g, glowLight());
  mesh.name = NO_PAINT;
  mesh.position.y = 0.05;
  mesh.renderOrder = 2;
  return mesh;
}
