import * as THREE from 'three';
import { canvasTexture, FONT } from '../../graphics/batch';

/** A painted sign; the text shrinks until it fits. */
export function signMesh(text: string, w: number, h: number, back: string, front = '#fff') {
  const tex = canvasTexture(1024, Math.round((1024 * h) / w), (c) => {
    const H = c.canvas.height;
    c.fillStyle = back;
    c.fillRect(0, 0, 1024, H);
    c.strokeStyle = front;
    c.lineWidth = 6;
    c.strokeRect(14, 14, 996, H - 28);
    let size = H * 0.66;
    c.font = `700 ${size}px ${FONT}`;
    size *= Math.min(1, 920 / c.measureText(text).width);
    c.font = `700 ${size}px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = 'rgba(0,0,0,.35)';
    c.fillText(text, 516, H / 2 + size * 0.05 + 5);
    c.fillStyle = front;
    c.fillText(text, 512, H / 2 + size * 0.05);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }));
}
