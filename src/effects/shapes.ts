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

/** The arrow at the top of the screen: always visible, with a white edge. */
export function arrowMesh(): THREE.Mesh {
  const s = new THREE.Shape(
    [
      [0, 1.1],
      [0.95, 0],
      [0.38, 0],
      [0.38, -1],
      [-0.38, -1],
      [-0.38, 0],
      [-0.95, 0],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
  );
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2 })
    .center()
    .rotateX(Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xf2553d, depthTest: false, transparent: true }));
  const edge = new THREE.Mesh(
    g.clone().scale(1.22, 0.5, 1.2),
    new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true }),
  );
  edge.renderOrder = 10;
  m.renderOrder = 11;
  m.add(edge);
  return m;
}
