import * as THREE from 'three';
import { makeRng } from '../core/math';
import { canvasTexture } from '../graphics/batch';

export type DecalKind =
  | 'edge'
  | 'corner'
  | 'blob'
  | 'crack'
  | 'cracks'
  | 'patch'
  | 'stain'
  | 'manhole'
  | 'drain'
  | 'skid'
  | 'leaves'
  | 'arrow';
const KINDS: DecalKind[] = [
  'edge',
  'corner',
  'blob',
  'crack',
  'cracks',
  'patch',
  'stain',
  'manhole',
  'drain',
  'skid',
  'leaves',
  'arrow',
];
const CELL = 256,
  SIDE = 4;

function drawAll(c: CanvasRenderingContext2D) {
  const rng = makeRng(9);
  const in_ = (kind: DecalKind, draw: () => void) => {
    const i = KINDS.indexOf(kind);
    c.save();
    c.translate((i % SIDE) * CELL, Math.floor(i / SIDE) * CELL);
    c.beginPath();
    c.rect(0, 0, CELL, CELL);
    c.clip();
    draw();
    c.restore();
  };
  const soft = (g: CanvasGradient, strength: number) => {
    for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, `rgba(8,10,16,${strength * (1 - i / 8) ** 2})`);
    c.fillStyle = g;
    c.fillRect(0, 0, CELL, CELL);
  };
  // The shade at the foot of a wall: dark at the bottom edge of the picture
  in_('edge', () => soft(c.createLinearGradient(0, CELL, 0, 0), 0.62));
  in_('corner', () => soft(c.createRadialGradient(0, CELL, 0, 0, CELL, CELL), 0.62));
  in_('blob', () => soft(c.createRadialGradient(128, 128, 10, 128, 128, 126), 0.8));

  const crack = (x: number, y: number, dir: number, length: number, width: number) => {
    c.strokeStyle = `rgba(14,15,18,${0.55 + rng() * 0.3})`;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(x, y);
    for (let i = 0; i < length; i++) {
      dir += (rng() - 0.5) * 0.9;
      x += Math.cos(dir) * 7;
      y += Math.sin(dir) * 7;
      c.lineTo(x, y);
      if (width > 1 && rng() < 0.13) {
        c.stroke();
        crack(x, y, dir + (rng() < 0.5 ? 1 : -1), length * 0.35, width * 0.6);
        c.lineWidth = width;
        c.beginPath();
        c.moveTo(x, y);
      }
    }
    c.stroke();
  };
  in_('crack', () => crack(16, 128, 0, 31, 2.4));
  in_('cracks', () => {
    for (let i = 0; i < 9; i++) crack(70 + rng() * 116, 70 + rng() * 116, rng() * 6.3, 10, 1.8);
  });
  in_('patch', () => {
    c.fillStyle = 'rgba(28,29,33,.5)';
    c.fillRect(20, 30, 216, 196);
    c.strokeStyle = 'rgba(8,8,10,.75)';
    c.lineWidth = 5;
    c.strokeRect(20, 30, 216, 196);
  });
  in_('stain', () => {
    for (let i = 0; i < 26; i++) {
      const x = 128 + (rng() - 0.5) * 110,
        y = 128 + (rng() - 0.5) * 110,
        r = 12 + rng() * 34,
        g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(12,12,16,.22)');
      g.addColorStop(1, 'rgba(12,12,16,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, CELL, CELL);
    }
  });
  in_('manhole', () => {
    const ring = (r: number, color: string) => {
      c.fillStyle = color;
      c.beginPath();
      c.arc(128, 128, r, 0, 7);
      c.fill();
    };
    ring(122, 'rgba(10,10,12,.6)');
    ring(114, '#5b5d63');
    ring(104, '#2d2f34');
    ring(99, '#55585e');
    c.save();
    c.beginPath();
    c.arc(128, 128, 94, 0, 7);
    c.clip();
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        c.fillStyle = (x + y) % 2 ? '#3a3d43' : '#6b6e75';
        c.fillRect(32 + x * 12 + 1, 32 + y * 12 + 1, 10, 10);
      }
    c.restore();
    c.fillStyle = '#4b4e54';
    c.fillRect(84, 112, 88, 32);
    c.fillStyle = '#85888f';
    c.font = '700 26px Fredoka, system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('HONK', 128, 130);
  });
  in_('drain', () => {
    c.fillStyle = '#4b4e54';
    c.fillRect(10, 50, 236, 156);
    c.fillStyle = '#0d0e11';
    for (let i = 0; i < 9; i++) c.fillRect(24 + i * 24, 64, 13, 128);
    c.fillStyle = '#4b4e54';
    c.fillRect(20, 122, 216, 10);
  });
  in_('skid', () => {
    for (const y of [70, 186]) {
      const g = c.createLinearGradient(0, 0, CELL, 0);
      g.addColorStop(0, 'rgba(12,12,14,0)');
      g.addColorStop(0.3, 'rgba(12,12,14,.55)');
      g.addColorStop(0.8, 'rgba(12,12,14,.4)');
      g.addColorStop(1, 'rgba(12,12,14,0)');
      c.fillStyle = g;
      for (const o of [-9, 0, 9]) c.fillRect(0, y + o - 3.5, CELL, 7);
    }
  });
  in_('leaves', () => {
    for (let i = 0; i < 60; i++) {
      c.save();
      c.translate(20 + rng() * 216, 20 + rng() * 216);
      c.rotate(rng() * 6.3);
      c.fillStyle = ['#b98a3a', '#8f9a3f', '#a8622f', '#c9a94a', '#6f8a3a'][Math.floor(rng() * 5)];
      c.beginPath();
      c.ellipse(0, 0, 6, 2.8, 0, 0, 7);
      c.fill();
      c.restore();
    }
  });
  in_('arrow', () => {
    c.fillStyle = 'rgba(247,243,232,.82)';
    c.fillRect(112, 100, 32, 146);
    c.beginPath();
    c.moveTo(128, 6);
    c.lineTo(188, 110);
    c.lineTo(68, 110);
    c.fill();
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 260; i++) c.fillRect(60 + rng() * 136, rng() * CELL, 1 + rng() * 5, 1 + rng() * 5);
  });
}

