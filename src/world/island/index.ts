import * as THREE from 'three';
import { lookIntoTunnel, setTunnel } from '../../graphics/tunnelLight';
import type { Colliders } from '../colliders';
import { bridgeWalls, makeBridges } from './bridges';
import { makeRails, railWalls } from './rails';
import { makeIslandRoads } from './roadMeshes';
import { Terrain } from './terrain';
import { findTunnels, makeTunnels, tunnelMouths, tunnelWalls } from './tunnel';
import { makeWaters } from './waters';

/** Everything that one sees of the big island. */
export class Island {
  readonly group = new THREE.Group();
  private readonly terrain = new Terrain(tunnelMouths());
  /** Where the ground was laid last. */
  private readonly last = new THREE.Vector3(1e6, 0, 0);

  /** Builds it bit by bit and reports how far it is. */
  *build(): Generator<number> {
    this.group.add(this.terrain.group);
    for (const done of this.terrain.build()) yield done * 0.8;
    this.group.add(...makeIslandRoads(), ...makeBridges(), ...makeTunnels(), ...makeRails(), ...makeWaters());
    // The graphics card only knows one tunnel at a time.
    setTunnel(findTunnels()[0].line);
    yield 1;
  }
  update(camera: THREE.Vector3) {
    const jumped = Math.hypot(camera.x - this.last.x, camera.z - this.last.z) > 60;
    this.last.copy(camera);
    lookIntoTunnel(camera);
    this.terrain.update(camera.x, camera.z, jumped);
  }
}
/** Walls and railings of the big island. */
export function addIslandColliders(all: Colliders) {
  for (const c of [...bridgeWalls(), ...tunnelWalls(), ...railWalls()]) all.add(c);
}
