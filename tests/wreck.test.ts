import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CarMesh } from '../src/vehicles/carMesh';
import { carParts, drawCar, housing } from '../src/vehicles/carParts';
import { CAR_CATALOG, CAR_SPECS } from '../src/vehicles/catalog';
import { makeExtras } from '../src/vehicles/extras';
import { GLASS } from '../src/vehicles/loft';
import { Flight, type Surroundings } from '../src/vehicles/looseMotion';
import { tuned } from '../src/vehicles/tuning';
import { crashAt, Wreck } from '../src/vehicles/wreck';
import { type PieceId, wreckParts } from '../src/vehicles/wreckParts';

const PIECES: PieceId[] = [
  'bonnet',
  'boot',
  'doorLeft',
  'doorRight',
  'bumperFront',
  'bumperBack',
  'mirrorLeft',
  'mirrorRight',
];
const corners = (g?: THREE.BufferGeometry) => (g ? (g.index?.count ?? g.attributes.position.count) : 0);

it('gives back everything that it has taken from the graphics card', () => {
  // A canvas on which one can paint anything, and nothing happens.
  const paint: object = new Proxy(() => paint, {
    get: (_, name) => (name === Symbol.toPrimitive ? () => 0 : paint),
    set: () => true,
  });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => paint }) });
  const scene = new THREE.Scene(),
    wreck = new Wreck(CAR_SPECS[0], new THREE.MeshPhysicalMaterial(), new THREE.MeshBasicMaterial(), {
      scene,
      ground: () => 0,
      wall: () => undefined,
    } as unknown as Surroundings),
    drawn = new Set<THREE.BufferGeometry>(),
    given = new Set<THREE.BufferGeometry>();
  const collect = () =>
    wreck.group.traverse((o) => {
      // Shapes that belong to all wrecks of this car stay.
      if (o instanceof THREE.Mesh && Object.keys(o.geometry.attributes).length) drawn.add(o.geometry);
    });
  collect();
  wreck.sitInside(true);
  collect();
  for (const g of drawn) g.addEventListener('dispose', () => given.add(g));
  wreck.dispose();
  const { rest, panes, pieces, innards } = wreckParts(CAR_SPECS[0]),
    shared = new Set([
      innards,
      ...panes.map((p) => p.shape),
      ...[rest, ...Object.values(pieces)].flatMap((p) => p.skins),
    ]);
  expect([...drawn].filter((g) => !given.has(g) && !shared.has(g)).length).toBe(0);
  vi.unstubAllGlobals();
});

describe.each(CAR_SPECS.map((s) => [s.id, s] as const))('%s as a wreck', (_, spec) => {
  const { rest, panes, pieces } = wreckParts(spec),
    all = [rest, ...Object.values(pieces)];

  it('has all its pieces, and none of them is empty', () => {
    expect(Object.keys(pieces).sort()).toEqual([...PIECES].sort());
    for (const id of PIECES) {
      const p = pieces[id]!;
      const size = [...p.skins, p.painted, p.detail, p.shiny].reduce((sum, g) => sum + corners(g), 0);
      expect(size, id).toBeGreaterThan(50);
    }
  });
  it('is the same car, only sawn: nothing is missing or there twice', () => {
    const car = drawCar(spec);
    const skins = all.flatMap((p) => p.skins).concat(panes.map((p) => p.shape));
    expect(skins.reduce((sum, g) => sum + corners(g), 0)).toBe(corners(car.shell) + corners(car.cabin));
    for (const k of ['painted', 'detail', 'shiny', 'plates', 'windows', 'lamps', 'brakes'] as const)
      expect(
        all.reduce((sum, p) => sum + corners(p[k]), 0),
        k,
      ).toBe(corners(car[k].geometry()));
  });
  it('leaves nothing in the air where a piece was', () => {
    // Whatever is fixed to the bonnet, the bumpers and the back goes with them.
    const lies = (g: THREE.BufferGeometry | undefined, test: (x: number, y: number, z: number) => boolean) => {
      const p = g?.attributes.position;
      let n = 0;
      for (let i = 0; p && i < p.count; i++) if (test(p.getX(i), p.getY(i), p.getZ(i))) n++;
      return n;
    };
    const { panels } = CAR_CATALOG[spec.id],
      { top, front, back } = drawCar(spec),
      [from, to] = panels.bonnet;
    for (const k of ['detail', 'painted', 'shiny', 'lamps'] as const)
      expect(
        lies(rest[k], (x, y, z) => Math.abs(x) < 0.45 && z > from + 0.05 && z < to - 0.05 && y > top(z) + 0.02),
        `${k} over the bonnet`,
      ).toBe(0);
    expect(corners(pieces.bonnet!.detail), 'the gap around the bonnet').toBeGreaterThan(50);
    for (const k of ['lamps', 'shiny', 'plates'] as const)
      expect(
        lies(rest[k], (_x, _y, z) => z > front + 0.08),
        `${k} in front of the car`,
      ).toBe(0);
    if (panels.boot !== 'wing') expect(lies(rest.brakes, (_x, _y, z) => z < back + 0.02)).toBe(0);
  });
  it('has left things on the left and front things in front', () => {
    expect(pieces.doorLeft!.middle.x).toBeGreaterThan(0.5);
    expect(pieces.doorRight!.middle.x).toBeLessThan(-0.5);
    expect(pieces.bonnet!.middle.z).toBeGreaterThan(0.8);
    expect(pieces.boot!.middle.z).toBeLessThan(-1.2);
  });
});

