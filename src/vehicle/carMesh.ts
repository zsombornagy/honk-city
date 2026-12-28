import * as THREE from 'three';
import { Batch, FONT, canvasTexture } from '../world/batch';
import { Cockpit } from './cockpit';
import { Dents } from './dents';
import { DARK, PAINT, bodyGeometry, cabinGeometry, curve, pebble, tyreProfile, type BodyShape, type CabinShape } from './loft';
import type { BodyKind, CarSpec } from './specs';

const CHROME = 0xdfe4ea, BLACK = 0x15161a, PLASTIC = 0x2a2c31, LAMP = 0xf4f8ff, AMBER = 0xff9a2e;

interface Shape { body: BodyShape; cabin?: Omit<CabinShape, 'low'> & { low: { back: number; front: number; w: number } } }
/** Where the driver sits and what is around: used for the view from inside. */
export interface Seat { eye: [number, number, number]; cowl: number; cowlY: number; half: number; roof: number; header: number; belt: number }
const wheelsAt = (spec: CarSpec) => [-spec.length * 0.32, spec.length * 0.32];

function shapeOf(spec: CarSpec): Shape {
  const r = spec.wheelRadius, base = { wheels: wheelsAt(spec), wheelY: r, arch: r + 0.06 };
  switch (spec.id) {
    case 'bean': return {
      body: { ...base, sill: 0.21, radius: 0.13, flare: 0.045, nose: 0.42, gaps: [-0.62, 0.62, 1.02],
        top: [[-1.75, 0.86], [-1.45, 0.97], [0.5, 0.98], [0.95, 0.94], [1.4, 0.83], [1.75, 0.66]],
        width: [[-1.75, 0.8], [-1.1, 0.87], [0, 0.85], [1.1, 0.87], [1.75, 0.76]] },
      cabin: { low: { back: -1.62, front: 0.92, w: 0.78 }, high: { back: -1.22, front: 0.08, w: 0.6, y: 1.47 }, crown: 0.07, windows: [[0.05, 0.55], [0.6, 0.86]] },
    };
    case 'pickup': return {
      body: { ...base, sill: 0.4, radius: 0.1, flare: 0.05, nose: 0.22, trim: true, gaps: [-0.78, 0.08, 1.05],
        top: [[-2.35, 1.12], [0.9, 1.13], [1.35, 1.12], [2.05, 1.06], [2.35, 0.95]],
        width: [[-2.35, 0.95], [-1.5, 0.98], [0, 0.97], [1.5, 0.98], [2.35, 0.92]],
        cover: (z, across) => (z < -0.84 && z > -2.22 && across < 0.98 ? DARK : PAINT) },
      cabin: { low: { back: -0.74, front: 1.2, w: 0.9 }, high: { back: -0.6, front: 0.48, w: 0.74, y: 1.82 }, crown: 0.06, windows: [[0.05, 0.53], [0.58, 0.93]] },
    };
    case 'icecream': return {
      body: { ...base, sill: 0.3, radius: 0.2, flare: 0.03, nose: 0.2, gaps: [0.42, 1.2],
        top: [[-2.3, 2.3], [-2.1, 2.36], [0.9, 2.38], [1.08, 2.3], [1.56, 1.3], [1.95, 1.14], [2.3, 0.94]],
        width: [[-2.3, 0.98], [0, 1], [1.4, 0.99], [2.3, 0.9]],
        cover: (z, across) => (z > 1.14 && z < 1.5 && across < 0.95 ? 1 : PAINT), window: [0.6, 1.12, 1.4, 1.96] },
    };
    case 'rocket': return {
      body: { ...base, arch: r + 0.04, sill: 0.15, radius: 0.08, flare: 0.05, nose: 0.5, gaps: [-0.52, 0.62],
        top: [[-2.15, 0.8], [-1.7, 0.9], [-1, 0.87], [0.4, 0.83], [1.35, 0.84], [1.8, 0.68], [2.15, 0.46]],
        width: [[-2.15, 0.9], [-1.4, 0.98], [-0.2, 0.9], [1.35, 0.96], [2.15, 0.84]] },
      cabin: { low: { back: -1.62, front: 1.0, w: 0.76 }, high: { back: -0.72, front: 0.02, w: 0.55, y: 1.12 }, crown: 0.05, windows: [[0.06, 0.6], [0.64, 0.8]] },
    };
    case 'monster': return {
      body: { ...base, sill: 1.56, radius: 0.1, flare: 0.06, nose: 0.2, trim: true, arch: r + 0.1, gaps: [-0.45, 0.5],
        top: [[-2.3, 2.34], [0.7, 2.36], [1.3, 2.34], [2, 2.27], [2.3, 2.14]],
        width: [[-2.3, 0.95], [0, 0.99], [2.3, 0.92]],
        cover: (z, across) => (z < -1.05 && z > -2.18 && across < 0.98 ? DARK : PAINT) },
      cabin: { low: { back: -0.98, front: 1.0, w: 0.9 }, high: { back: -0.8, front: 0.32, w: 0.74, y: 3.0 }, crown: 0.06, windows: [[0.05, 0.55], [0.6, 0.92]] },
    };
  }
}

