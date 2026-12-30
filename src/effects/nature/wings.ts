import * as THREE from 'three';
import { patch, swap } from '../../graphics/shaders';

export const FOLDED = -9;
/**
 * Many small things with two wings in one draw call. The graphics card moves the wings: everything beside the middle goes up and
 * down. For each one `beat` says where its wings are, in radians: 0 is flat, more is up, and FOLDED is what a sitting bird does.
 */
export class Winged {
  readonly mesh: THREE.InstancedMesh;
  private readonly beat: THREE.InstancedBufferAttribute;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  /** Wings begin so many metres beside the middle. */
  constructor(geometry: THREE.BufferGeometry, count: number, body: number, name: string) {
    this.beat = new THREE.InstancedBufferAttribute(new Float32Array(count), 1);
    this.beat.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('beat', this.beat);
    const material = patch(
      new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
      `winged-${name}`,
      (shader) => {
        shader.vertexShader = swap(
          swap(shader.vertexShader, '#include <common>', '#include <common>\nattribute float beat;'),
          '#include <begin_vertex>',
          `vec3 transformed = position;
          float out_ = max(abs(position.x) - ${body.toFixed(3)}, 0.0);
          if (beat < -5.0) {
            // Laid along the body, with the tips over the tail
            transformed.x = sign(position.x) * min(abs(position.x), ${body.toFixed(3)} + 0.03 - out_ * 0.05);
            transformed.y += 0.02 - out_ * 0.05;
            transformed.z -= out_ * 0.45;
          } else if (out_ > 0.0) {
            // The tip comes a little later than the shoulder.
            float lift = beat * (1.0 + out_ * 0.4);
            transformed.x = sign(position.x) * (${body.toFixed(3)} + out_ * cos(lift));
            transformed.y += out_ * sin(lift);
          }`,
        );
      },
    );
    this.mesh = new THREE.InstancedMesh(geometry, material, count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < count; i++) this.hide(i);
  }
  color(i: number, color: THREE.Color) {
    this.mesh.setColorAt(i, color);
    this.mesh.instanceColor!.needsUpdate = true;
  }
  hide(i: number) {
    this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0));
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  show(
    i: number,
    at: { x: number; y: number; z: number; yaw: number },
    beat: number,
    size: number,
    pitch = 0,
    roll = 0,
  ) {
    this.q.setFromEuler(this.e.set(pitch, at.yaw, roll, 'YXZ'));
    this.mesh.setMatrixAt(i, this.m.compose(this.p.set(at.x, at.y, at.z), this.q, this.s.setScalar(size)));
    this.beat.setX(i, beat);
    this.mesh.instanceMatrix.needsUpdate = this.beat.needsUpdate = true;
  }
}
