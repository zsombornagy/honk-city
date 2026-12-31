import * as THREE from 'three';
import { canvasTexture, FONT } from '../graphics/batch';
import { patch, swap } from '../graphics/shaders';
import { BLACK } from './catalog/colors';

/** Materials that all cars share. Only the paint belongs to a single car. */
export const glass = new THREE.MeshPhysicalMaterial({
  color: 0x0b1418,
  roughness: 0.05,
  metalness: 0.1,
  // Tinted: from outside one sees who drives, but not every seam.
  transparent: true,
  opacity: 0.56,
  clearcoat: 1,
  clearcoatRoughness: 0.03,
  envMapIntensity: 1.5,
});
export const dark = new THREE.MeshStandardMaterial({ color: BLACK, roughness: 0.75 });
export const detail = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
export const shiny = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.16,
  metalness: 0.75,
  envMapIntensity: 1.3,
});
const soft = (c: CanvasRenderingContext2D, x: number, y: number, r: number, from: string, to: string) => {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, from);
  g.addColorStop(1, to);
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
};
const ring = (c: CanvasRenderingContext2D, color: string, x: number, y: number, r: number, width: number) => {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.stroke();
};
/** The order is that of `LAMP_PICTURES`: plain, round, slit, square. */
function drawLamps(c: CanvasRenderingContext2D, light: boolean) {
  c.fillStyle = light ? '#000' : '#fff';
  c.fillRect(0, 0, 1024, 256);
  if (light) {
    c.fillStyle = '#333';
    c.fillRect(0, 0, 256, 256);
  }
  const reflector = (x: number, y: number, r: number) => {
    if (!light) {
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2;
        c.fillStyle = i % 2 ? '#8b939c' : '#dfe6ee';
        c.beginPath();
        c.moveTo(x, y);
        c.arc(x, y, r, a, a + 0.23);
        c.fill();
      }
      soft(c, x, y, r, 'rgba(20,24,30,.85)', 'rgba(20,24,30,.05)');
    }
    soft(c, x, y, r * 0.42, '#fff', light ? 'rgba(0,0,0,0)' : 'rgba(255,255,255,0)');
  };
  if (!light) {
    c.fillStyle = '#2b3037';
    c.fillRect(256, 0, 768, 256);
  }
  reflector(384, 128, 112);
  ring(c, light ? '#fff' : '#fff', 384, 128, 100, 9);
  for (const x of [590, 664]) reflector(x, 140, 34);
  c.fillStyle = '#fff';
  c.fillRect(530, 70, 220, 16);
  if (!light) c.strokeRect(518, 52, 244, 146);
  reflector(896, 120, 84);
  c.fillStyle = '#fff';
  c.fillRect(784, 214, 224, 18);
}
/** The order is that of `TAIL_PICTURES`: tall, round, slit, plain. */
function drawTails(c: CanvasRenderingContext2D, light: boolean) {
  c.fillStyle = light ? '#000' : '#7d0a10';
  c.fillRect(0, 0, 1024, 256);
  const red = light ? '#fff' : '#e0202a';
  c.fillStyle = red;
  c.fillRect(14, 12, 228, 128);
  ring(c, light ? '#fff' : '#ff6a5e', 128, 76, 44, 12);
  c.fillStyle = light ? '#000' : '#e88a2a';
  c.fillRect(14, 148, 228, 44);
  c.fillStyle = light ? '#000' : '#e9ebee';
  c.fillRect(14, 200, 228, 44);
  for (const r of [104, 70, 36]) ring(c, red, 384, 128, r, 20);
  c.fillStyle = red;
  c.fillRect(530, 60, 220, 136);
  c.fillStyle = light ? '#fff' : '#ff7a6a';
  c.fillRect(530, 112, 220, 30);
  c.fillStyle = light ? '#fff' : '#c3141c';
  c.fillRect(768, 0, 256, 256);
  // Ribs of the glass
  c.fillStyle = 'rgba(0,0,0,.22)';
  for (let x = 0; x < 768; x += 14) c.fillRect(x, 0, 3, 256);
}
let lampMaterial: THREE.MeshStandardMaterial | undefined;
/** Reflectors behind glass, and a little daylight running light. Also made late: it paints pictures. */
export const lamps = () =>
  (lampMaterial ??= patch(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.06,
      envMapIntensity: 1.4,
      emissive: 0xffffff,
      emissiveIntensity: 1.1,
      map: canvasTexture(1024, 256, (c) => drawLamps(c, false)),
      emissiveMap: canvasTexture(1024, 256, (c) => drawLamps(c, true)),
    }),
    'lamps',
    // A yellow lamp shines yellow.
    (shader) => {
      shader.fragmentShader = swap(
        shader.fragmentShader,
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb * (1.0 + townLamps * 2.6);',
      );
    },
  ));
