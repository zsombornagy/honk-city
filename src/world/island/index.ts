import * as THREE from 'three';
import { lookIntoTunnel, setTunnel } from '../../graphics/tunnelLight';
import type { Colliders } from '../colliders';
import type { Owner } from '../looseThings';
import { atWaterside, HONK_CITY, inHideout, onCraneGround, Plants, planCountry } from '../plan';
import { Airport, airportWalls } from './airport';
import { Audience } from './audience';
import { bridgePiers, bridgeWalls, makeBridges } from './bridges';
import { craneWalls, makeCranes } from './cranes';
import { Fields } from './fields';
import { Forest, plantColliders } from './forest';
import { LevelCrossings } from './levelCrossings';
import { Meadow } from './meadow';
import { Rails, railWalls } from './rails';
import { makeIslandRoads } from './roadMeshes';
import { BUILD, Settlements, settlementColliders } from './settlements';
import { makeStadium, stadiumWalls } from './stadium';
import { makeStations, stationWalls } from './stations';
import { Terrain } from './terrain';
import { makeTracks } from './tracks';
import { findTunnels, makeTunnels, tunnelMouths, tunnelWalls } from './tunnel';
import { makeWaters } from './waters';
import { makeWaterside, watersideWalls } from './waterside';

/** After a jump to another place the houses this close have to be there at once. */
const AT_ONCE = 110;

/** What grows where. Planned once, for the eyes and for the wheels. */
export const plants = new Plants(
  (x, z) => inHideout(x, z) || atWaterside(x, z) || onCraneGround(x, z) || planCountry().taken(x, z),
  planCountry().trees,
);

/** Everything that one sees of the big island. */
export class Island {
  readonly group = new THREE.Group();
  private readonly terrain = new Terrain(tunnelMouths());
  private readonly meadow = new Meadow();
  private readonly settlements = new Settlements();
  private readonly fields = new Fields();
  private readonly forest = new Forest(plants);
  private airport?: Airport;
  private readonly rails = HONK_CITY ? new Rails() : undefined;
  /** Only where there is a railway. */
  readonly crossings = HONK_CITY ? new LevelCrossings() : undefined;
  /** The people in the stadium. */
  readonly audience = HONK_CITY ? new Audience() : undefined;
  /** Whoever draws what a car can knock away. */
  readonly loose: Owner[] = this.rails ? [this.forest, this.rails] : [this.forest];
  /** Where the ground was laid last. */
  private readonly last = new THREE.Vector3(1e6, 0, 0);

  /** Builds it bit by bit and reports how far it is. */
  *build(): Generator<{ done: number; what: string }> {
    this.group.add(this.terrain.group);
    for (const done of this.terrain.build()) yield { done: done * 0.5, what: 'Hills and mountains' };
    this.group.add(this.forest.group, this.meadow.mesh);
    for (const done of this.forest.build()) yield { done: 0.5 + done * 0.25, what: 'Planting the forest' };
    this.group.add(this.settlements.group, this.fields.group);
    for (const done of this.settlements.build()) yield { done: 0.75 + done * 0.15, what: 'Towns and villages' };
    for (const done of this.fields.build()) yield { done: 0.9 + done * 0.05, what: 'Fields' };
    this.group.add(...makeIslandRoads(), ...makeBridges(), ...makeTunnels(), ...makeWaters());
    if (this.rails) this.group.add(this.rails.mesh);
    if (HONK_CITY) {
      this.airport = new Airport();
      this.group.add(
        this.airport.group,
        ...makeTracks(),
        ...makeStations(),
        ...makeCranes(),
        ...makeWaterside(),
        ...makeStadium(),
        this.audience!.group,
        this.crossings!.group,
      );
    }
    // The graphics card only knows one tunnel at a time.
    const [tunnel] = findTunnels();
    if (tunnel) setTunnel(tunnel.line);
    yield { done: 1, what: 'Roads, rails and water' };
  }
  /** Where windmills turn, barriers close and the wind blows into a sock. Everything else stays where it was built. */
  get moving(): (THREE.Object3D | undefined)[] {
    return [this.settlements.group, this.crossings?.group, this.airport?.group];
  }
  /** What needs the graphics card. Once, before the first picture. */
  paint(renderer: THREE.WebGLRenderer) {
    this.forest.paint(renderer);
  }
  /** What the graphics card has to know before the first drive. */
  samples(): THREE.Group {
    const group = new THREE.Group();
    group.add(...this.settlements.samples(), ...this.forest.samples(), ...this.fields.samples());
    return group;
  }
  /** `whole` builds everything that can be seen at once: for photos, because it takes a while. */
  update(camera: THREE.Vector3, time: number, whole = false) {
    this.forest.update(camera);
    this.meadow.update(camera, time);
    const jumped = Math.hypot(camera.x - this.last.x, camera.z - this.last.z) > 60;
    this.last.copy(camera);
    this.settlements.update(camera, time, whole ? BUILD : jumped ? AT_ONCE : 0);
    this.fields.update(camera);
    this.airport?.update(time);
    lookIntoTunnel(camera);
    this.terrain.update(camera.x, camera.z, jumped || whole);
  }
}
/** Walls and railings of the big island. */
export function addIslandColliders(all: Colliders) {
  for (const c of [
    ...bridgeWalls(),
    ...bridgePiers(),
    ...tunnelWalls(),
    ...(HONK_CITY
      ? [...railWalls(), ...airportWalls(), ...stationWalls(), ...craneWalls(), ...watersideWalls(), ...stadiumWalls()]
      : []),
    ...plantColliders(plants),
    ...settlementColliders(),
  ])
    all.add(c);
}
