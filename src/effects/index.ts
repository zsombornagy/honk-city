import * as THREE from 'three';
import type { WorldGround } from '../world/plan';
import { ChaseRing } from './chaseRing';
import { Debris } from './debris';
import { Hose } from './hose';
import { HouseFire } from './houseFire';
import { Puffs } from './puffs';
import { Spray } from './spray';
import { Wave } from './wave';

/** Everything that flies, smokes, burns or sprays. */
export class Effects {
  readonly group = new THREE.Group();
  readonly puffs = new Puffs();
  readonly debris: Debris;
  readonly fire = new HouseFire();
  readonly hose = new Hose();
  /** From wheels in a river. */
  readonly spray = new Spray();
  /** From a ring that is full. */
  readonly wave: Wave;
  /** Around the car that is chased. */
  readonly chase: ChaseRing;

  constructor(ground: WorldGround) {
    this.debris = new Debris(ground);
    this.wave = new Wave(ground);
    this.chase = new ChaseRing(ground);
    this.group.add(this.puffs.mesh, this.debris.mesh, this.fire.group, this.hose.mesh, this.spray.mesh);
    this.group.add(this.wave.mesh, this.chase.mesh);
  }

  update(dt: number, time: number) {
    this.puffs.update(dt);
    this.spray.update(dt);
    this.wave.update(dt);
    this.chase.update();
    this.debris.update(dt);
    this.fire.update(time);
  }
}

export { BEAM, emojiPicture, MARKER_RADIUS, Marker } from './marker';
export { Nature } from './nature';
export { PaintDrops } from './paintDrops';
export { SMOKE, STEAM } from './puffs';
export { RoadArrows } from './roadArrows';
export { starMesh } from './shapes';
