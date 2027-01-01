import * as THREE from 'three';
import { clamp } from '../core/math';
import { canvasTexture } from '../graphics/batch';
import { dimAtNight } from '../graphics/lamplight';
import { patch } from '../graphics/shaders';
import type { CarSpec } from './catalog';
import { crackWeb } from './cracks';
import { type DentedShape, Dents } from './dents';
import { closed } from './loft';
import { Flight, type Surroundings } from './looseMotion';
import {
  dark,
  detail,
  glass,
  LINING,
  type Lining,
  lamps,
  nothing,
  PAINT_FINISH,
  plateMaterial,
  shiny,
} from './materials';
import { type PieceId, type PieceShapes, type Shapes, type Side, wreckParts } from './wreckParts';

/** A crash in the space of the car: x to its left, z to the front. */
export interface Crash {
  at: THREE.Vector3;
  push: THREE.Vector3;
  size: number;
  /** Direction from the middle of the car to the crash. */
  left: number;
  front: number;
  /** How much of the car it breaks, 0..1. */
  harm: number;
}
/**
 * A hit as the car itself feels it. (nx, nz) points from the obstacle to the car, `end` is 1 for the front and
 * -1 for the back when that is known, `force` is the speed that hurts in m/s.
 */
export function crashAt(
  spec: CarSpec,
  yaw: number,
  { nx, nz, end = 0 }: { nx: number; nz: number; end?: number },
  force: number,
): Crash {
  const sin = Math.sin(yaw),
    cos = Math.cos(yaw),
    left = -(nx * cos - nz * sin),
    front = -(nx * sin + nz * cos),
    side = end || Math.sign(front),
    depth = Math.min(0.66, 0.16 + force * 0.036);
  return {
    at: new THREE.Vector3(
      left * spec.width * 0.48,
      spec.crash.height,
      side * spec.length * 0.28 + front * spec.length * 0.22,
    ),
    push: new THREE.Vector3(-left * depth, -depth * 0.15, -front * depth),
    size: Math.min(1.9, 0.95 + force * 0.055),
    left,
    front,
    harm: force * spec.crash.damage,
  };
}
/** How the car moves, which makes loose pieces flap. */
export interface Ride {
  speed: number;
  yawRate: number;
  time: number;
}

/** Something that only this car has, on the body or on one piece. */
export interface Extra {
  shape: THREE.BufferGeometry;
  material: THREE.Material;
  piece?: PieceId;
  /** Painted on: it folds with the metal below it. */
  painted?: boolean;
  /** An engine on the bonnet, see `Extras.duck`: its foot, and what is left of its height for whoever sits inside. */
  duck?: { base: number; inside: number };
}

interface Piece {
  id: PieceId;
  shapes: PieceShapes;
  group: THREE.Group;
  /** 1 comes loose, `TEAR` falls off. */
  strain: number;
  angle: number;
  swing: number;
  flight?: Flight;
}

/**
 * Where every piece is, to the left and to the front; how much a crash at that place (`weak`) and anywhere
 * else (`any`) loosens it, and what it can take before it is gone.
 */
const PLACE: Record<PieceId, { left: number; front: number; weak: number; any: number; tear: number }> = {
  bonnet: { left: 0, front: 1, weak: 2.2, any: 0.4, tear: Infinity },
  boot: { left: 0, front: -1, weak: 2.2, any: 0.8, tear: Infinity },
  doorLeft: { left: 1, front: 0, weak: 2, any: 1.3, tear: 2.4 },
  doorRight: { left: -1, front: 0, weak: 2, any: 1.3, tear: 2.4 },
  bumperFront: { left: 0, front: 1, weak: 3, any: 0.4, tear: 2 },
  bumperBack: { left: 0, front: -1, weak: 3, any: 2, tear: 3.2 },
  mirrorLeft: { left: 1, front: 0.3, weak: 3, any: 1.5, tear: 1 },
  mirrorRight: { left: -1, front: 0.3, weak: 3, any: 1.5, tear: 1 },
};
const PANE: Record<Side, [left: number, front: number]> = {
  front: [0, 1],
  back: [0, -1],
  left: [1, 0],
  right: [-1, 0],
};

let shattered: THREE.MeshStandardMaterial | undefined, web: THREE.MeshBasicMaterial | undefined;
/** Broken glass, from outside: white cracks everywhere. */
const shatteredGlass = () =>
  (shattered ??= new THREE.MeshStandardMaterial({ map: crazed(true), roughness: 0.35, metalness: 0.1 }));
