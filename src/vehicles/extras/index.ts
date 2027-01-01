import * as THREE from 'three';
import { Batch } from '../../graphics/batch';
import type { CarParts } from '../carParts';
import type { CarSpec } from '../catalog';
import { LOOKS, type LookGroup, lookOf } from '../looks';
import { detail } from '../materials';
import { ironOn, tapeOn } from './bodies';
import { bonnetOf, cableOn, engineOn } from './engines';
import { glow, glowLight } from './glow';
import { roofThing, spoiler } from './onTop';
import { stripePaint, stripes } from './stripes';
import { flankOf, noseOf, surfaceOf } from './surface';
import { rimPaint, tyreOn } from './wheels';

export { cutStripes, cutThings } from './cut';

const lookColor = (spec: CarSpec, group: LookGroup) =>
  lookOf(LOOKS.find((s) => s.id === group)!, spec.style ?? {}).color;

export interface Extras {
  /** On the body, and on the road below the car. */
  body: THREE.Object3D[];
  road: THREE.Object3D[];
  /** One of those on the body. It is painted on, so a dent goes through it and it opens with the bonnet. */
  stripes?: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  /** Of those on the body: what is screwed or stuck onto it, and goes with its pieces in a crash. */
  loose?: THREE.BufferGeometry[];
  /**
   * An engine on the bonnet. For whoever sits behind it, it ducks: `inside` is how much of its height is left, so that one sees the road and knows that it is there.
   */
  duck?: { mesh: THREE.Mesh; base: number; high: number; z: number; inside: number };
  spins?: THREE.Object3D;
  rims?: THREE.Material;
  /** Around every wheel, for tyres that do not look like the usual ones. */
  tyre?: THREE.BufferGeometry;
  /** Everything here belongs to one car only. */
  dispose(): void;
}
/** Kinds of paint and light that only tuned cars have. The graphics card should know them before a friend comes around the corner with them. */
export function extraSamples(): THREE.Object3D[] {
  const tiny = new THREE.PlaneGeometry(0.01, 0.01);
  // With alpha, as the glow has it
  tiny.setAttribute('color', new THREE.Float32BufferAttribute(new Array(16).fill(1), 4));
  return [stripePaint(0xffffff), glowLight(), rimPaint(0xffffff)].map((m) => {
    const mesh = new THREE.Mesh(tiny, m);
    mesh.receiveShadow = true;
    return mesh;
  });
}
/** Everything that somebody has put onto this car in the tuning shop. Nothing for a car as it comes. */
export function makeExtras(spec: CarSpec, parts: CarParts, paint: THREE.Material): Extras | undefined {
  const { style = {}, wing, shows = {} } = spec;
  if (!wing && !Object.keys(style).length && !Object.values(shows).some((v) => v && v !== 'usual')) return undefined;
  const { shell, cabin } = parts,
    at = surfaceOf({ shell, cabin }),
    // With everything that stands on it, such as a roof rack or an engine that was there before
    over = surfaceOf(parts),
    extras: Extras = {
      body: [],
      road: [],
      dispose() {
        for (const o of [...extras.body, ...extras.road]) {
          if (!(o instanceof THREE.Mesh)) continue;
          o.geometry.dispose();
          // Plastic belongs to all cars, and the paint to the car itself.
          if (o.material !== detail && o.material !== paint) o.material.dispose();
        }
        extras.rims?.dispose();
        extras.tyre?.dispose();
      },
    },
    fix = (shape?: THREE.BufferGeometry) => {
      if (!shape) return undefined;
      const mesh = new THREE.Mesh(shape, detail);
      extras.body.push(mesh);
      extras.loose = [...(extras.loose ?? []), shape];
      return mesh;
    },
    stripe = lookColor(spec, 'stripes'),
    neon = lookColor(spec, 'neon'),
    rims = lookColor(spec, 'rims');
  if (stripe !== undefined) {
    extras.stripes = stripes(at, spec.length, stripe);
    extras.body.push(extras.stripes);
  }
  if (wing) extras.body.push(...spoiler(wing, at, spec, paint));
  if (shows.body === 'armour' || shows.body === 'light') {
    const b = new Batch();
    if (shows.body === 'armour') ironOn(b, at, over, flankOf({ shell, cabin }), noseOf({ shell }), spec);
    else tapeOn(b, at, flankOf({ shell, cabin }), spec);
    fix(b.geometry());
  }
  if (shows.engine && shows.engine !== 'usual') {
    const b = new Batch(),
      { z } = bonnetOf(spec),
      base = (over(0, z) ?? 0.8) - 0.05;
    engineOn(b, shows.engine, base, spec);
    if (shows.engine === 'electric') {
      // Apart from the battery: when that ducks, the cable stays where it is.
      const cable = new Batch();
      cableOn(cable, at, spec);
      fix(cable.geometry());
    }
    const shape = b.geometry();
    if (shape) {
      const mesh = fix(shape.translate(0, -base, 0))!;
      mesh.userData.engine = base;
      mesh.position.y = base;
      shape.computeBoundingBox();
      const high = shape.boundingBox!.max.y,
        { eye } = parts.seat,
        // The lines from the eyes of the driver to the road 18 metres ahead, and to the car in front. They go down, so the far end of the engine counts.
        lineTo = (height: number, far: number) => eye[1] + ((height - eye[1]) * (z + 0.35 - eye[2])) / (far - eye[2]),
        free = Math.min(lineTo(0, 18), lineTo(0.9, 9.5)) - 0.04,
        left = Math.min(1, (free - base) / high);
      extras.duck = { mesh, base, high, z, inside: left < 0.12 ? 0 : left };
    }
  }
  extras.tyre = tyreOn(shows.tyres, spec);
  if (style.roof && style.roof !== 'usual') {
    const { things, spins } = roofThing(style.roof, at);
    extras.body.push(...things);
    extras.spins = spins;
  }
  if (neon !== undefined) extras.road.push(glow(spec, neon));
  if (rims !== undefined) extras.rims = rimPaint(rims);
  for (const o of extras.body) if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  return extras;
}
