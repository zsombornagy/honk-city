import type * as THREE from 'three';
import { starMesh } from '../effects';
import { ISLAND_STARS } from '../world/plan';
import type { GameContext } from './context';
import type { PlayerCar } from './playerCar';

const REWARD = 5;

/** Golden stars that are hidden on the map. Each one is found once, for ever. */
export class StarHunt {
  /** By number, as in the save. Only those that nobody has found. */
  private readonly stars = new Map<number, THREE.Mesh>();
  readonly count: number;

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
  ) {
    const all = [...game.layout.stars, ...ISLAND_STARS];
    this.count = all.length;
    for (const [i, at] of all.entries()) {
      const id = at.id ?? i;
      if (game.progress.stars.includes(id)) continue;
      const star = starMesh();
      star.position.set(at.x, at.y, at.z);
      game.stage.scene.add(star);
      this.stars.set(id, star);
    }
  }

  /** Not the length of the list in the save: a map that was made again may have lost some of those. */
  get found() {
    return this.count - this.stars.size;
  }
  update() {
    const c = this.player.physics,
      { save, progress, sound, hud } = this.game;
    for (const [id, star] of this.stars) {
      if (Math.hypot(star.position.x - c.x, star.position.y - c.y - 0.8, star.position.z - c.z) > 3) continue;
      star.removeFromParent();
      this.stars.delete(id);
      progress.stars.push(id);
      save.money += REWARD;
      sound.fanfare();
      hud.toast(`⭐ Star ${this.found} of ${this.count}!`, `+${REWARD} coins`, true);
      this.game.store();
    }
  }
  animate(time: number) {
    for (const star of this.stars.values()) star.rotation.y = time * 2;
  }
}
