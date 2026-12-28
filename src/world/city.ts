import * as THREE from 'three';
import { makeRng } from '../core/math';
import { Batch, FONT, canvasTexture } from './batch';
import {
  BLOCKS, BLOCK_HALF, CITY_HALF, ISLAND_CORNER, ISLAND_HALF, KERB, LAKE_RADIUS, PITCH, ROAD_HALF, roadAt,
  type Block, type Building, type Layout,
} from './layout';

const GRASS = 0x7cc25a, PAVING = 0xd9d2c5, PLAZA = 0xe8d9bd, SAND = 0xf3dfa8;

function islandShape(grow: number): THREE.Shape {
  const h = ISLAND_HALF + grow, r = ISLAND_CORNER + grow, s = new THREE.Shape();
  s.moveTo(-h + r, -h);
  s.lineTo(h - r, -h); s.absarc(h - r, -h + r, r, -Math.PI / 2, 0, false);
  s.lineTo(h, h - r); s.absarc(h - r, h - r, r, 0, Math.PI / 2, false);
  s.lineTo(-h + r, h); s.absarc(-h + r, h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-h, -h + r); s.absarc(-h + r, -h + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

const windows = () => canvasTexture(128, 128, (c) => {
  c.fillStyle = '#fff'; c.fillRect(0, 0, 128, 128);
  c.fillStyle = '#e4e0dc'; c.fillRect(0, 118, 128, 10);
  c.fillStyle = '#f8f8f8'; c.fillRect(26, 22, 76, 82);
  const g = c.createLinearGradient(0, 28, 0, 98);
  g.addColorStop(0, '#5f86a8'); g.addColorStop(1, '#9cc6dc');
  c.fillStyle = g; c.fillRect(32, 28, 64, 70);
  c.fillStyle = '#f8f8f8'; c.fillRect(61, 28, 5, 70);
  c.fillStyle = 'rgba(255,255,255,.35)';
  c.beginPath(); c.moveTo(36, 60); c.lineTo(58, 32); c.lineTo(58, 44); c.lineTo(36, 74); c.fill();
});

function sign(text: string, w: number, h: number, back: string, front = '#fff') {
  const tex = canvasTexture(512, Math.round((512 * h) / w), (c) => {
    const H = c.canvas.height;
    c.fillStyle = back; c.fillRect(0, 0, 512, H);
    c.strokeStyle = front; c.lineWidth = 6; c.strokeRect(9, 9, 494, H - 18);
    let size = H * 0.66;
    c.font = `700 ${size}px ${FONT}`;
    size *= Math.min(1, 460 / c.measureText(text).width);
    c.font = `700 ${size}px ${FONT}`;
    c.fillStyle = front; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, 256, H / 2 + size * 0.05);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }));
}
const css = (hex: number) => `#${hex.toString(16).padStart(6, '0')}`;