describe('crashes', () => {
  const spec = CAR_SPECS[0];
  it('are felt on the side where they happen, wherever the car looks', () => {
    for (const yaw of [0, 1, 2.5, -2]) {
      const sin = Math.sin(yaw),
        cos = Math.cos(yaw);
      // The normal points from the wall to the car.
      const ahead = crashAt(spec, yaw, { nx: -sin, nz: -cos }, 10);
      expect(ahead.front).toBeCloseTo(1);
      expect(ahead.at.z).toBeGreaterThan(1);
      expect(ahead.push.z).toBeLessThan(-0.3);
      const left = crashAt(spec, yaw, { nx: -cos, nz: sin }, 10);
      expect(left.left).toBeCloseTo(1);
      expect(left.at.x).toBeGreaterThan(0.5);
      expect(left.push.x).toBeLessThan(-0.3);
    }
  });
});

describe('a piece that flies off', () => {
  const flat: Surroundings = { scene: new THREE.Group(), ground: () => 0, wall: () => undefined };
  const fly = (wheel: number) => {
    const object = new THREE.Group(),
      flight = new Flight(object, new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0), 0.1, wheel);
    flight.speed.set(4, 5, 3);
    flight.spin.set(5, 3, -6);
    let knocks = 0;
    for (let t = 0; t < 14; t += 1 / 60) if (flight.update(1 / 60, flat) > 0) knocks++;
    return { flight, object, knocks };
  };
  it.each([
    ['door', 0],
    ['wheel', 0.34],
  ])('lands, lies flat and stays there (%s)', (_, wheel) => {
    const { flight, knocks } = fly(wheel);
    expect(knocks).toBeGreaterThan(0);
    expect(flight.resting).toBe(true);
    expect(flight.at.y).toBeCloseTo(0.18, 1);
    const up = new THREE.Vector3(1, 0, 0).applyQuaternion(flight.turn);
    expect(Math.abs(up.y)).toBeGreaterThan(0.99);
  });
  it('comes back exactly to its place on the car', () => {
    const { flight, object } = fly(0),
      car = new THREE.Matrix4().makeRotationY(0.7).setPosition(3, 0.1, -8);
    flight.comeBack(1, car);
    object.updateMatrix();
    object.matrix.elements.forEach((v, i) => {
      expect(v).toBeCloseTo(car.elements[i], 5);
    });
  });
});

describe.each(CAR_SPECS.map((s) => [s.id, s] as const))('%s from close by', (_, spec) => {
  const car = drawCar(spec);
  it('has somebody at the wheel who fits inside', () => {
    const { interior, shell, cabin } = carParts(spec);
    const outer = new THREE.Box3();
    for (const g of [shell, cabin]) if (g) outer.union(new THREE.Box3().setFromBufferAttribute(at(g)));
    const inner = new THREE.Box3().setFromBufferAttribute(at(interior));
    expect(outer.containsBox(inner), JSON.stringify({ inner, outer })).toBe(true);
  });
  it('leaves the road in sight for the camera on the bonnet', () => {
    const { shell, cabin, painted, detail, shiny } = carParts(spec),
      side = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
      meshes = [shell, cabin, painted, detail, shiny].flatMap((g) => (g ? [new THREE.Mesh(g, side)] : [])),
      camera = new THREE.PerspectiveCamera(68, 16 / 9, 0.1, 50),
      { height, forward } = spec.bonnetView;
    camera.position.set(0, height, forward);
    camera.lookAt(0, height - 0.75, 12);
    camera.updateMatrixWorld();
    const ray = new THREE.Raycaster();
    let hidden = 0;
    // Only the upper two thirds: at the bottom there may be as much bonnet as it likes.
    for (let x = -0.9; x < 1; x += 0.2)
      for (let y = -0.3; y < 1; y += 0.2) {
        ray.setFromCamera(new THREE.Vector2(x, y), camera);
        if (ray.intersectObjects(meshes).length) hidden++;
      }
    expect(hidden / 70).toBeLessThan(0.15);
  });
  it('has pictures on its lamps, each inside its own field', () => {
    for (const batch of [car.lamps, car.brakes]) {
      const uv = batch.geometry()!.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        expect(uv.getX(i)).toBeGreaterThan(0);
        expect(uv.getX(i)).toBeLessThan(1);
        expect(uv.getY(i)).toBeGreaterThan(0);
        expect(uv.getY(i)).toBeLessThan(1);
      }
    }
  });
});
const at = (g: THREE.BufferGeometry) => g.attributes.position as THREE.BufferAttribute;