let tails: { map: THREE.Texture; emissiveMap: THREE.Texture } | undefined;
/** Every car brakes for itself, so this one is not shared. */
export function brakeMaterial() {
  tails ??= {
    map: canvasTexture(1024, 256, (c) => drawTails(c, false)),
    emissiveMap: canvasTexture(1024, 256, (c) => drawTails(c, true)),
  };
  const material = new THREE.MeshStandardMaterial({
    ...tails,
    emissive: 0xff1808,
    emissiveIntensity: 0.25,
    roughness: 0.08,
    envMapIntensity: 1.3,
  });
  // With the lamps on they glow all the time, and braking is still a lot brighter.
  return patch(material, 'tail-lamps', (shader) => {
    shader.fragmentShader = swap(
      shader.fragmentShader,
      '#include <emissivemap_fragment>',
      'totalEmissiveRadiance += emissive * townLamps * 0.75;\n#include <emissivemap_fragment>',
    );
  });
}
let shade: THREE.MeshBasicMaterial | undefined;
/** The soft dark spot under a car, where no light of the sky gets to. */
export const underneath = () =>
  (shade ??= new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -8,
    map: canvasTexture(128, 128, (c) => {
      // Many thin layers, each a little smaller: not every browser can blur a canvas.
      c.fillStyle = 'rgba(6,8,14,.09)';
      for (let i = 0; i < 20; i++) {
        const o = 20 - i * 1.9;
        c.beginPath();
        c.roundRect(27 - o, 25 - o, 74 + o * 2, 78 + o * 2, 20 + o * 0.7);
        c.fill();
      }
    }),
  }));

/** Everything about the paint but its colour. */
export const PAINT_FINISH = { roughness: 0.4, metalness: 0.28, clearcoat: 1, clearcoatRoughness: 0.04 };
/** Roof and doors from inside. */
export const headliner = new THREE.MeshStandardMaterial({
  color: 0x6d6a66,
  roughness: 0.95,
  side: THREE.BackSide,
  envMapIntensity: 0.4,
});
export const edges = new THREE.MeshStandardMaterial({
  color: 0x191a1e,
  roughness: 0.9,
  side: THREE.BackSide,
  envMapIntensity: 0.3,
});
/** Glass, seen from inside. */
export const nothing = new THREE.MeshBasicMaterial({ visible: false });
/** The shell of a car from within, for the parts paint, glass, dark and pillar. */
export const LINING: THREE.Material[] = [headliner, nothing, edges, nothing];
/** `open` is the shell without the pillars beside the windscreen, for whoever sits inside. */
export interface Lining {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>;
  open: THREE.BufferGeometry;
}
let plate: THREE.MeshStandardMaterial | undefined;
/** Made late, because the font has to be there first. */
export const plateMaterial = () =>
  (plate ??= new THREE.MeshStandardMaterial({
    roughness: 0.5,
    map: canvasTexture(256, 64, (c) => {
      c.fillStyle = '#f7f7f2';
      c.fillRect(0, 0, 256, 64);
      c.fillStyle = '#2456b0';
      c.fillRect(0, 0, 26, 64);
      c.strokeStyle = '#222';
      c.lineWidth = 4;
      c.strokeRect(2, 2, 252, 60);
      c.fillStyle = '#1a1a1a';
      c.font = `700 48px ${FONT}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('HONK 42', 142, 35);
    }),
  }));