/** The same from inside: only the cracks, one can still look through. */
const crackedPane = () =>
  (web ??= patch(
    new THREE.MeshBasicMaterial({
      map: crazed(false),
      transparent: true,
      opacity: 0.8,
      side: THREE.BackSide,
      depthWrite: false,
    }),
    'cracks',
    dimAtNight,
  ));
function crazed(solid: boolean) {
  const t = canvasTexture(1024, 1024, (c) => {
    if (solid) {
      c.fillStyle = '#26333c';
      c.fillRect(0, 0, 1024, 1024);
    }
    for (const [x, y] of [
      [240, 220],
      [760, 420],
      [330, 760],
      [880, 900],
    ])
      crackWeb(c, x, y, 1.5, solid ? 0.75 : 0.9);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
/** Inner side of doors and bonnet. */
const lined = new THREE.MeshStandardMaterial({ color: 0x3a3c42, roughness: 0.9, side: THREE.BackSide });

/**
 * One small shape for every material that only wrecks have. The game shows them to the graphics card while it
 * loads, so that the first crash does not stutter. They are never thrown away, or the card would forget them.
 */
export function wreckSamples(): THREE.Group {
  const samples = new THREE.Group(),
    shape = new THREE.PlaneGeometry(0.01, 0.01);
  shape.setAttribute('color', new THREE.Float32BufferAttribute(new Array(12).fill(1), 3));
  for (const m of [scuffed(new THREE.MeshPhysicalMaterial(PAINT_FINISH)), shatteredGlass(), crackedPane(), lined]) {
    const mesh = new THREE.Mesh(shape, m);
    mesh.receiveShadow = true;
    samples.add(mesh);
  }
  return samples;
}
/** Paint that can get scratches: the corners of the shape carry them. */
function scuffed(paint: THREE.MeshPhysicalMaterial) {
  const m = paint.clone();
  m.vertexColors = true;
  return m;
}

/**
 * A car that has crashed. It looks the same as the whole one but has its own shapes, which can be dented,
 * and pieces that come loose, flap, fall off, lie on the road, and fly back when the car is mended.
 */
export class Wreck {
  /** Part of the body of the car. */
  readonly group = new THREE.Group();
  private readonly windows: THREE.Object3D[] = [];
  private readonly ducks: { mesh: THREE.Object3D; base: number; inside: number }[] = [];
  private readonly lining: Lining[] = [];
  /** The glass of one side: in the body, in a door, or both. `shatter` shows the cracks. */
  private readonly panes = new Map<Side, { strain: number; broken: boolean; shatter: (() => void)[] }>();
  private readonly pieces: Piece[];
  private readonly paint: THREE.MeshPhysicalMaterial;
  private readonly own: THREE.BufferGeometry[] = [];
  private readonly dents: Dents;
  /** Pieces that hit the road since somebody asked, and how hard. */
  private knocks: number[] = [];
  private wheel?: { flight: Flight; group: THREE.Group };
  broken = false;
  private mending = false;

  constructor(
    spec: CarSpec,
    paint: THREE.MeshPhysicalMaterial,
    brakes: THREE.Material,
    private readonly around: Surroundings,
    extras: readonly Extra[] = [],
  ) {
    const parts = wreckParts(spec),
      dented: DentedShape[] = [];
    this.paint = scuffed(paint);
    const take = (shape: THREE.BufferGeometry, sheet: boolean, give = 1) => {
      const g = shape.clone();
      this.own.push(g);
      dented.push({ geometry: g, sheet, give });
      return g;
    };
    const onShatter = (side: Side, show: () => void) => {
      const pane = this.panes.get(side) ?? { strain: 0, broken: false, shatter: [] };
      pane.shatter.push(show);
      this.panes.set(side, pane);
    };
    const build = (shapes: Shapes, into: THREE.Object3D, piece?: PieceId) => {
      const put = (
        g: THREE.BufferGeometry | undefined,
        m: THREE.Material | THREE.Material[],
        shadow = false,
        list?: THREE.Object3D[],
      ) => {
        if (!g) return;
        const mesh = new THREE.Mesh(g, m);
        mesh.castShadow = mesh.receiveShadow = shadow;
        into.add(mesh);
        list?.push(mesh);
        return mesh;
      };
      const give = piece === 'bonnet' ? 0.35 : 1;
      for (const s of shapes.skins) {
        const g = take(s, true, give);
        // The copy without pillars is drawn as well, so it has to be given back like the shape itself.
        if (closed(g) !== g) this.own.push(closed(g));
        const outside = put(closed(g), [this.paint, glass, dark], true)!,
          within = put(closed(g), piece ? [lined, nothing, lined, nothing] : LINING)!;
        this.lining.push({ mesh: within, open: g });
        if (!piece) continue;
        // The window of a door breaks with the other windows on its side.
        if (piece.startsWith('door'))
          onShatter(piece === 'doorLeft' ? 'left' : 'right', () => {
            outside.material = [this.paint, shatteredGlass(), dark];
            within.material = [lined, crackedPane(), lined, nothing];
          });
      }
      const small = (g?: THREE.BufferGeometry) => g && take(g, false);
      put(small(shapes.painted), this.paint);
      put(small(shapes.detail), detail, true);
      put(small(shapes.shiny), shiny);
      put(small(shapes.plates), plateMaterial());
      put(small(shapes.windows), shiny, false, this.windows);
      put(small(shapes.lamps), lamps());
      put(small(shapes.brakes), brakes);
      for (const e of extras) {
        if (e.piece !== piece) continue;
        const made = put(take(e.shape, !!e.painted, e.painted ? give : 1), e.material, true);
        if (!made || !e.duck) continue;
        made.userData.engine = e.duck.base;
        this.ducks.push({ mesh: made, ...e.duck });
      }
    };
    build(parts.rest, this.group);
    for (const { side, shape } of parts.panes) {
      const g = take(shape, true),
        outside = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(g, glass),
        within = new THREE.Mesh(g, crackedPane());
      within.visible = false;
      this.group.add(outside, within);
      onShatter(side, () => {
        outside.material = shatteredGlass();
        within.visible = true;
      });
    }
    this.pieces = Object.entries(parts.pieces).map(([id, shapes]) => {
      const group = new THREE.Group();
      build(shapes, group, id as PieceId);
      this.group.add(group);
      return { id: id as PieceId, shapes, group, strain: 0, angle: 0, swing: 0 };
    });
    // It is dented as well: an engine that stays where it was sticks out of the crumpled nose.
    this.group.add(new THREE.Mesh(take(parts.innards, false), detail));
    this.dents = new Dents(dented);
    this.sitInside(false);
  }

  // ---- Breaking ---------------------------------------------------------------------------------

  hit({ at, push, size, left, front, harm }: Crash, velocity: THREE.Vector3) {
    this.dents.hit(at, push, size);
    const near = (l: number, f: number) => Math.max(0, l * left + f * front);
    for (const p of this.pieces) {
      const { left: l, front: f, weak, any, tear } = PLACE[p.id];
      p.strain += harm * (any + near(l, f) * weak);
      if (p.strain >= tear) this.tearOff(p, velocity);
      else if (p.strain >= 1) p.swing += 4 + harm * 6;
    }
    for (const [side, p] of this.panes) {
      p.strain += harm * (0.5 + near(...PANE[side]) * 1.8);
      if (p.strain > 0.6) this.shatter(side);
    }
  }
  /** Everything at once: the car does not go any further. `side` is 1 when it was hit on the left. */
  breakDown(side: 1 | -1, velocity: THREE.Vector3) {
    this.broken = true;
    for (const p of this.pieces) {
      p.strain = Math.max(p.strain, 1);
      if (p.id === 'bumperFront' || p.id === (side > 0 ? 'doorLeft' : 'doorRight') || p.id.startsWith('mirror'))
        this.tearOff(p, velocity);
      else p.swing += 9;
    }
    for (const side of this.panes.keys()) this.shatter(side);
  }
  private shatter(side: Side) {
    const pane = this.panes.get(side)!;
    if (pane.broken) return;
    pane.broken = true;
    for (const show of pane.shatter) show();
  }
  private tearOff(p: Piece, velocity: THREE.Vector3) {
    if (p.flight) return;
    const { left, front } = PLACE[p.id];
    p.flight = new Flight(p.group, p.shapes.middle, p.shapes.thin, 0.05);
    this.around.scene.add(p.group);
    this.launch(p.flight, left, front, velocity);
  }
  /** Out of the car, up, and along with it. */
  private launch({ speed, spin }: Flight, left: number, front: number, velocity: THREE.Vector3) {
    this.group.updateWorldMatrix(true, false);
    speed
      .set(left * (2.5 + Math.random() * 2.5), 0, front * (1 + Math.random() * 1.5))
      .transformDirection(this.group.matrixWorld)
      .multiplyScalar(3 + Math.random() * 2)
      .addScaledVector(velocity, 0.6);
    speed.y = 4 + Math.random() * 3;
    spin.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 14);
  }
  /** A wheel leaves the car: `wheel` stands where it was, in the space of the scene. */
  loseWheel(wheel: THREE.Group, side: 1 | -1, radius: number, width: number, velocity: THREE.Vector3) {
    this.around.scene.add(wheel);
    const flight = new Flight(wheel, new THREE.Vector3(), new THREE.Vector3(1, 0, 0), width / 2, radius);
    this.launch(flight, side, -0.4, velocity);
    flight.speed.y = 2.5;
    this.wheel = { flight, group: wheel };
  }

  // ---- Time -------------------------------------------------------------------------------------

  update(dt: number, { speed, yawRate, time }: Ride) {
    if (this.mending) return;
    const wind = Math.min(1, Math.abs(speed) / 20);
    for (const p of this.pieces) {
      if (p.flight) {
        this.fly(p.flight, dt);
        continue;
      }
      if (p.strain < 1) continue;
      const { loose, open } = p.shapes,
        side = PLACE[p.id].left,
        flap = Math.sin(time * 23 + side) * wind * 0.12 * Math.min(1, loose * 4);
      const want = (this.broken ? open : loose) + flap;
      p.swing += ((want - p.angle) * 70 - p.swing * 5 - side * yawRate * speed * 1.6) * dt;
      p.angle = clamp(p.angle + p.swing * dt, 0, open * 1.25);
      if (p.angle === 0 || p.angle === open * 1.25) p.swing *= -0.3;
      this.hinge(p);
    }
    if (this.wheel) this.fly(this.wheel.flight, dt);
  }
  private fly(flight: Flight, dt: number) {
    const knock = flight.update(dt, this.around);
    if (knock) this.knocks.push(knock);
  }
  private hinge({ group, shapes: { hinge, axis }, angle }: Piece) {
    group.quaternion.setFromAxisAngle(axis, angle);
    group.position.copy(hinge).applyQuaternion(group.quaternion).negate().add(hinge);
  }
  /** Shakes everything that is loose. */
  shake(strength: number) {
    for (const p of this.pieces) if (p.strain >= 1 && !p.flight) p.swing += strength;
  }
  /** Hardest knock on the road since the last call. */
  takeKnock() {
    const hardest = Math.max(0, ...this.knocks);
    this.knocks.length = 0;
    return hardest;
  }
  /** Where a bumper scratches along the road, in the world; nothing when both are in place. */
  scratching(out: THREE.Vector3): boolean {
    const p = this.pieces.find((p) => p.id.startsWith('bumper') && !p.flight && p.strain >= 1);
    if (!p) return false;
    const { hinge } = p.shapes;
    p.group.updateWorldMatrix(true, false);
    out.set(-hinge.x, hinge.y, hinge.z).applyMatrix4(p.group.matrixWorld);
    // The one of a monster truck hangs high above the road.
    return out.y - this.around.ground(out.x, out.z) < 0.4;
  }
  /** Everything flies back to where it belongs: `k` from 0 to 1. */
  mend(k: number) {
    this.mending = true;
    this.group.updateWorldMatrix(true, false);
    const t = k * k * (3 - 2 * k);
    for (const p of this.pieces) {
      if (p.flight) p.flight.comeBack(t, this.group.matrixWorld);
      else if (p.angle > 0) {
        p.angle *= 1 - t;
        this.hinge(p);
      }
    }
    if (this.wheel) {
      const { flight, group } = this.wheel;
      flight.comeBack(t, this.wheelHome ?? group.matrixWorld);
    }
  }
  /** Where the lost wheel belongs, set by the car. */
  wheelHome?: THREE.Matrix4;

  // ---- Looks ------------------------------------------------------------------------------------

  sitInside(on: boolean) {
    for (const m of this.windows) m.visible = !on;
    for (const { mesh, base, inside } of this.ducks) {
      mesh.visible = !on || inside > 0;
      const high = (on && inside) || 1;
      mesh.scale.y = high;
      mesh.position.y = base * (1 - high);
    }
    for (const { mesh, open } of this.lining) mesh.geometry = on ? open : closed(open);
  }
  setColor(color: THREE.Color) {
    this.paint.color.copy(color);
  }
  /** For the tests: what hangs loose and what is gone. */
  get state() {
    const names = (test: (p: Piece) => boolean) => this.pieces.filter(test).map((p) => p.id);
    return {
      loose: names((p) => p.strain >= 1 && !p.flight),
      gone: names((p) => p.flight !== undefined),
      glass: [...this.panes].filter(([, p]) => p.broken).map(([side]) => side),
      wheel: this.wheel !== undefined,
    };
  }

  dispose() {
    this.group.removeFromParent();
    for (const p of this.pieces) p.group.removeFromParent();
    this.wheel?.group.removeFromParent();
    for (const g of this.own) g.dispose();
    this.paint.dispose();
  }
}
