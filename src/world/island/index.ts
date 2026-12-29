import * as THREE from 'three';
import { lookIntoTunnel, setTunnel } from '../../graphics/tunnelLight';
import type { Colliders } from '../colliders';
import { Plants } from '../plan';
import { bridgeWalls, makeBridges } from './bridges';
import { Forest, plantColliders } from './forest';
import { Meadow } from './meadow';
import { makeRails, railWalls } from './rails';
import { makeIslandRoads } from './roadMeshes';
import { Terrain } from './terrain';
import { findTunnels, makeTunnels, tunnelMouths, tunnelWalls } from './tunnel';
import { makeWaters } from './waters';

/** What grows where. Planned once, for the eyes and for the wheels. */
export const plants = new Plants(() => false);

/** Everything that one sees of the big island. */
export class Island {
  readonly group = new THREE.Group();
  private readonly terrain = new Terrain(tunnelMouths());
  private readonly meadow = new Meadow();
  private readonly forest = new Forest(plants);
  /** Where the ground was laid last. */
  private readonly last = new THREE.Vector3(1e6, 0, 0);

  /** Builds it bit by bit and reports how far it is. */
  *build(): Generator<number> {
    this.group.add(this.terrain.group);
    for (const done of this.terrain.build()) yield done * 0.5;
    this.group.add(this.forest.group, this.meadow.mesh);
    for (const done of this.forest.build()) yield 0.5 + done * 0.4;
    this.group.add(...makeIslandRoads(), ...makeBridges(), ...makeTunnels(), ...makeRails(), ...makeWaters());
    // The graphics card only knows one tunnel at a time.
    setTunnel(findTunnels()[0].line);
    yield 1;
  }
  /** What needs the graphics card. Once, before the first picture. */
  paint(renderer: THREE.WebGLRenderer) {
    this.forest.paint(renderer);
  }
  update(camera: THREE.Vector3, time: number) {
    this.forest.update(camera);
    this.meadow.update(camera, time);
    const jumped = Math.hypot(camera.x - this.last.x, camera.z - this.last.z) > 60;
    this.last.copy(camera);
    lookIntoTunnel(camera);
    this.terrain.update(camera.x, camera.z, jumped);
  }
}
/** Walls and railings of the big island. */
export function addIslandColliders(all: Colliders) {
  for (const c of [...bridgeWalls(), ...tunnelWalls(), ...railWalls(), ...plantColliders(plants)]) all.add(c);
}