it('wheel housings are seen from the wheel', () => {
  const shape = { ...CAR_CATALOG.bean.body, wheels: [0], wheelY: 0.33, arch: 0.4 };
  for (const side of [1, -1] as const) {
    const g = housing(shape, 0.5, 0.8, side),
      p = at(g),
      n = g.attributes.normal,
      wheel = new THREE.Vector3(side * 0.65, 0.05, 0);
    for (let i = 0; i < p.count; i++) {
      const to = wheel.clone().sub(new THREE.Vector3().fromBufferAttribute(p, i));
      expect(to.dot(new THREE.Vector3().fromBufferAttribute(n as THREE.BufferAttribute, i))).toBeGreaterThan(0);
    }
  }
});

describe('the engine after a crash', () => {
  const paint: object = new Proxy(() => paint, {
    get: (_, name) => (name === Symbol.toPrimitive ? () => 0 : paint),
    set: () => true,
  });
  const around = { scene: new THREE.Scene(), ground: () => 0, wall: () => undefined } as unknown as Surroundings;
  const front = (g: THREE.BufferGeometry) => {
    const { array } = g.attributes.position;
    let z = -Infinity;
    for (let i = 2; i < array.length; i += 3) z = Math.max(z, array[i]);
    return z;
  };
  it.each(CAR_SPECS.map((s) => [s.id, s] as const))('does not stick out of the crumpled nose of %s', (_, spec) => {
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => paint }) });
    const wreck = new Wreck(spec, new THREE.MeshPhysicalMaterial(), new THREE.MeshBasicMaterial(), around),
      size = wreckParts(spec).innards.attributes.position.count,
      meshes = wreck.group.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh),
      engine = meshes.find((m) => m.geometry.attributes.position.count === size)!,
      body = meshes.filter((m) => Array.isArray(m.material));
    // Into a wall, twice, until nothing goes any more
    for (let n = 0; n < 2; n++) wreck.hit(crashAt(spec, 0, { nx: 0, nz: -1, end: 1 }, 20), new THREE.Vector3());
    expect(front(engine.geometry)).toBeLessThan(Math.max(...body.map((m) => front(m.geometry))) + 0.03);
    vi.unstubAllGlobals();
  });
});

describe('stripes on a wreck', () => {
  it('are dented with the metal below them, and open with the bonnet', () => {
    const paint: object = new Proxy(() => paint, {
      get: (_, name) => (name === Symbol.toPrimitive ? () => 0 : paint),
      set: () => true,
    });
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => paint }) });
    const around = { scene: new THREE.Scene(), ground: () => 0, wall: () => undefined } as unknown as Surroundings;
    for (const id of ['bean', 'limo']) {
      const spec = tuned(CAR_SPECS.find((s) => s.id === id)!, { stripes: 'white' }),
        mesh = new CarMesh(spec, 0xffffff),
        white = (o: THREE.Object3D) =>
          o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial && o.material.polygonOffset,
        seen = () => {
          const found: THREE.Mesh[] = [];
          mesh.root.traverseVisible((o) => {
            if (white(o)) found.push(o as THREE.Mesh);
          });
          return found;
        },
        corners = (all: THREE.Mesh[]) => all.reduce((n, m) => n + m.geometry.index!.count, 0),
        whole = seen();
      expect(whole, id).toHaveLength(1);
      const before = corners(whole);
      mesh.crash(crashAt(spec, 0, { nx: 0, nz: -1, end: 1 }, 20), 0, 15, around);
      const pieces = seen();
      // All of it is still there, in parts: on the bonnet, on the boot, and on what is between them.
      expect(pieces.length, id).toBeGreaterThan(1);
      expect(pieces.includes(whole[0]), id).toBe(false);
      expect(corners(pieces), id).toBe(before);
      const old = whole[0].geometry.attributes.position,
        deepest = Math.max(
          ...pieces.map(({ geometry: { attributes } }) => {
            let d = 0;
            for (let i = 0; i < old.count; i++) d = Math.max(d, Math.abs(attributes.position.getZ(i) - old.getZ(i)));
            return d;
          }),
        );
      expect(deepest, id).toBeGreaterThan(0.1);
      mesh.repair();
      expect(seen()[0] === whole[0], id).toBe(true);
    }
    vi.unstubAllGlobals();
  });
});

