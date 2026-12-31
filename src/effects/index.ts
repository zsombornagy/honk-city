import * as THREE from 'three';
import type { WorldGround } from '../world/plan';
import { Debris } from './debris';
import { Hose } from './hose';
import { HouseFire } from './houseFire';
import { Puffs } from './puffs';
import { Spray } from './spray';

/** Everything that flies, smokes, burns or sprays. */
export class Effects {
  readonly group = new THREE.Group();
  readonly puffs = new Puffs();
  readonly debris: Debris;
  readonly fire = new HouseFire();
  readonly hose = new Hose();
  /** From wheels in a river. */
  readonly spray = new Spray();

  constructor(ground: WorldGround) {
    this.debris = new Debris(ground);
    this.group.add(this.puffs.mesh, this.debris.mesh, this.fire.group, this.hose.mesh, this.spray.mesh);
  }

  update(dt: number, time: number) {
    this.puffs.update(dt);
    this.spray.update(dt);
    this.debris.update(dt);
    this.fire.update(time);
  }
}

export { BEAM, emojiPicture, MARKER_RADIUS, Marker } from './marker';
export { Nature } from './nature';
export { SMOKE, STEAM } from './puffs';
export { RoadArrows } from './roadArrows';
export { starMesh } from './shapes';
