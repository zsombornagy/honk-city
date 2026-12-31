import * as THREE from 'three';
import { patch, swap } from './shaders';

/** How far the two hands have turned, in radians: hours, minutes. */
const turned = { value: new THREE.Vector2() };
/** Added to `u` of a minute hand, so that the shader can tell it from the other one. */
const MINUTES = 100;

/** All clocks of the island show the time of the game. */
export function setClocks(hour: number) {
  turned.value.set(((hour % 12) / 12) * Math.PI * 2, (hour % 1) * Math.PI * 2);
}

/**
 * A hand that points up, `long` metres from the middle of its clock. It looks towards +z and stands on a wall. It becomes a part of a big
 * mesh like everything on a house, so nobody can turn it by itself: it remembers in `uv` where it is on its clock, and the shader turns it there.
 */
export function clockHand(which: 'hours' | 'minutes', long: number, wide: number): THREE.BufferGeometry {
  const tail = long * 0.18,
    g = new THREE.PlaneGeometry(wide, long + tail).translate(0, (long - tail) / 2, 0),
    { position, uv } = g.attributes;
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, position.getX(i) + (which === 'minutes' ? MINUTES : 0), position.getY(i));
  return g;
}

let hands: THREE.MeshStandardMaterial | undefined;
export function handMaterial(): THREE.MeshStandardMaterial {
  if (hands) return hands;
  hands = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
  return patch(hands, 'clockHands', (shader) => {
    shader.uniforms.turned = turned;
    shader.vertexShader = swap(
      swap(shader.vertexShader, '#include <common>', '#include <common>\nuniform vec2 turned;'),
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float minutes = step(${(MINUTES / 2).toFixed(1)}, uv.x), turn = mix(turned.x, turned.y, minutes);
      vec2 on = vec2(uv.x - minutes * ${MINUTES.toFixed(1)}, uv.y),
        now = vec2(on.x * cos(turn) + on.y * sin(turn), on.y * cos(turn) - on.x * sin(turn)) - on;
      transformed += normalize(cross(vec3(0.0, 1.0, 0.0), objectNormal)) * now.x + vec3(0.0, now.y, 0.0);`,
    );
  });
}