/**
 * What kind of surface somebody sees who looks straight down on a point. The triangles are sorted into small squares
 * first: a ray for each point would try all of them, and that took half a minute.
 */
function seenFromAbove(shapes: THREE.BufferGeometry[]) {
  const SQUARE = 0.05,
    squares = new Map<string, { t: THREE.Triangle; kind: number }[]>(),
    square = (v: number) => Math.floor(v / SQUARE);
  for (const g of shapes)
    for (const { start, count, materialIndex = 0 } of g.groups.length ? g.groups : [{ start: 0, count: Infinity }])
      for (let i = start; i < Math.min(start + count, (g.index ?? g.attributes.position).count); i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) =>
            new THREE.Vector3().fromBufferAttribute(g.attributes.position, g.index ? g.index.getX(i + k) : i + k),
          ),
          one = { t: new THREE.Triangle(a, b, c), kind: materialIndex };
        for (let x = square(Math.min(a.x, b.x, c.x)); x <= square(Math.max(a.x, b.x, c.x)); x++)
          for (let z = square(Math.min(a.z, b.z, c.z)); z <= square(Math.max(a.z, b.z, c.z)); z++) {
            const key = `${x}|${z}`,
              list = squares.get(key);
            if (list) list.push(one);
            else squares.set(key, [one]);
          }
      }
  const down = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0)),
    hit = new THREE.Vector3();
  return (x: number, z: number) => {
    let top = -Infinity,
      kind: number | undefined;
    down.origin.set(x, 9, z);
    for (const { t, kind: k } of squares.get(`${square(x)}|${square(z)}`) ?? [])
      if (down.intersectTriangle(t.a, t.b, t.c, false, hit) && hit.y > top) {
        top = hit.y;
        kind = k;
      }
    return kind;
  };
}

describe('stripes', () => {
  it('are on the paint and never on a window, on every car', () => {
    for (const plain of CAR_SPECS)
      for (const body of ['usual', 'limo']) {
        const spec = tuned(plain, { stripes: 'white', body }),
          parts = carParts(spec),
          { stripes } = makeExtras(spec, parts, new THREE.MeshBasicMaterial())!,
          at = stripes!.geometry.attributes.position,
          index = stripes!.geometry.index!,
          seen = seenFromAbove([parts.shell, parts.cabin].flatMap((g) => g ?? []));
        let onGlass = 0;
        for (let i = 0; i < index.count; i += 3) {
          const middle = [0, 1, 2]
            .reduce(
              (v, k) => v.add(new THREE.Vector3().fromBufferAttribute(at, index.getX(i + k))),
              new THREE.Vector3(),
            )
            .divideScalar(3);
          if (seen(middle.x, middle.z) === GLASS) onGlass++;
        }
        expect(index.count, plain.id).toBeGreaterThan(60);
        // At the very edge of a window one of them may look over it.
        expect(onGlass, `${plain.id} ${body}`).toBeLessThanOrEqual(10);
      }
  });
  it('can be seen by whoever sits inside, also after a crash', () => {
    const paint: object = new Proxy(() => paint, {
      get: (_, name) => (name === Symbol.toPrimitive ? () => 0 : paint),
      set: () => true,
    });
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => paint }) });
    const spec = tuned(CAR_SPECS[0], { stripes: 'white', engine: 'big' }),
      mesh = new CarMesh(spec, 0xffffff),
      seen = () => {
        let n = 0;
        mesh.root.traverseVisible((o) => {
          if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial && o.material.polygonOffset)
            n++;
        });
        return n;
      };
    mesh.sitInside(true);
    expect(seen()).toBe(1);
    mesh.crash(crashAt(spec, 0, { nx: 0, nz: -1, end: 1 }, 14), 0, 9, {
      scene: new THREE.Scene(),
      ground: () => 0,
      wall: () => undefined,
    } as unknown as Surroundings);
    expect(seen()).toBeGreaterThan(0);
    vi.unstubAllGlobals();
  });
});