export class City {
  readonly group = new THREE.Group();
  private readonly plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  private readonly glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, map: windows() });
  private readonly water = new THREE.MeshStandardMaterial({ color: 0x3fb4d8, roughness: 0.18, metalness: 0.1 });
  private spray!: THREE.Points;

  constructor(private layout: Layout) {
    this.glass.map!.wrapS = this.glass.map!.wrapT = THREE.RepeatWrapping;
    this.terrain();
    this.roads();
    for (const b of layout.blocks) this.block(b);
    this.trees();
    this.ramps();
  }

  private put(mesh: THREE.Mesh | undefined, shadow = true) {
    if (!mesh) return;
    mesh.castShadow = shadow;
    this.group.add(mesh);
  }
  private slab(shape: THREE.Shape, y: number, hex: number) {
    const m = new THREE.Mesh(new THREE.ShapeGeometry(shape, 24), new THREE.MeshStandardMaterial({ color: hex, roughness: 1 }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    m.receiveShadow = true;
    this.group.add(m);
  }

  private terrain() {
    const sea = new THREE.Mesh(new THREE.CircleGeometry(1600, 48), this.water);
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -0.9;
    this.group.add(sea);
    this.slab(islandShape(5), -0.55, 0xd9c48c);
    this.slab(islandShape(0), 0.02, SAND);
    this.slab(islandShape(-12), 0.06, GRASS);
  }

  private roads() {
    const road = new Batch(), lines = new Batch();
    const len = CITY_HALF * 2 + ROAD_HALF * 2;
    for (let i = 0; i <= BLOCKS; i++) {
      road.box(0x5b5f6b, ROAD_HALF * 2, 0.1, len, roadAt(i), 0, 0);
      road.box(0x5b5f6b, len, 0.1, ROAD_HALF * 2, 0, 0.002, roadAt(i));
      for (let j = 0; j < BLOCKS; j++) {
        const mid = roadAt(j) + PITCH / 2;
        for (let k = -4; k <= 4; k++) {
          lines.box(0xf7f3e8, 0.22, 0.02, 2.6, roadAt(i), 0.1, mid + k * 5.2);
          lines.box(0xf7f3e8, 2.6, 0.02, 0.22, mid + k * 5.2, 0.1, roadAt(i));
        }
        for (const end of [-1, 1]) for (let k = -4; k <= 4; k++) {
          const at = mid + end * (BLOCK_HALF - 2.5);
          lines.box(0xf7f3e8, 0.75, 0.02, 2.6, roadAt(i) + k * 1.45, 0.1, at);
          lines.box(0xf7f3e8, 2.6, 0.02, 0.75, at, 0.1, roadAt(i) + k * 1.45);
        }
      }
    }
    for (const b of [road, lines]) {
      const m = b.mesh(this.plain, false)!;
      m.position.y = -0.02;
      this.group.add(m);
    }
  }

  private block(b: Block) {
    const flat = new Batch(), walls = new Batch();
    const S = BLOCK_HALF * 2, top = KERB + 0.08;
    const inner = b.kind === 'r' || b.kind === 'p' || b.kind === 'L' ? GRASS : b.kind === 'Y' ? 0xd2a673 : b.kind === 'F' ? PLAZA : 0xc9c3b8;
    flat.origin(b.x, 0, b.z);
    flat.box(0xb8b2a6, S, top - 0.02, S);
    flat.box(PAVING, S - 0.5, top - 0.01, S - 0.5);
    flat.box(inner, S - 7, top, S - 7);

    if (b.kind === 'p') {
      flat.box(PLAZA, 3.4, 0.01, S - 7, 0, top).box(PLAZA, S - 7, 0.012, 3.4, 0, top);
      flat.cylinder(PLAZA, 8, 8, 0.02, 0, top, 0, 28);
    } else if (b.kind === 'L') {
      flat.cylinder(SAND, LAKE_RADIUS + 1.6, LAKE_RADIUS + 1.6, 0.02, 0, top, 0, 36);
      const pond = new THREE.Mesh(new THREE.CircleGeometry(LAKE_RADIUS, 36), this.water);
      pond.rotation.x = -Math.PI / 2;
      pond.position.set(b.x, top + 0.04, b.z);
      this.group.add(pond);
    } else if (b.kind === 'F') {
      flat.cylinder(0xcfc3ae, 6, 6.2, 1, 0, 0, 0, 28);
      flat.cylinder(0x55c4e4, 5.4, 5.4, 0.05, 0, 0.98, 0, 28);
      flat.cylinder(0xcfc3ae, 0.6, 0.9, 3, 0, 0.8, 0).cylinder(0xcfc3ae, 2.4, 1, 0.5, 0, 3.4, 0, 20);
      this.fountain(b.x, b.z);
    } else if (b.kind === 'H') {
      flat.cylinder(0x8d929c, 8, 8, 0.03, 0, top, 18, 32);
      flat.box(0xffffff, 1.3, 0.03, 7, -2, top + 0.02, 18).box(0xffffff, 1.3, 0.03, 7, 2, top + 0.02, 18).box(0xffffff, 3, 0.03, 1.3, 0, top + 0.02, 18);
    } else if (b.kind === 'S') {
      for (let i = 0; i < 6; i++) flat.box([0xf2645a, 0xf5c542, 0x5ab0f2][i % 3], 1.8, 0.02, 1.8, 20, top, -6 + i * 2);
    }
    this.put(flat.mesh(this.plain, false), false);

    const solid = new Batch();
    for (const building of this.layout.buildings) {
      if (Math.abs(building.x - b.x) < BLOCK_HALF && Math.abs(building.z - b.z) < BLOCK_HALF) this.building(building, walls, solid);
    }
    this.put(walls.mesh(this.glass));
    this.put(solid.mesh(this.plain));
  }

  private building(b: Building, walls: Batch, solid: Batch) {
    const yaw = [0, Math.PI / 2, Math.PI, -Math.PI / 2][b.facing];
    walls.origin(b.x, KERB, b.z, yaw);
    solid.origin(b.x, KERB, b.z, yaw);
    const { w, d, h } = b, front = d / 2;
    const put = (mesh: THREE.Mesh, x: number, y: number, z: number) => {
      mesh.position.set(x, y, z).applyMatrix4(solid.at);
      mesh.rotation.y = yaw;
      this.group.add(mesh);
    };

    switch (b.kind) {
      case 'house':
        walls.facade(b.color, w, h, d, 0, 0, 0, 3);
        solid.roof(b.accent, w + 1, 2.8, d + 1.2, h);
        solid.box(b.accent, 1.5, 2.3, 0.2, 0, 0, front).ball(0xffd75a, 0.1, 0.5, 1.1, front + 0.13, 6);
        solid.box(0xb9b2a5, 2, 0.16, 1.4, 0, 0, front + 0.7).box(0x9a5a48, 0.8, 2, 0.8, w * 0.28, h + 0.9, -d * 0.18);
        break;
      case 'shop': {
        solid.box(b.color, w, 3.6, d);
        solid.box(0x35506a, w - 2.4, 2.3, 0.1, 0, 0.6, front).box(b.accent, 1.5, 2.6, 0.18, 0, 0, front);
        if (h > 5) walls.facade(b.color, w, h - 3.6, d, 0, 3.6);
        solid.box(b.accent, w + 0.4, 0.5, d + 0.4, 0, h);
        for (let i = 0; i < 8; i++) {
          solid.add(new THREE.BoxGeometry((w - 0.4) / 8, 0.12, 1.9), i % 2 ? 0xffffff : b.accent, -w / 2 + 0.2 + ((i + 0.5) * (w - 0.4)) / 8, 2.95, front + 0.85, 0.35);
        }
        put(sign(b.sign!, w - 3, 1.3, css(b.accent)), 0, 4.15, front + 0.08);
        break;
      }
      case 'tower': {
        solid.box(0x8b8378, w + 0.5, 3.2, d + 0.5).box(0x35506a, w - 3, 2.2, d + 0.7, 0, 0.4);
        walls.facade(b.color, w, h, d, 0, 3.2);
        solid.box(b.accent, w + 0.6, 0.9, d + 0.6, 0, h + 3.2);
        solid.box(0xc9c3b8, 4, 2, 3, -w * 0.2, h + 4.1, 0);
        if (h > 30) solid.cylinder(0xeeeeee, 0.1, 0.16, 7, w * 0.25, h + 4.1, 0, 6).ball(0xff4b3e, 0.4, w * 0.25, h + 11.2, 0, 8);
        else solid.cylinder(0xa8714a, 1.5, 1.5, 2.6, w * 0.22, h + 5.1, 0).add(new THREE.ConeGeometry(1.8, 1.2, 12), 0x7a4b33, w * 0.22, h + 8.3, 0);
        break;
      }
      case 'pizzeria': {
        solid.box(b.color, w, h, d).box(0x35506a, w - 8, 2.4, 0.1, 0, 0.8, front).box(b.accent, 2.2, 2.9, 0.2, 0, 0, front);
        for (let i = 0; i < 12; i++) solid.add(new THREE.BoxGeometry(w / 12, 0.12, 2.6), i % 2 ? 0xffffff : 0x3c9a52, -w / 2 + ((i + 0.5) * w) / 12, 3.5, front + 1.1, 0.35);
        put(sign(b.sign!, 13, 1.5, css(b.accent)), 0, 4.9, front + 0.08);
        solid.box(b.accent, w + 0.6, 0.6, d + 0.6, 0, h);
        // The pizza on the roof can be seen from far away.
        const y = h + 5.4;
        solid.cylinder(0x8b8378, 0.3, 0.3, 3, 0, h, 0);
        solid.add(new THREE.CylinderGeometry(4.6, 4.6, 0.6, 28), 0xd89a4a, 0, y, 0, Math.PI / 2 - 0.25);
        solid.add(new THREE.CylinderGeometry(4, 4, 0.7, 28), 0xffd25a, 0, y, 0.05, Math.PI / 2 - 0.25);
        const rng = makeRng(5);
        for (let i = 0; i < 9; i++) {
          const a = i * 2.4, r = 0.6 + rng() * 2.7;
          solid.add(new THREE.CylinderGeometry(0.62, 0.62, 0.85, 12), 0xc93a2b, Math.cos(a) * r, y + Math.sin(a) * r * 0.97, 0.05 - Math.sin(a) * r * 0.25, Math.PI / 2 - 0.25);
        }
        break;
      }
      case 'garage':
        solid.box(b.color, w, h, d).box(b.accent, w + 0.6, 0.8, d + 0.6, 0, h);
        for (const x of [-8.5, 0, 8.5]) {
          solid.box(0xeef2f5, 7, 4.2, 0.15, x, 0, front);
          for (let i = 1; i < 5; i++) solid.box(0xb9c4cc, 7, 0.1, 0.2, x, i * 0.84, front);
        }
        put(sign(b.sign!, 15, 1.6, '#2c3e57', css(b.accent)), 0, 5.7, front + 0.08);
        for (let i = 0; i < 3; i++) solid.add(new THREE.TorusGeometry(1.5, 0.6, 10, 18), 0x2d2d33, -9 + i * 0.3, h + 1.4 + i * 1.1, 0, Math.PI / 2);
        break;
      case 'hospital':
        walls.facade(b.color, w, h, d);
        solid.box(b.accent, w + 0.5, 0.7, d + 0.5, 0, h).box(0x35506a, 6, 3, 0.2, 0, 0, front).box(b.accent, 9, 0.4, 4, 0, 3.4, front + 1.5);
        solid.box(b.accent, 1.6, 5, 1.6, 0, h + 0.7, 0).box(b.accent, 5, 1.6, 1.6, 0, h + 2.4, 0);
        put(sign(b.sign!, 11, 1.6, '#ffffff', css(b.accent)), 0, 5, front + 0.08);
        break;
      case 'school':
        walls.facade(b.color, w, h, d);
        solid.roof(b.accent, w + 1, 3.4, d + 1.2, h).box(b.accent, 3, 2.8, 0.2, 0, 0, front);
        solid.box(b.color, 4.4, 6, 4.4, 0, h, 0).add(new THREE.ConeGeometry(3.7, 3, 4), b.accent, 0, h + 7.5, 0, 0, Math.PI / 4);
        solid.add(new THREE.CylinderGeometry(1.3, 1.3, 0.1, 20), 0xffffff, 0, h + 4.2, 2.25, Math.PI / 2);
        solid.box(0x222222, 0.14, 0.9, 0.05, 0, h + 4.2, 2.32).box(0x222222, 0.6, 0.14, 0.05, 0.25, h + 4.15, 2.32);
        put(sign(b.sign!, 9, 1.5, css(b.accent)), 0, 3.6, front + 0.08);
        break;
    }
  }

  private trees() {
    const round = new Batch(), pine = new Batch();
    round.cylinder(0x8a5a3a, 0.22, 0.34, 2.4, 0, 0, 0, 7).add(new THREE.IcosahedronGeometry(1.9, 1), 0x4f9e48, 0, 3.6, 0);
    round.add(new THREE.IcosahedronGeometry(1.3, 1), 0x66b552, 0.9, 4.5, 0.4).add(new THREE.IcosahedronGeometry(1.2, 1), 0x5cab4e, -0.9, 4.2, -0.5);
    pine.cylinder(0x7a4d33, 0.2, 0.3, 1.4, 0, 0, 0, 7);
    for (let i = 0; i < 3; i++) pine.add(new THREE.ConeGeometry(2 - i * 0.45, 2.3, 9), [0x2f7d4f, 0x388a57, 0x429660][i], 0, 2.2 + i * 1.35, 0);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (const [batch, isPine] of [[round, false], [pine, true]] as const) {
      const list = this.layout.trees.filter((t) => t.pine === isPine);
      const mesh = new THREE.InstancedMesh(batch.geometry()!, this.plain, list.length);
      list.forEach((t, i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(t.x, 0.1, t.z), q.setFromAxisAngle(up, t.x * 7 + t.z), new THREE.Vector3(t.size, t.size, t.size))));
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
    }
  }

  private ramps() {
    const tex = canvasTexture(128, 128, (c) => {
      c.fillStyle = '#ffc93c'; c.fillRect(0, 0, 128, 128);
      c.fillStyle = '#e8562a';
      for (const y of [0, 64]) { c.beginPath(); c.moveTo(0, y + 40); c.lineTo(64, y + 6); c.lineTo(128, y + 40); c.lineTo(128, y + 62); c.lineTo(64, y + 28); c.lineTo(0, y + 62); c.fill(); }
    });
    const top = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 });
    const side = new THREE.MeshStandardMaterial({ color: 0x3f6fb0, roughness: 0.8 });
    for (const r of this.layout.ramps) {
      const s = new THREE.Shape([new THREE.Vector2(-r.l / 2, 0), new THREE.Vector2(r.l / 2, 0), new THREE.Vector2(r.l / 2, r.h)]);
      const g = new THREE.Group();
      const wedge = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: r.w, bevelEnabled: false }).translate(0, 0, -r.w / 2), side);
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
      this.group.add(g);
    }
  }

  private fountain(x: number, z: number) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(140 * 3), 3));
    this.spray = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xe2f7ff, size: 0.35, transparent: true, opacity: 0.85 }));
    this.spray.position.set(x, 3.9, z);
    this.spray.frustumCulled = false;
    this.group.add(this.spray);
  }

  update(time: number) {
    const p = this.spray.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const t = (time * 0.7 + i / p.count) % 1.25, a = i * 2.39996, out = 1.1 + (i % 7) * 0.28;
      p.setXYZ(i, Math.cos(a) * out * t * 2, 5.2 * t - 6.2 * t * t, Math.sin(a) * out * t * 2);
    }
    p.needsUpdate = true;
  }
}
