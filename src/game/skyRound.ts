import * as THREE from 'three';
import { metresText } from '../core/text';
import { RING_COINS, RING_RADIUS, ROUND_COINS, type SkyRing, skyRings } from '../rules/skyRings';
import type { GameContext } from './context';

/** Rings in the sky that show a pilot around the island. They are only there while somebody flies. */
export class SkyRound {
  readonly group = new THREE.Group();
  private readonly rings: SkyRing[];
  private readonly meshes: THREE.Mesh<THREE.TorusGeometry, THREE.MeshStandardMaterial>[];
  /** The number of the next one. */
  private at = 0;

  constructor(private readonly game: GameContext) {
    this.rings = skyRings();
    const shape = new THREE.TorusGeometry(RING_RADIUS, 0.8, 12, 48);
    // The next one glows, the one after it is only a hint.
    this.meshes = [0xffc93c, 0xffffff].map(
      (color, i) =>
        new THREE.Mesh(
          shape,
          new THREE.MeshStandardMaterial({
            color,
            emissive: color,
            emissiveIntensity: i ? 0.25 : 0.8,
            transparent: i > 0,
            opacity: i ? 0.45 : 1,
            roughness: 0.4,
          }),
        ),
    );
    this.group.add(...this.meshes);
    this.group.visible = false;
    this.place();
  }
  /** The next ring, for the map. */
  get next(): SkyRing {
    return this.rings[this.at];
  }
  /** The first ring is done, so the pilot knows how to fly. */
  get started() {
    return this.at > 0;
  }
  text({ x, z }: { x: number; z: number }) {
    const { next } = this,
      far = Math.round(Math.hypot(next.x - x, next.z - z) / 10) * 10;
    return `Golden ring ${this.at + 1} of ${this.rings.length} · ${metresText(far)}`;
  }
  start() {
    this.at = 0;
    this.group.visible = true;
    this.place();
  }
  stop() {
    this.group.visible = false;
  }
  private place() {
    const { rings } = this;
    for (const [i, mesh] of this.meshes.entries()) {
      const here = rings[(this.at + i) % rings.length],
        // It looks along the way from the one before to the one after.
        a = rings[(this.at + i + rings.length - 1) % rings.length],
        b = rings[(this.at + i + 1) % rings.length];
      mesh.position.set(here.x, here.y, here.z);
      mesh.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
    }
  }
  update(plane: { x: number; y: number; z: number }, time: number) {
    if (!this.group.visible) return;
    this.meshes[0].scale.setScalar(1 + Math.sin(time * 4) * 0.03);
    const { next, game } = this;
    if (Math.hypot(plane.x - next.x, plane.y - next.y, plane.z - next.z) > RING_RADIUS + 1) return;
    const { save, sound, hud } = game,
      last = this.at === this.rings.length - 1;
    save.money += last ? ROUND_COINS : RING_COINS;
    if (last) {
      save.stats.skyRounds++;
      sound.fanfare();
      sound.cheer();
      hud.toast('🏅 Once around the island!', `+${ROUND_COINS} coins`, true, 5);
    } else {
      sound.coin(this.at % 3);
      hud.toast('💫 Right through it!', `+${RING_COINS} coins`, false, 1.6);
    }
    this.at = last ? 0 : this.at + 1;
    this.place();
    game.store();
  }
}
