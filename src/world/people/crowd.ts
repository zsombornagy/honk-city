import * as THREE from 'three';
import { makeRng, type Rng } from '../../core/math';
import { dissolve } from '../../graphics/dissolve';
import { Body } from '../../graphics/people/body';
import { personShape } from '../../graphics/people/personShape';
import { JOINTS, type Joint, sitting } from '../../graphics/people/pose';
import { KERB, type Layout, type Prop, planCountry } from '../plan';
import { blockWalk, COUNTRY_RNG, countryWalks, slabAt, type Timed, type Walk } from '../walks';
import type { Walker } from './walker';

/** Between these distances people disappear. */
export const SIGHT = [140, 170] as const;
/** So many different people there are. */
const FACES = 24;
/** One of so many has somebody with them, and then each walks so far beside the middle of their way. */
const PAIRS = 4,
  BESIDE = 0.48;

export const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
/** Somebody new, with joints. */
export function makePerson(rng: Rng): { body: Body; size: number } {
  const { geometry, size } = personShape(rng);
  return { body: new Body(geometry, material), size };
}

/** Who there is in the city and in the country, and where they begin: on a pavement, on a way, or on a bench. */
export class Crowd {
  readonly list: Walker[] = [];
  /** Shapes for each face: with fingers for those who are near, and stiff ones for all others. */
  readonly faces: THREE.BufferGeometry[];
  readonly stiff: THREE.BufferGeometry[];
  private readonly sizes: number[];
  private readonly far = dissolve(material.clone(), { within: SIGHT });

  constructor(
    layout: Layout,
    count: number,
    private readonly group: THREE.Group,
    private readonly ground: { height(x: number, z: number, y?: number): number },
    /** Seconds until somebody stops for the first time. */
    private readonly first: () => number,
    rounds: readonly Timed[] = [],
  ) {
    const rng = makeRng(7),
      faces = (detailed: boolean) => Array.from({ length: FACES }, (_, i) => personShape(makeRng(i + 1), detailed)),
      near = faces(true);
    this.faces = near.map((f) => f.geometry);
    this.sizes = near.map((f) => f.size);
    this.stiff = faces(false).map((f) => f.geometry);
    for (let i = 0; i < count; i++) {
      this.add(blockWalk(layout.blocks[(i * 5 + 3) % layout.blocks.length]), rng() * 220, rng);
      if (i % PAIRS === 1) this.pair();
    }
    for (const round of rounds) {
      this.add(round, round.metres(0), rng);
      Object.assign(this.list.at(-1)!, { round, dir: 1 });
    }
    const free = COUNTRY_RNG();
    for (const walk of countryWalks()) this.add(walk, free() * walk.length, free);
    this.fillBenches([...layout.props, ...planCountry().props]);
    this.fillShelters(layout.props);
  }
  private add(walk: Walk, s: number, rng: Rng) {
    const face = this.list.length % FACES,
      mesh = new THREE.Mesh(this.stiff[face], this.far),
      { x, y, z } = walk.at(s);
    mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(mesh);
    this.list.push({
      mesh,
      walk,
      s,
      dir: rng() < 0.5 ? 1 : -1,
      pace: 1.1 + rng() * 0.8,
      phase: rng() * 6,
      state: 'walk',
      time: 0,
      x,
      floor: y,
      y,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      spin: 0,
      side: 0,
      free: 9,
      face,
      leads: true,
      beside: 0,
      next: this.first(),
      size: this.sizes[face],
      mix: 1,
      stride: rng() * 2,
      speed: 0,
      was: { x, z },
      look: 0,
      snapped: 99,
      glad: 0,
    });
  }
  /** Now and then the last one gets company. */
  private pair() {
    const [a, b] = this.list.slice(-2);
    Object.assign(a, { friend: b, beside: BESIDE });
    const { s, dir, pace, walk, x, y, z, floor } = a;
    // They begin where the first one is.
    Object.assign(b, { friend: a, beside: -BESIDE, leads: false, s, dir, pace, walk, x, y, z, floor, was: { x, z } });
  }
  /** Every second bench has somebody on it. */
  private fillBenches(props: readonly Prop[]) {
    const rng = makeRng(41),
      sits = new Map<number, THREE.BufferGeometry>();
    for (const b of props) {
      if (b.kind !== 'bench' || rng() < 0.5) continue;
      this.sit(b, (rng() - 0.5) * 0.9, rng, sits);
    }
  }
  /** On a bench, so far to the side of its middle. */
  private sit(b: Prop, aside: number, rng: Rng, sits: Map<number, THREE.BufferGeometry>, behind = 0) {
    const y = Math.max(this.ground.height(b.x, b.z, b.y), slabAt(b.x, b.z) ?? -Infinity),
      place = (ahead: number) => ({
        x: b.x + Math.cos(b.yaw) * aside + Math.sin(b.yaw) * ahead,
        z: b.z - Math.sin(b.yaw) * aside + Math.cos(b.yaw) * ahead,
      }),
      front = { ...place(0.9), y, yaw: b.yaw };
    this.add({ length: 1, at: () => front }, 0, rng);
    const p = this.list.at(-1)!,
      seat = { ...place(-0.02 - behind), yaw: b.yaw };
    // From afar a shape that sits is enough, and everybody with this face shares it.
    let shape = sits.get(p.face);
    if (!shape) {
      const body = new Body(this.stiff[p.face], material);
      body.hold(sitting(0));
      shape = body.frozen(Object.keys(JOINTS) as Joint[]);
      body.dispose();
      sits.set(p.face, shape);
    }
    p.mesh.geometry = shape;
    Object.assign(p, { seat, dir: 1, x: seat.x, z: seat.z, was: { x: seat.x, z: seat.z } });
    p.mesh.rotation.y = seat.yaw;
  }
  /** At every bus stop one sits and one or two stand, and look where the bus is. */
  private fillShelters(props: readonly Prop[]) {
    const rng = makeRng(59),
      sits = new Map<number, THREE.BufferGeometry>();
    props
      .filter((b) => b.kind === 'shelter')
      .forEach((b, busStop) => {
        this.sit(b, -0.5 - rng() * 0.3, rng, sits, 0.16);
        this.list.at(-1)!.busStop = busStop;
        for (let i = 0, n = 1 + Math.floor(rng() * 2); i < n; i++) {
          const aside = 0.5 + i * 0.85 + rng() * 0.2,
            ahead = 0.1 + rng() * 0.5,
            at = {
              x: b.x + Math.cos(b.yaw) * aside + Math.sin(b.yaw) * ahead,
              z: b.z - Math.sin(b.yaw) * aside + Math.cos(b.yaw) * ahead,
              y: KERB,
              yaw: b.yaw + (rng() - 0.5) * 0.9,
            };
          this.add({ length: 1, at: () => at }, 0, rng);
          Object.assign(this.list.at(-1)!, { busStop, dir: 1 });
        }
      });
  }
}
