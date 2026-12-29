import * as THREE from 'three';
import { canvasTexture, FONT } from '../../graphics/batch';
import { patch, swap } from '../../graphics/shaders';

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
  // Lit from behind at night
  const material = patch(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }), 'sign', (shader) => {
    shader.fragmentShader = swap(
      shader.fragmentShader,
      '#include <emissivemap_fragment>',
      'totalEmissiveRadiance += diffuseColor.rgb * (0.3 + 0.5 * diffuseColor.rgb) * townLamps;',
    );
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  // Nobody else has this picture: it may go when the sign goes.
  sign.userData.own = tex;
  return sign;
}