let material: THREE.MeshStandardMaterial | undefined;
export function decalMaterial() {
  material ??= new THREE.MeshStandardMaterial({
    map: canvasTexture(CELL * SIDE, CELL * SIDE, drawAll),
    transparent: true,
    depthWrite: false,
    roughness: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  return material;
}

/** Flat pictures on the ground: cracks, manholes, and the shade where a wall meets the pavement. */
export class Decals {
  private pos: number[] = [];
  private uv: number[] = [];
  /** `w` along x and `d` along z, before it is turned. The upper edge of the picture points to -z. */
  add(kind: DecalKind, x: number, y: number, z: number, w: number, d: number, yaw = 0) {
    const i = KINDS.indexOf(kind),
      s = Math.sin(yaw),
      c = Math.cos(yaw),
      // A small distance to the neighbour, because blurred pictures reach over their edge.
      u = (t: number) => ((i % SIDE) + 0.015 + t * 0.97) / SIDE,
      v = (t: number) => 1 - (Math.floor(i / SIDE) + 0.015 + (1 - t) * 0.97) / SIDE;
    for (const [a, b] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 1],
    ]) {
      const px = (a - 0.5) * w,
        pz = (0.5 - b) * d;
      this.pos.push(x + px * c + pz * s, y, z - px * s + pz * c);
      this.uv.push(u(a), v(b));
    }
    return this;
  }
  /** Soft shade all around a box that stands on the ground. */
  shade(x: number, y: number, z: number, w: number, d: number, reach: number, yaw = 0) {
    const s = Math.sin(yaw),
      c = Math.cos(yaw);
    const at = (kind: DecalKind, ox: number, oz: number, dw: number, dd: number, turn: number) =>
      this.add(kind, x + ox * c + oz * s, y, z - ox * s + oz * c, dw, dd, yaw + turn);
    const hx = w / 2,
      hz = d / 2,
      r = reach / 2;
    at('edge', 0, -hz - r, w, reach, 0);
    at('edge', 0, hz + r, w, reach, Math.PI);
    at('edge', hx + r, 0, d, reach, -Math.PI / 2);
    at('edge', -hx - r, 0, d, reach, Math.PI / 2);
    at('corner', hx + r, -hz - r, reach, reach, 0);
    at('corner', -hx - r, -hz - r, reach, reach, Math.PI / 2);
    at('corner', -hx - r, hz + r, reach, reach, Math.PI);
    at('corner', hx + r, hz + r, reach, reach, -Math.PI / 2);
    return this;
  }
  mesh(): THREE.Mesh | undefined {
    if (!this.pos.length) return undefined;
    const g = new THREE.BufferGeometry(),
      up = new Float32Array(this.pos.length);
    for (let i = 1; i < up.length; i += 3) up[i] = 1;
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(up, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    const m = new THREE.Mesh(g, decalMaterial());
    m.receiveShadow = true;
    return m;
  }
}
