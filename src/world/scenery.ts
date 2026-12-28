import * as THREE from 'three';
import { Batch, canvasTexture } from '../graphics/batch';
import { plain } from './materials';
import type { Layout } from './plan';

/** Two kinds of trees, each drawn in one go no matter how many there are. */
export function makeTrees(layout: Layout): THREE.Object3D[] {
  const all: THREE.Object3D[] = [];
  const round = new Batch(),
    pine = new Batch();
  round.cylinder(0x8a5a3a, 0.22, 0.34, 2.4, 0, 0, 0, 7).add(new THREE.IcosahedronGeometry(1.9, 1), 0x4f9e48, 0, 3.6, 0);
  round
    .add(new THREE.IcosahedronGeometry(1.3, 1), 0x66b552, 0.9, 4.5, 0.4)
    .add(new THREE.IcosahedronGeometry(1.2, 1), 0x5cab4e, -0.9, 4.2, -0.5);
  pine.cylinder(0x7a4d33, 0.2, 0.3, 1.4, 0, 0, 0, 7);
  for (let i = 0; i < 3; i++)
    pine.add(new THREE.ConeGeometry(2 - i * 0.45, 2.3, 9), [0x2f7d4f, 0x388a57, 0x429660][i], 0, 2.2 + i * 1.35, 0);
  const m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    up = new THREE.Vector3(0, 1, 0);
  for (const [batch, isPine] of [
    [round, false],
    [pine, true],
  ] as const) {
    const list = layout.trees.filter((t) => t.pine === isPine);
    const mesh = new THREE.InstancedMesh(batch.geometry()!, plain, list.length);
    list.forEach((t, i) =>
      mesh.setMatrixAt(
        i,
        m.compose(
          new THREE.Vector3(t.x, 0.1, t.z),
          q.setFromAxisAngle(up, t.x * 7 + t.z),
          new THREE.Vector3(t.size, t.size, t.size),
        ),
      ),
    );
    mesh.castShadow = mesh.receiveShadow = true;
    all.push(mesh);
  }
  return all;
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
