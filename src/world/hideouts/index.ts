import * as THREE from 'three';
import { type Collider, type Colliders, turnedBox } from '../colliders';
import type { Contact, MovingBody } from '../motion';
import { type CatPlace, type Discovery, HIDEOUTS, HONK_CITY, land } from '../plan';
import { makeBricks } from './bricks';
import { Cats } from './cats';
import { Cubes } from './cubes';
import type { LooseBlocks } from './looseBlocks';
import { Owl } from './owl';
import { platform, ToyTrain } from './train';
import { Yard, yardWalls } from './yard';

/** What one hears, by name; the game knows how it sounds. */
export type HideoutSound = 'meow' | 'mew' | 'whistle' | 'hoot' | 'whoosh' | 'sweep' | 'clack' | 'clonk';

/** Metres from which each of them can be seen. */
const SIGHT = 700;
/** So close one has really found it. */
const FOUND = { train: 42, bricks: 24, cubes: 22 } as const;

/** Everything that is out there and that nobody talks about. Where it is and what it does is in docs/surprises.md. */
export class Hideouts {
  readonly group = new THREE.Group();
  readonly cats: Cats;
  readonly train = new ToyTrain();
  readonly bricks: LooseBlocks = makeBricks();
  readonly cubes = new Cubes();
  readonly yard = new Yard();
  readonly owl: Owl;
  private time = 0;
  /** How near the car is to a cat that purrs, 0 to 1. */
  purr = 0;

  onFound: (what: Discovery) => void = () => {};
  onSound: (name: HideoutSound, volume: number) => void = () => {};
  onSay: (text: string, x: number, y: number, z: number) => void = () => {};
  onPuff: (x: number, y: number, z: number, size: number) => void = () => {};

  constructor(
    cats: CatPlace[],
    wall: (x: number, z: number, r: number, y: number) => Contact | undefined,
    height: (x: number, z: number, y: number) => number,
  ) {
    this.cats = new Cats(cats, wall);
    this.owl = new Owl(height);
    this.group.add(this.cats.group, this.owl.group);
    // The rest has its place on the big island.
    if (HONK_CITY) this.group.add(this.train.group, this.bricks.group, this.cubes.group, this.yard.group);
    this.listen();
  }
  private car = { x: 0, z: 0 };
  /** Quieter with the distance. */
  private from(x: number, z: number, reach: number) {
    return Math.max(0, 1 - Math.hypot(x - this.car.x, z - this.car.z) / reach);
  }
  private listen() {
    const { cats, train, cubes, bricks, yard, owl } = this;
    cats.onMeet = (x, y, z, rude) => {
      this.onFound('cat');
      this.onSound(rude ? 'meow' : 'mew', this.from(x, z, 26));
      this.onSay(rude ? 'Mrrrow!' : 'Mew?', x, y + 1.5, z);
    };
    cats.onGiant = (x, y, z, awake) => {
      this.onFound('bigCat');
      this.onSay(awake ? 'Mrrrp?' : 'Zzz…', x, y, z);
    };
    train.onWhistle = (x, z) => this.onSound('whistle', this.from(x, z, 110));
    train.onPuff = (x, y, z) => {
      if (train.group.visible) this.onPuff(x, y, z, 0.55);
    };
    let last = 0;
    const clatter = (name: HideoutSound) => (_: unknown, speed: number) => {
      // Fifty blocks at once are one noise, not fifty.
      if (this.time - last < 0.05) return;
      last = this.time;
      this.onSound(name, Math.min(1, 0.3 + speed / 25));
    };
    bricks.onHit = clatter('clack');
    cubes.blocks.onHit = clatter('clonk');
    // It lies so deep that it mostly falls before a car can touch it.
    cubes.blocks.onLoose = (block) => {
      if (cubes.isGem(block)) this.onFound('gem');
    };
    yard.onWall = (x, y, z) => {
      this.onFound('wall');
      this.onSound('whoosh', 1);
      for (let i = 0; i < 8; i++) this.onPuff(x + (Math.random() - 0.5) * 3, y + Math.random(), z, 0.8);
    };
    yard.onBroom = () => this.onFound('broom');
    yard.onStroke = () => this.onSound('sweep', this.from(HIDEOUTS.yard.x, HIDEOUTS.yard.z, 28));
    owl.onHoot = () => this.onSound('hoot', 1);
    owl.onLetter = () => this.onFound('owl');
  }

  /** Whoever is near hears the horn of the player. */
  honk(x: number, z: number) {
    for (const o of HONK_CITY ? [this.cats, this.train, this.cubes, this.yard] : [this.cats]) o.honk(x, z);
  }

  /** `keep` is how much of its speed the car keeps, `contact` where the train touches it. */
  update(dt: number, car: MovingBody): { keep: number; contact?: Contact & { vx: number; vz: number } } {
    this.time += dt;
    this.car = car;
    const away = (p: { x: number; z: number }) => Math.hypot(p.x - car.x, p.z - car.z);
    this.cats.update(dt, car);
    this.cats.pose(this.time);
    if (!HONK_CITY) {
      this.owl.update(dt, car);
      return { keep: 1 };
    }
    const speed = Math.hypot(car.vx, car.vz);
    this.purr = Math.max(0, 1 - away(HIDEOUTS.bigCat) / 34) * (speed < 3 ? 1 : 0.35);

    let contact: (Contact & { vx: number; vz: number }) | undefined;
    if (away(HIDEOUTS.train) < SIGHT) contact = this.train.update(dt, car);
    if (away(HIDEOUTS.cubes) < SIGHT) this.cubes.animate(dt, this.time, car);
    if (away(HIDEOUTS.yard) < 120) this.yard.update(dt, car);
    this.owl.update(dt, car);
    for (const what of ['train', 'bricks', 'cubes'] as const)
      if (away(HIDEOUTS[what]) < FOUND[what]) this.onFound(what);
    return { keep: this.bricks.update(dt, car) * this.cubes.blocks.update(dt, car), contact };
  }
  /** Only what is near the camera is drawn. */
  show(eye: { x: number; z: number }) {
    for (const what of ['train', 'bricks', 'cubes', 'yard'] as const)
      this[what].group.visible = Math.hypot(HIDEOUTS[what].x - eye.x, HIDEOUTS[what].z - eye.z) < SIGHT;
  }
}

/** What of it is solid. */
export function addHideoutColliders(all: Colliders) {
  const { x, z } = HIDEOUTS.bigCat,
    /** Nothing here is higher than the big one. */
    high = (c: Collider): Collider => ({ ...c, high: land.drawn(c.x, c.z) + 9 }),
    solid: Collider[] = [
      ...yardWalls(),
      turnedBox(platform.x, platform.z, platform.w, platform.l, 0),
      { x, z, hw: 4.6, hd: 4.6, r: 4.6 },
    ];
  for (const c of solid) all.add(high(c));
}
