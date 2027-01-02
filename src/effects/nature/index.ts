import * as THREE from 'three';
import { atHonkCity, coast, HONK_CITY, inRegion, onRoad, SNOW_LINE, townAt, type WorldGround } from '../../world/plan';
import { Birds, type Plumage } from './birds';
import { Butterflies } from './butterflies';
import { type DRIFTS, DriftingThings } from './drift';
import type { Meadows, Mover } from './places';
import { Rain } from './rain';

/** How often it looks where the player is, in seconds. */
const LOOK = 0.5;
/** Higher than this over the ground there are no leaves in the air. */
const HIGH = 24;
/** The rain comes from here, in metres over the sea. */
const CLOUDS = 260;

/** Whatever is solid at a place. */
export type Solid = (x: number, z: number, r: number, y: number) => unknown;

/** What lives and drifts around the player: leaves, seeds, snowflakes, butterflies and birds. Nobody can touch any of it. */
export class Nature {
  readonly group = new THREE.Group();
  readonly birds: Birds;
  readonly butterflies: Butterflies;
  private readonly drift = new DriftingThings();
  private readonly rain = new Rain();
  private wait = 0;
  private air: keyof typeof DRIFTS = 'nothing';
  private kind: Plumage = 'sparrow';

  constructor(
    private readonly ground: WorldGround,
    solid: Solid,
  ) {
    const free = (x: number, z: number, only?: 'grass') => {
      const what = ground.surface(x, z);
      if (what === 'water' || what === 'ford' || (only && what !== only)) return undefined;
      const y = ground.height(x, z);
      return y > -0.2 && y < SNOW_LINE && !solid(x, z, 0.7, y + 0.5) ? y : undefined;
    };
    const land: Meadows = {
      // The beach of Honk City counts as grass for wheels, and it does not matter: butterflies also cross sand.
      grass: (x, z) => free(x, z, 'grass'),
      dry: (x, z) => free(x, z),
      height: (x, z) => Math.max(0, ground.height(x, z)),
    };
    this.birds = new Birds(land);
    this.butterflies = new Butterflies(land);
    this.group.add(this.drift.mesh, this.rain.mesh, this.birds.winged.mesh, this.butterflies.winged.mesh);
  }

  /** What is in the air at this place, and who lives there. */
  private look({ x, z }: Mover, eye: THREE.Vector3, day: number) {
    const floor = this.ground.height(eye.x, eye.z),
      sea = this.ground.surface(x, z) === 'water',
      town = HONK_CITY && atHonkCity(x, z) ? onRoad(x, z) || Math.max(Math.abs(x), Math.abs(z)) < 210 : !!townAt(x, z),
      shore = HONK_CITY && atHonkCity(x, z) ? !town : coast(x, z) < 90,
      desert = inRegion('desert', x, z) > 0.5,
      forest = inRegion('forest', x, z) > 0.5;
    this.kind = shore ? 'gull' : town ? 'pigeon' : desert || forest ? 'crow' : 'sparrow';
    this.air =
      eye.y - floor > HIGH || sea
        ? 'nothing'
        : floor > SNOW_LINE - 30
          ? 'snow'
          : desert
            ? 'sand'
            : forest
              ? 'forest'
              : town
                ? 'town'
                : // Warm afternoons are full of seeds.
                  day > 0.9 && (Math.floor(x / 260) + Math.floor(z / 260)) % 2
                  ? 'seeds'
                  : 'leaves';
  }
  update(dt: number, time: number, car: Mover, eye: THREE.Vector3, day: number, inside: boolean, rain = 0) {
    this.wait -= dt;
    if (this.wait < 0) {
      this.wait = LOOK;
      this.look(car, eye, day);
    }
    this.drift.update(dt, time, inside ? 'nothing' : this.air, this.ground.height(eye.x, eye.z, eye.y));
    // Up in the mountains it is snow, and above the clouds there is nothing.
    const wet = inside || this.air === 'snow' || eye.y > CLOUDS ? 0 : rain;
    this.rain.update(dt, wet, day);
    // In the rain they sit under a roof.
    this.birds.update(dt, time, car, day > 0.4 && !inside && rain < 0.4, this.kind);
    this.butterflies.update(dt, time, car, inside ? 0 : day * (1 - rain));
  }
}
