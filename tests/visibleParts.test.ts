import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { carParts } from '../src/vehicles/carParts';
import { CAR_CATALOG, CAR_SPECS, type CarSpec } from '../src/vehicles/catalog';
import { cutThings, makeExtras } from '../src/vehicles/extras';
import { itemsOf } from '../src/vehicles/looks';
import { thingsIn } from '../src/vehicles/stretch';
import { type Setup, SHELVES, tuned } from '../src/vehicles/tuning';
import { trialText, triedPart } from '../src/vehicles/tuningShop';
import { wreckParts } from '../src/vehicles/wreckParts';

vi.mock('../src/vehicles/materials', async (real) => ({
  ...(await real<object>()),
  detail: new (await import('three')).MeshStandardMaterial(),
}));
const paint = new THREE.MeshStandardMaterial(),
  extras = (spec: CarSpec) => makeExtras(spec, carParts(spec), paint),
  boxOf = (things: THREE.Object3D[]) => {
    const box = new THREE.Box3();
    for (const t of things) box.expandByObject(t, true);
    return box;
  };

describe('parts that one sees', () => {
  const visible: [Setup, string][] = [
    [{ engine: 'big' }, 'a big engine'],
    [{ engine: 'electric' }, 'a battery'],
    [{ engine: 'small' }, 'a small engine'],
    [{ body: 'armour' }, 'iron plates'],
    [{ body: 'light' }, 'sticky tape'],
  ];
  it.each(visible)('%j: shows %2$s on every car, and it touches the car everywhere', (setup) => {
    for (const plain of CAR_SPECS) {
      const spec = tuned(plain, setup),
        things = extras(spec)?.body ?? [];
      expect(things.length, plain.id).toBeGreaterThan(0);
      const box = boxOf(things),
        shell = new THREE.Box3().setFromBufferAttribute(
          carParts(spec).shell.attributes.position as THREE.BufferAttribute,
        ),
        { cabin } = carParts(spec);
      if (cabin)
        shell.union(new THREE.Box3().setFromBufferAttribute(cabin.attributes.position as THREE.BufferAttribute));
      // Nothing hangs in the air beside the car, and nothing is so large that the road is gone.
      expect(box.max.x - shell.max.x, plain.id).toBeLessThan(0.25);
      expect(box.max.z - shell.max.z, plain.id).toBeLessThan(0.55);
      expect(shell.min.z - box.min.z, plain.id).toBeLessThan(0.45);
      expect(box.min.y, plain.id).toBeGreaterThan(0.05);
      expect(box.max.y - shell.max.y, plain.id).toBeLessThan(0.6);
      // And one sees it: it reaches out of the body somewhere.
      const ray = new THREE.Raycaster(),
        solid = [carParts(spec).shell, cabin].flatMap((g) =>
          g ? [new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))] : [],
        ),
        from = new THREE.Vector3(4, 4, 6);
      let free = 0;
      for (const t of things)
        t.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return;
          const at = o.geometry.attributes.position;
          for (let i = 0; i < at.count; i += 7) {
            const p = o.localToWorld(new THREE.Vector3().fromBufferAttribute(at, i)),
              way = p.clone().sub(from);
            ray.set(from, way.clone().normalize());
            ray.far = way.length() - 0.01;
            if (!ray.intersectObjects(solid, false).length) free++;
          }
        });
      expect(free, plain.id).toBeGreaterThan(5);
    }
  });
  it('racing tyres and bath soap are smooth on every car, also over knobbly ones', () => {
    for (const plain of CAR_SPECS) {
      for (const tyres of ['race', 'hard']) {
        const spec = tuned(plain, { tyres }),
          tyre = extras(spec)!.tyre!;
        // Nothing of the tyre below looks out at the tread.
        const usual = carParts(spec).wheel.attributes.position;
        let most = 0;
        for (let i = 0; i < usual.count; i++) most = Math.max(most, Math.hypot(usual.getY(i), usual.getZ(i)));
        tyre.computeBoundingBox();
        expect(tyre.boundingBox!.max.y, `${plain.id} ${tyres}`).toBeGreaterThan(most * 0.995);
      }
      expect(extras(tuned(plain, { tyres: 'rough' }))?.tyre).toBeUndefined();
      expect(extras(plain)).toBeUndefined();
    }
  });
  it('engines sound as different as they look', () => {
    const [spec] = CAR_SPECS,
      [usual, big, electric, small] = [undefined, 'big', 'electric', 'small'].map(
        (engine) => tuned(spec, { engine }).engine,
      );
    expect(big.pipe).toBeGreaterThan(usual.pipe * 1.3);
    expect(big.burble).toBeGreaterThan(0.8);
    expect(electric.redline).toBeGreaterThan(12000);
    expect(electric.clatter + electric.pops + electric.burble).toBe(0);
    expect(small.clatter).toBeGreaterThan(0.7);
    expect(small.redline).toBeGreaterThan(usual.redline * 1.2);
  });
  const centres = (g: THREE.BufferGeometry) =>
    thingsIn(g).map((corners) => {
      const box = new THREE.Box3();
      for (const i of corners) box.expandByPoint(new THREE.Vector3().fromBufferAttribute(g.attributes.position, i));
      return box.getCenter(new THREE.Vector3());
    });
  it('the iron body has plates on both sides, and its ram is at the nose and not in the air', () => {
    for (const plain of CAR_SPECS) {
      const spec = tuned(plain, { body: 'armour' }),
        [plates] = extras(spec)!.loose!,
        all = centres(plates),
        sill = CAR_CATALOG[plain.id].body.sill;
      for (const s of [-1, 1])
        expect(
          all.filter((c) => c.x * s > plain.width * 0.25 && Math.abs(c.z) < plain.length * 0.25).length,
          plain.id,
        ).toBeGreaterThan(4);
      const teeth = all.filter((c) => c.z > plain.length / 2);
      expect(teeth.length, plain.id).toBeGreaterThan(3);
      for (const t of teeth) expect(t.y, plain.id).toBeGreaterThan(sill - 0.02);
    }
  });
  it('the battery has a cable along every car, and a plug', () => {
    for (const plain of CAR_SPECS) {
      const spec = tuned(plain, { engine: 'electric' }),
        all = centres(extras(spec)!.loose!.at(-1)!);
      expect(all.length, plain.id).toBeGreaterThan(18);
      expect(Math.min(...all.map((c) => c.z)), plain.id).toBeLessThan(-plain.length * 0.3);
    }
  });
  it('nothing is hidden in what the car has on its roof or its bonnet already', () => {
    for (const plain of CAR_SPECS)
      for (const engine of ['big', 'small', 'electric']) {
        const spec = tuned(plain, { engine }),
          parts = carParts(spec),
          { duck } = extras(spec)!,
          meshes = [parts.detail, parts.shiny, parts.painted].flatMap((g) =>
            g ? [new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))] : [],
          ),
          top = duck!.base + duck!.high,
          ray = new THREE.Raycaster(new THREE.Vector3(0, 9, duck!.z), new THREE.Vector3(0, -1, 0)),
          under = ray.intersectObjects(meshes, false)[0]?.point.y ?? 0;
        expect(top, `${plain.id} ${engine}`).toBeGreaterThan(under + 0.1);
      }
  });
  it('whoever sits inside still sees the road over the engine', () => {
    for (const plain of CAR_SPECS)
      for (const body of ['usual', 'limo']) {
        const spec = tuned(plain, { engine: 'big', body }),
          {
            seat: { eye },
          } = carParts(spec),
          made = extras(spec)!,
          { mesh, base, duck } = { mesh: made.duck!.mesh, base: made.duck!.base, duck: made.duck! };
        // Where it would be in the way all the same one only hears it.
        if (!duck.inside) continue;
        mesh.scale.y = duck.inside;
        mesh.updateMatrixWorld(true);
        const from = new THREE.Vector3(...eye),
          hidden = [
            [0, 0, 18],
            [1.5, 0, 18],
            [-1.5, 0, 18],
            [0, 0.9, 9.5],
            [0.8, 0.9, 9.5],
          ].filter(([x, y, z]) => {
            const way = new THREE.Vector3(x, y, z).sub(from);
            return new THREE.Raycaster(from, way.clone().normalize(), 0.5, way.length()).intersectObject(mesh).length;
          });
        expect(hidden.length, `${plain.id} ${body} ${base}`).toBe(0);
      }
  });
  it('goes with the pieces of a wreck: the engine with the bonnet, plates with the doors, the ram with the bumper', () => {
    const spec = tuned(CAR_SPECS[0], { engine: 'big', body: 'armour' }),
      { pieces } = wreckParts(spec),
      made = extras(spec)!,
      cut = made.loose!.flatMap((g) => cutThings(g, pieces));
    const of = (piece?: string) => cut.filter((c) => c.piece === piece).reduce((n, c) => n + c.shape.index!.count, 0);
    for (const piece of ['bonnet', 'doorLeft', 'doorRight', 'bumperFront'])
      expect(of(piece), piece).toBeGreaterThan(50);
    expect(cut.reduce((n, c) => n + c.shape.index!.count, 0)).toBe(made.loose!.reduce((n, g) => n + g.index!.count, 0));
  });
});

describe('a test drive', () => {
  it('says which part is tried, and what is good and bad about it', () => {
    const save = { car: 'bean', setups: { bean: { engine: 'small', stripes: 'red' } }, parts: {} } as never;
    for (const shelf of SHELVES)
      for (const item of itemsOf(shelf)) {
        const setup = { engine: 'small', stripes: 'red', [shelf.id]: item.id },
          tried = triedPart(save, setup);
        if (setup.engine === 'small' && setup.stripes === 'red' && (shelf.id === 'engine' || shelf.id === 'stripes')) {
          expect(tried).toBeUndefined();
          continue;
        }
        if (item.id === 'usual') continue;
        expect(tried?.item.id, `${shelf.id} ${item.id}`).toBe(item.id);
        const { title, text } = trialText(save, setup);
        expect(title).toContain(item.name);
        if ('good' in item) {
          expect(text).toContain(item.good);
          expect(text).toContain(item.bad);
        } else expect(text).toContain('looks');
      }
  });
});
