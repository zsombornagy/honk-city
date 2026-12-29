import type * as THREE from 'three';
import { starMesh } from '../effects';
import { ISLAND_STARS } from '../world/plan';
import type { GameContext } from './context';
import type { PlayerCar } from './playerCar';

const REWARD = 5;

/** Golden stars that are hidden on the map. Each one is found once, for ever. */
export class StarHunt {
  /** By number, as in the save; empty when it was found. */
  private readonly stars: (THREE.Mesh | undefined)[];

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
  ) {
    this.stars = [...game.layout.stars, ...ISLAND_STARS].map((at, i) => {
      if (game.progress.stars.includes(i)) return undefined;
      const star = starMesh();
      star.position.set(at.x, at.y, at.z);
      game.stage.scene.add(star);
      return star;
    });
  }

  get count() {
    return this.stars.length;
  }
  update() {
    const c = this.player.physics,
      { save, progress, sound, hud } = this.game;
    this.stars.forEach((star, i) => {
      if (!star || Math.hypot(star.position.x - c.x, star.position.y - c.y - 0.8, star.position.z - c.z) > 3) return;
      star.removeFromParent();
      this.stars[i] = undefined;
      progress.stars.push(i);
      save.money += REWARD;
      sound.fanfare();
      hud.toast(`⭐ Star ${progress.stars.length} of ${this.stars.length}!`, `+${REWARD} coins`, true);
      this.game.store();
    });
  }
  animate(time: number) {
    for (const star of this.stars) if (star) star.rotation.y = time * 2;
  }
}
