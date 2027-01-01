import * as THREE from 'three';
import { BALLOON_COINS, BALLOON_RADIUS, balloons, NEW_BALLOON } from '../rules/balloons';
import type { Target } from '../rules/paint';
import type { GameContext } from './context';

/** Balloons over the island, for pilots with a paint gun. They are only there while somebody flies. */
export class BalloonField {
  readonly group = new THREE.Group();
  private readonly all: { mesh: THREE.Group; x: number; y: number; z: number; color: number; gone: number }[];
  /** Hit since the pilot took off. */
  popped = 0;

  constructor(private readonly game: GameContext) {
    const skin = new THREE.SphereGeometry(BALLOON_RADIUS, 24, 18).scale(1, 1.15, 1),
      knot = new THREE.ConeGeometry(0.7, 1.1, 10).translate(0, -BALLOON_RADIUS * 1.2, 0),
      string = new THREE.CylinderGeometry(0.05, 0.05, 9, 5).translate(0, -BALLOON_RADIUS * 1.2 - 5, 0),
      grey = new THREE.MeshStandardMaterial({ color: 0xe8e4d8 }),
      colors = new Map<number, THREE.Material>();
    this.all = balloons().map(({ x, y, z, color }) => {
      const rubber =
          colors.get(color) ??
          new THREE.MeshStandardMaterial({ color, roughness: 0.25, emissive: color, emissiveIntensity: 0.12 }),
        mesh = new THREE.Group();
      colors.set(color, rubber);
      mesh.add(new THREE.Mesh(skin, rubber), new THREE.Mesh(knot, rubber), new THREE.Mesh(string, grey));
      mesh.position.set(x, y, z);
      this.group.add(mesh);
      return { mesh, x, y, z, color, gone: 0 };
    });
    this.group.visible = false;
  }
  start() {
    this.group.visible = true;
    this.popped = 0;
  }
  stop() {
    this.group.visible = false;
  }
  /** Those that hang in the sky, and what each of them does when it is hit. */
  get targets(): { target: Target; pop: () => void; color: number }[] {
    if (!this.group.visible) return [];
    return this.all
      .filter((b) => !b.gone)
      .map((b) => ({
        target: { x: b.x, y: b.mesh.position.y, z: b.z, r: BALLOON_RADIUS * 1.1 },
        pop: () => this.pop(b),
        color: b.color,
      }));
  }
  private pop(b: (typeof this.all)[0]) {
    const { save, sound, hud } = this.game;
    b.gone = NEW_BALLOON;
    b.mesh.visible = false;
    this.popped++;
    save.stats.balloons++;
    save.money += BALLOON_COINS;
    sound.pop();
    sound.coin(this.popped % 3);
    hud.toast(`🎈 ${this.popped} balloon${this.popped === 1 ? '' : 's'}!`, `+${BALLOON_COINS} coins`, false, 1.4);
    this.game.store();
  }
  update(dt: number, time: number) {
    if (!this.group.visible) return;
    for (const [i, b] of this.all.entries()) {
      if (b.gone) {
        b.gone = Math.max(0, b.gone - dt);
        b.mesh.visible = !b.gone;
      }
      b.mesh.position.y = b.y + Math.sin(time * 0.8 + i) * 2;
      b.mesh.rotation.z = Math.sin(time * 0.6 + i * 2) * 0.07;
    }
  }
}