const glass = new THREE.MeshPhysicalMaterial({ color: 0x0d1a24, roughness: 0.06, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.5 });
const dark = new THREE.MeshStandardMaterial({ color: BLACK, roughness: 0.75 });
const detail = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
const shiny = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0.75, envMapIntensity: 1.3 });
const lamps = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.1, emissive: 0xffffff, emissiveIntensity: 0.12 });
const headliner = new THREE.MeshStandardMaterial({ color: 0x6d6a66, roughness: 0.95, side: THREE.BackSide, envMapIntensity: 0.4 });
const edges = new THREE.MeshStandardMaterial({ color: 0x191a1e, roughness: 0.9, side: THREE.BackSide, envMapIntensity: 0.3 });
const nothing = new THREE.MeshBasicMaterial({ visible: false });
let plate: THREE.MeshStandardMaterial | undefined;
const plateMaterial = () => (plate ??= new THREE.MeshStandardMaterial({
  roughness: 0.5,
  map: canvasTexture(256, 64, (c) => {
    c.fillStyle = '#f7f7f2'; c.fillRect(0, 0, 256, 64); c.fillStyle = '#2456b0'; c.fillRect(0, 0, 26, 64);
    c.strokeStyle = '#222'; c.lineWidth = 4; c.strokeRect(2, 2, 252, 60);
    c.fillStyle = '#1a1a1a'; c.font = `700 48px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('HONK 42', 142, 35);
  }),
}));

interface Parts { shell: THREE.BufferGeometry; cabin?: THREE.BufferGeometry; painted?: THREE.BufferGeometry; detail: THREE.BufferGeometry; shiny: THREE.BufferGeometry; lamps: THREE.BufferGeometry; brakes: THREE.BufferGeometry; plates: THREE.BufferGeometry; wheel: THREE.BufferGeometry; rim: THREE.BufferGeometry; windows?: THREE.BufferGeometry; seat: Seat }
const cache = new Map<BodyKind, Parts>();

/** All cars of a kind share their shapes, only the paint differs. */
function partsOf(spec: CarSpec): Parts {
  const known = cache.get(spec.id);
  if (known) return known;
  const { body, cabin } = shapeOf(spec), top = curve(body.top), width = curve(body.width);
  const plain = new Batch(), metal = new Batch(), lamp = new Batch(), brake = new Batch(), painted = new Batch(), plates = new Batch(), panes = new Batch();
  const front = body.top.at(-1)![0], back = -front, id = spec.id;
  const tall = id === 'monster', w = width(0);
  const both = (f: (s: 1 | -1) => void) => { f(1); f(-1); };

  // Underside and the dark inside of the wheel arches.
  for (let i = 0, n = 12, l = (spec.length * 0.94) / n; i < n; i++) {
    const z = (i + 0.5 - n / 2) * l, low = Math.min(top(z - l), top(z), top(z + l));
    plain.box(BLACK, w * 1.3, Math.min(low - 0.14, spec.wheelRadius + body.wheelY + 0.18) - body.sill, l, 0, body.sill + 0.02, z);
  }

  const noseY = (body.sill + top(front)) / 2;
  // Mirrors, door handles, wipers
  const mz = cabin ? cabin.low.front - 0.42 : 1.22, my = cabin ? top(mz) + 0.12 : 1.5, mx = (cabin ? cabin.low.w : width(mz)) + 0.05;
  both((s) => {
    plain.add(new THREE.BoxGeometry(0.16, 0.035, 0.05), PLASTIC, s * mx, my - 0.05, mz);
    (id === 'icecream' ? plain : painted).add(pebble(0.13, tall || id === 'icecream' ? 0.3 : 0.15, 0.17), PLASTIC, s * (mx + 0.13), my, mz);
    metal.add(pebble(0.1, 0.11, 0.02), CHROME, s * (mx + 0.13), my, mz - 0.085);
    for (const g of body.gaps.slice(0, id === 'icecream' || id === 'bean' || id === 'rocket' ? 1 : 2)) metal.add(pebble(0.035, 0.035, 0.17), id === 'rocket' ? BLACK : CHROME, s * (width(g) + 0.02), top(g) - 0.24, g + 0.14);
  });
  if (cabin) for (const x of [-0.28, 0.22]) plain.add(new THREE.BoxGeometry(0.5, 0.012, 0.02), BLACK, x, top(cabin.low.front) + 0.075, cabin.low.front - 0.02, 0, 0, 0.12);

  const plateAt = (y: number, z: number, turn: number) => plates.add(new THREE.PlaneGeometry(0.5, 0.125), 0xffffff, 0, y, z, 0, turn);

  switch (id) {
    case 'bean':
      both((s) => {
        metal.add(new THREE.TorusGeometry(0.15, 0.022, 8, 24), CHROME, s * 0.52, 0.66, front - 0.06, 0, s * 0.3);
        lamp.add(new THREE.SphereGeometry(0.15, 18, 10, 0, 6.3, 0, 1.4).rotateX(Math.PI / 2).scale(1, 1, 0.55), LAMP, s * 0.52, 0.66, front - 0.09, 0, s * 0.3);
        lamp.add(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 14), AMBER, s * 0.5, 0.42, front + 0.01, Math.PI / 2);
        brake.add(pebble(0.11, 0.3, 0.09), 0xffffff, s * 0.58, 0.74, back + 0.01, 0, -s * 0.5);
      });
      metal.add(pebble(0.62, 0.035, 0.05), CHROME, 0, 0.6, front + 0.01).add(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 18), 0xc0392b, 0, 0.66, front + 0.005, Math.PI / 2);
      plain.add(pebble(0.95, 0.12, 0.06, 5), BLACK, 0, 0.34, front - 0.01);
      metal.add(pebble(1.25, 0.05, 0.06), CHROME, 0, 0.48, back - 0.01).add(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 10), CHROME, 0.42, 0.2, back + 0.02, Math.PI / 2);
      plateAt(0.36, front + 0.03, 0); plateAt(0.6, back - 0.012, Math.PI);
      break;
    case 'rocket':
      both((s) => {
        lamp.add(pebble(0.34, 0.07, 0.3), LAMP, s * 0.55, 0.62, front - 0.26, 0.5, s * 0.45);
        plain.add(pebble(0.36, 0.15, 0.1, 5), BLACK, s * 0.46, 0.28, front - 0.03, 0, s * 0.35);
        brake.add(pebble(0.46, 0.05, 0.06), 0xffffff, s * 0.42, 0.68, back + 0.0);
        plain.add(pebble(0.07, 0.2, 0.42, 4), BLACK, s * 0.92, 0.56, -0.86);
        metal.add(new THREE.TorusGeometry(0.07, 0.016, 8, 18), CHROME, s * 0.3, 0.32, back - 0.03).add(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 14), BLACK, s * 0.3, 0.32, back - 0.01, Math.PI / 2);
        plain.box(BLACK, 0.05, 0.24, 0.16, s * 0.62, 0.88, back + 0.24);
        painted.add(pebble(0.03, 0.17, 0.34), 0, s * 0.88, 1.16, back + 0.18);
      });
      painted.add(pebble(1.76, 0.045, 0.32, 5), 0, 0, 1.13, back + 0.19, 0.1);
      plain.add(pebble(0.7, 0.12, 0.08, 5), BLACK, 0, 0.25, front - 0.01).box(BLACK, 1.5, 0.03, 0.3, 0, 0.13, front - 0.18);
      for (let i = -2; i <= 2; i++) plain.box(BLACK, 0.025, 0.12, 0.3, i * 0.18, 0.16, back + 0.12);
      for (let i = 0; i < 4; i++) plain.add(new THREE.BoxGeometry(0.75, 0.012, 0.05), BLACK, 0, 0.952 - i * 0.008, -1.68 - i * 0.09);
      plateAt(0.5, back - 0.012, Math.PI);
      break;
    case 'pickup': case 'monster': {
      const y = noseY + (tall ? 0.03 : 0.06), h = tall ? 0.34 : 0.3;
      plain.add(pebble(1.12, h, 0.08, 6), BLACK, 0, y, front - 0.01);
      for (let i = 0; i < 4; i++) metal.box(CHROME, 1.02, 0.022, 0.03, 0, y - h / 2 + 0.05 + i * (h - 0.1) / 3, front + 0.03);
      metal.add(pebble(0.2, 0.1, 0.03), CHROME, 0, y, front + 0.045);
      both((s) => {
        lamp.add(pebble(0.22, 0.2, 0.12, 4), LAMP, s * 0.68, y + 0.02, front - 0.02, 0, s * 0.25).add(pebble(0.06, 0.18, 0.13, 4), AMBER, s * 0.81, y + 0.02, front - 0.06, 0, s * 0.5);
        brake.add(pebble(0.13, 0.36, 0.07, 5), 0xffffff, s * 0.78, y + 0.03, back - 0.005);
      });
      const by = body.sill + 0.1;
      (tall ? plain : metal).add(pebble(1.86, 0.19, 0.2, 6), tall ? PLASTIC : CHROME, 0, by, front + 0.04).add(pebble(1.8, 0.17, 0.18, 6), tall ? PLASTIC : CHROME, 0, by, back - 0.04);
      plain.add(new THREE.BoxGeometry(1.36, 0.012, 0.012), BLACK, 0, top(back) - 0.1, back - 0.004).add(pebble(0.24, 0.05, 0.03), BLACK, 0, top(back) - 0.17, back - 0.008);
      plateAt(by, front + 0.145, 0); plateAt(by, back - 0.135, Math.PI);
      if (!tall) both((s) => { metal.add(new THREE.CylinderGeometry(0.035, 0.035, 1.7, 10), CHROME, s * 0.99, 0.38, 0, Math.PI / 2); plain.add(new THREE.CylinderGeometry(0.018, 0.018, 1.1, 8), PLASTIC, s * 0.66, 1.9, -0.06, Math.PI / 2); });
      else {
        // Ladder frame, axles, springs and a light bar.
        both((s) => {
          plain.box(PLASTIC, 0.12, 0.16, 4, s * 0.42, 1.3, 0);
          for (const z of body.wheels) {
            metal.add(new THREE.CylinderGeometry(0.05, 0.05, 0.75, 10), 0xd9a021, s * 0.62, 1.25, z, 0.25, 0, s * 0.25);
            for (let i = 0; i < 5; i++) metal.add(new THREE.TorusGeometry(0.1, 0.018, 6, 14), 0xc0392b, s * (0.66 - i * 0.02), 1.05 + i * 0.1, z, Math.PI / 2);
            plain.add(new THREE.CylinderGeometry(0.04, 0.04, 1.3, 8), PLASTIC, s * 0.36, 0.95, z * 0.6, Math.PI / 2 - 0.12);
          }
          metal.add(new THREE.CylinderGeometry(0.07, 0.07, 0.95, 12), CHROME, s * 0.84, 2.77, -1.12);
        });
        for (const z of body.wheels) plain.add(new THREE.CylinderGeometry(0.09, 0.09, 2, 12), PLASTIC, 0, 0.85, z, 0, 0, Math.PI / 2).ball(PLASTIC, 0.24, 0, 0.85, z, 14);
        plain.box(PLASTIC, 1.3, 0.05, 0.08, 0, 3.09, 0.2);
        for (const x of [-0.5, -0.17, 0.17, 0.5]) { plain.add(new THREE.CylinderGeometry(0.12, 0.09, 0.13, 16), BLACK, x, 3.22, 0.2, Math.PI / 2); lamp.add(new THREE.CylinderGeometry(0.105, 0.105, 0.02, 16), 0xfff3c4, x, 3.22, 0.272, Math.PI / 2); }
      }
      break;
    }
    case 'icecream': {
      both((s) => {
        metal.add(new THREE.TorusGeometry(0.14, 0.02, 8, 24), CHROME, s * 0.6, 0.72, front + 0.01);
        lamp.add(new THREE.SphereGeometry(0.135, 18, 10, 0, 6.3, 0, 1.5).rotateX(Math.PI / 2).scale(1, 1, 0.4), LAMP, s * 0.6, 0.72, front - 0.01).add(pebble(0.12, 0.06, 0.05), AMBER, s * 0.6, 0.52, front);
        brake.add(pebble(0.1, 0.34, 0.05, 5), 0xffffff, s * 0.76, 0.86, back - 0.005);
        // Cab window, serving hatch with counter and awning, coloured stripes
        panes.add(pebble(0.03, 0.66, 0.6, 7), BLACK, s * 1.022, 1.68, 0.86).add(pebble(0.035, 0.6, 0.54, 7), 0x1b2c3a, s * 1.026, 1.68, 0.86);
        plain.add(pebble(0.03, 0.86, 1.66, 9), 0xf6f6f2, s * 1.022, 1.62, -0.85); metal.add(pebble(0.035, 0.74, 1.54, 9), 0x20303c, s * 1.027, 1.62, -0.85);
        metal.box(CHROME, 0.26, 0.035, 1.66, s * 1.12, 1.16, -0.85);
        for (let i = 0; i < 8; i++) plain.add(new THREE.BoxGeometry(0.46, 0.025, 0.215), i % 2 ? 0xffffff : 0xff6f9f, s * 1.2, 2.04, -1.6 + i * 0.215, 0, 0, -s * 0.32);
        for (const [y, c] of [[0.98, 0xff6f9f], [0.9, 0xffd166], [0.82, 0x5cc8d8]]) plain.box(c, 0.012, 0.06, 1.96, s * 1.018, y, -0.02);
        for (let i = 0; i < 3; i++) plain.add(new THREE.ConeGeometry(0.05, 0.16, 10), 0xd99a4e, s * 1.13, 1.24, -1.35 + i * 0.4, Math.PI).ball([0xffb3cf, 0xfff0c9, 0x8a5a3c][i], 0.062, s * 1.13, 1.34, -1.35 + i * 0.4, 10);
      });
      plain.add(pebble(0.72, 0.2, 0.05, 6), BLACK, 0, 0.72, front);
      for (let i = 0; i < 3; i++) metal.box(CHROME, 0.64, 0.02, 0.03, 0, 0.65 + i * 0.06, front + 0.02);
      metal.add(pebble(1.66, 0.15, 0.16, 6), CHROME, 0, 0.4, front + 0.03).add(pebble(1.8, 0.15, 0.14, 6), CHROME, 0, 0.4, back - 0.03);
      plain.box(BLACK, 0.012, 1.7, 0.012, 0, 0.5, back - 0.006).add(pebble(0.62, 0.55, 0.02, 7), BLACK, -0.42, 1.8, back - 0.002).add(pebble(0.62, 0.55, 0.02, 7), BLACK, 0.42, 1.8, back - 0.002);
      plateAt(0.4, front + 0.12, 0); plateAt(0.66, back - 0.02, Math.PI);
      // The big cone: waffle lines, two scoops, sauce, a cherry
      plain.box(0xf6f6f2, 0.9, 0.08, 0.9, 0, 2.4, -0.5).add(new THREE.ConeGeometry(0.4, 1, 20), 0xd99a4e, 0, 2.96, -0.5, Math.PI);
      for (let i = 0; i < 10; i++) for (const t of [-1, 1]) { const a = (i / 10) * Math.PI * 2; plain.add(new THREE.BoxGeometry(0.02, 0.95, 0.02), 0xb87935, Math.cos(a) * 0.215, 3, -0.5 + Math.sin(a) * 0.215, Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4 + t * 0.12); }
      plain.ball(0xffa9c9, 0.47, 0, 3.62, -0.5, 22).add(new THREE.TorusGeometry(0.4, 0.1, 10, 22), 0xffa9c9, 0, 3.44, -0.5, Math.PI / 2);
      plain.ball(0xfff3d6, 0.38, 0, 4.12, -0.5, 20).add(new THREE.SphereGeometry(0.39, 18, 8, 0, 6.3, 0, 0.9), 0x6b3f26, 0, 4.13, -0.5).ball(0xd21f2b, 0.12, 0, 4.58, -0.5, 14);
      break;
    }
  }

  const R = spec.wheelRadius, tw = tall ? 0.72 : id === 'rocket' ? 0.3 : 0.24, rim = R * (tall ? 0.5 : id === 'rocket' ? 0.74 : 0.66);
  const tyre = new Batch(), hub = new Batch();
  tyre.add(new THREE.LatheGeometry(tyreProfile(R, tw, rim), 30), 0x1b1b1e, 0, 0, 0, 0, 0, Math.PI / 2);
  // Tread blocks only show on the big tyres.
  if (tall) for (let i = 0; i < 22; i++) for (const s of [-1, 1]) {
    const a = ((i + (s > 0 ? 0.5 : 0)) / 22) * Math.PI * 2;
    tyre.add(new THREE.BoxGeometry(tw * 0.46, 0.09, 0.13), 0x1b1b1e, s * tw * 0.25, Math.cos(a) * (R - 0.02), Math.sin(a) * (R - 0.02), a);
  }
  tyre.add(new THREE.CylinderGeometry(rim * 0.98, rim * 0.98, tw * 0.5, 24), 0x0e0e10, 0, 0, 0, 0, 0, Math.PI / 2);
  hub.add(new THREE.TorusGeometry(rim, 0.018 + R * 0.02, 8, 28), CHROME, tw * 0.42, 0, 0, 0, Math.PI / 2).add(new THREE.TorusGeometry(rim, 0.018 + R * 0.02, 8, 28), CHROME, -tw * 0.42, 0, 0, 0, Math.PI / 2);
  const spokes = id === 'rocket' ? 10 : id === 'bean' ? 8 : 6;
  for (const s of [-1, 1]) {
    hub.add(new THREE.CylinderGeometry(rim * 0.24, rim * 0.28, 0.05, 16), CHROME, s * tw * 0.36, 0, 0, 0, 0, Math.PI / 2);
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      hub.add(new THREE.BoxGeometry(0.035, rim * 0.82, rim * (id === 'rocket' ? 0.11 : 0.22)), id === 'pickup' || tall ? 0x9aa1aa : CHROME, s * tw * 0.33, Math.cos(a) * rim * 0.56, Math.sin(a) * rim * 0.56, a);
    }
  }
  const eyeY = cabin ? top(0) + (cabin.high.y - top(0)) * (id === 'rocket' ? 0.68 : 0.6) : 0;
  const all: Parts = {
    shell: bodyGeometry({ ...body, open: cabin && ((z, x) => z > cabin.low.back + 0.06 && z < cabin.low.front - 0.08 && Math.abs(x) < cabin.low.w - 0.1) }),
    cabin: cabin && cabinGeometry({ ...cabin, low: { ...cabin.low, y: (z) => top(z) - 0.02 } }),
    painted: painted.geometry(), detail: plain.geometry()!, shiny: metal.geometry()!, lamps: lamp.geometry()!, brakes: brake.geometry()!, plates: plates.geometry()!,
    wheel: tyre.geometry()!, rim: hub.geometry()!, windows: panes.geometry(),
    seat: cabin
      ? { eye: [cabin.low.w * 0.4, eyeY, cabin.high.front - 0.4], cowl: cabin.low.front, cowlY: Math.min(top(cabin.low.front) + 0.02, eyeY - 0.27), half: cabin.low.w - 0.03, roof: cabin.high.y, header: cabin.high.front, belt: top(cabin.low.front) }
      : { eye: [0.42, 1.84, 0.62], cowl: 1.56, cowlY: 1.36, half: 0.95, roof: 2.3, header: 1.1, belt: 1.3 },
  };
  cache.set(spec.id, all);
  return all;
}

export class CarMesh {
  readonly root = new THREE.Group();
  /** Leans and squats, the wheels stay on the road. */
  readonly body = new THREE.Group();
  private wheels: { hub: THREE.Group; spin: THREE.Group; front: boolean }[] = [];
  private brakes = new THREE.MeshStandardMaterial({ color: 0xa01018, emissive: 0xff1808, emissiveIntensity: 0.15, roughness: 0.15 });
  private paint: THREE.MeshPhysicalMaterial;
  private antenna?: THREE.Object3D;
  private lean = 0;
  readonly dents = new Dents(this.body, (o) => o === this.antenna);
  /** A broken car has a crooked wheel. */
  broken = false;
  private readonly lining: THREE.Object3D[] = [];
  private readonly outside: THREE.Object3D[] = [];
  private readonly seat: Seat;
  private inside?: Cockpit;

  constructor(readonly spec: CarSpec, color: number) {
    this.paint = new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.06 });
    const p = partsOf(spec), skin = [this.paint, glass, dark];
    const put = (g: THREE.BufferGeometry | undefined, m: THREE.Material | THREE.Material[], shadow = false) => {
      if (!g) return;
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = shadow;
      mesh.receiveShadow = shadow;
      this.body.add(mesh);
    };
    put(p.shell, skin, true); put(p.cabin, skin, true); put(p.painted, this.paint); put(p.detail, detail, true);
    this.seat = p.seat;
    // The same shell seen from within: pillars, roof and doors. Glass is left out.
    for (const g of [p.shell, p.cabin]) if (g) {
      const m = new THREE.Mesh(g, [headliner, nothing, edges]);
      m.visible = false;
      this.lining.push(m);
      this.body.add(m);
    }
    if (p.windows) { const m = new THREE.Mesh(p.windows, shiny); this.outside.push(m); this.body.add(m); }
    put(p.shiny, shiny); put(p.lamps, lamps); put(p.brakes, this.brakes); put(p.plates, plateMaterial());

    const tall = spec.id === 'monster', x = spec.width / 2 - (tall ? 0.12 : 0.17);
    for (const sx of [-1, 1]) for (const z of wheelsAt(spec)) {
      const hub = new THREE.Group(), spin = new THREE.Group(), tyre = new THREE.Mesh(p.wheel, detail);
      tyre.castShadow = true;
      spin.add(tyre, new THREE.Mesh(p.rim, shiny));
      hub.position.set(sx * x, spec.wheelRadius, z);
      hub.add(spin);
      this.wheels.push({ hub, spin, front: z > 0 });
      this.root.add(hub);
    }
    if (spec.id === 'bean') {
      // A springy antenna with a ball, it swings while driving.
      const a = new Batch();
      a.cylinder(0x222222, 0.008, 0.014, 0.6, 0, 0, 0, 6).ball(0xf2553d, 0.07, 0, 0.62, 0, 14);
      this.antenna = a.mesh(detail)!;
      this.antenna.position.set(0, 1.52, -0.85);
      this.body.add(this.antenna);
    }
    this.root.add(this.body);
  }

  /** The inside is only built when somebody wants to sit there. */
  get cockpit(): Cockpit {
    if (!this.inside) {
      this.inside = new Cockpit(this.spec, this.seat, this.paint);
      this.inside.group.visible = false;
      this.body.add(this.inside.group);
    }
    return this.inside;
  }
  sitInside(on: boolean) {
    if (on || this.inside) this.cockpit.group.visible = on;
    for (const m of this.lining) m.visible = on;
    for (const m of this.outside) m.visible = !on;
    if (this.antenna) this.antenna.visible = !on;
  }

  setColor(hex: number) { this.paint.color.set(hex); }

  update(speed: number, steer: number, braking: boolean, dt: number, time: number) {
    for (const { hub, spin, front } of this.wheels) {
      spin.rotation.x += (speed / this.spec.wheelRadius) * dt;
      if (front) hub.rotation.y = -steer * 0.5;
    }
    this.wheels[3].hub.rotation.z = this.broken ? 0.42 + Math.sin(time * 11) * Math.min(0.12, Math.abs(speed) * 0.03) : 0;
    this.brakes.emissiveIntensity = braking ? 2.2 : 0.15;
    if (this.antenna) {
      this.lean += (-speed * 0.02 - this.lean) * Math.min(1, dt * 5);
      this.antenna.rotation.x = this.lean + Math.sin(time * 17) * Math.min(0.12, Math.abs(speed) * 0.02);
      this.antenna.rotation.z = Math.sin(time * 13) * 0.05;
    }
  }

  /** The shapes are shared with other cars, only the paint belongs to this one. */
  dispose() {
    this.root.removeFromParent();
    this.dents.repair();
    this.inside?.dispose();
    this.paint.dispose();
    this.brakes.dispose();
  }
}
