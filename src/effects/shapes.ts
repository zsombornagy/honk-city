import * as THREE from 'three';

/** A golden star to find. */
export function starMesh(): THREE.Mesh {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 + Math.PI / 2,
      r = i % 2 ? 0.48 : 1;
    if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.2,
    bevelSize: 0.1,
    bevelThickness: 0.12,
    bevelSegments: 2,
  }).center();
  const m = new THREE.Mesh(
    g,
    new THREE.MeshStandardMaterial({ color: 0xffd23e, emissive: 0xffa800, emissiveIntensity: 0.55, roughness: 0.3 }),
  );
  m.castShadow = true;
  return m;
}
