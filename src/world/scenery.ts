import * as THREE from 'three';
import { makeRng, type Rng } from '../core/math';
import { Batch, canvasTexture } from '../graphics/batch';
import { surface } from '../graphics/textures';
import { ISLAND_HALF, type Layout, shore } from './plan';

/** A stone about two metres wide. */
export function rockShape(rng: Rng, detail: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail),
    at = g.attributes.position,
    v = new THREE.Vector3();
  // Flat faces, like split stone: everything outside of a few planes is pressed onto them.
  const planes = Array.from({ length: 11 }, () =>
    new THREE.Vector3(rng() - 0.5, rng() - 0.4, rng() - 0.5).normalize().multiplyScalar(0.62 + rng() * 0.3),
  );
  for (let i = 0; i < at.count; i++) {
    v.fromBufferAttribute(at, i);
    for (const p of planes) {
      const l = p.length(),
        over = v.dot(p) / l - l;
      if (over > 0) v.addScaledVector(p, -over / l);
    }
    at.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return new Batch().add(g, 0xffffff).geometry()!;
}
/** Rocks where the beach meets the sea. */
export function makeRocks(): THREE.Object3D {
  const rng = makeRng(17),
    v = new THREE.Vector3(),
    b = rockShape(rng, 3),
    count = 110,
    mesh = new THREE.InstancedMesh(b, surface('stucco'), count),
    m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    // In groups, always outside of the beach
    const group = Math.floor(i / 5),
      a = group * 2.39996 + (rng() - 0.5) * 0.05,
      out = ISLAND_HALF + 3.5 + rng() * 5,
      side = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
    let x = (Math.cos(a) / side) * out,
      z = (Math.sin(a) / side) * out;
    // The corners of the island are round.
    const push = shore(x, z) - (out - ISLAND_HALF),
      l = Math.hypot(x, z);
    x -= (x / l) * push;
    z -= (z / l) * push;
    const s = 0.5 + rng() * rng() * 2.4;
    q.setFromEuler(new THREE.Euler(rng() * 6.28, rng() * 6.28, rng() * 6.28));
    mesh.setMatrixAt(i, m.compose(v.set(x, -0.75, z), q, new THREE.Vector3(s, s * (0.7 + rng() * 0.4), s)));
    mesh.setColorAt(i, color.setHSL(0.09, 0.08, 0.3 + rng() * 0.18));
  }
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Wedges with arrows on top, to jump off. */
export function makeRamps(layout: Layout): THREE.Object3D[] {
  const all: THREE.Object3D[] = [];
  const tex = canvasTexture(128, 128, (c) => {
    c.fillStyle = '#ffc93c';
    c.fillRect(0, 0, 128, 128);
    c.fillStyle = '#e8562a';
    for (const y of [0, 64]) {
      c.beginPath();
      c.moveTo(0, y + 40);
      c.lineTo(64, y + 6);
      c.lineTo(128, y + 40);
      c.lineTo(128, y + 62);
      c.lineTo(64, y + 28);
      c.lineTo(0, y + 62);
      c.fill();
    }
  });
  const top = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 });
  const side = new THREE.MeshStandardMaterial({ color: 0x3f6fb0, roughness: 0.8 });
  for (const r of layout.ramps) {
    const s = new THREE.Shape([
      new THREE.Vector2(-r.l / 2, 0),
      new THREE.Vector2(r.l / 2, 0),
      new THREE.Vector2(r.l / 2, r.h),
    ]);
    const g = new THREE.Group();
    const wedge = new THREE.Mesh(
      new THREE.ExtrudeGeometry(s, { depth: r.w, bevelEnabled: false }).translate(0, 0, -r.w / 2),
      side,
    );
    const slope = Math.hypot(r.l, r.h);
    const deck = new THREE.Mesh(new THREE.PlaneGeometry(r.w, slope), top);
    deck.rotation.set(-Math.PI / 2, 0, -Math.PI / 2, 'YXZ');
    const tilt = new THREE.Group();
    tilt.add(deck);
    tilt.rotation.z = Math.atan2(r.h, r.l);
    tilt.position.y = r.h / 2 + 0.03;
    wedge.castShadow = wedge.receiveShadow = deck.receiveShadow = true;
    g.add(wedge, tilt);
    g.position.set(r.x, 0.05, r.z);
    // The wedge climbs towards +x.
    g.rotation.y = [-Math.PI / 2, 0, Math.PI / 2, Math.PI][r.facing];
    all.push(g);
  }
  return all;
}
