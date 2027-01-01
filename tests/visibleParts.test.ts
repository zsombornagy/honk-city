import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { carParts } from '../src/vehicles/carParts';
import { CAR_SPECS, type CarSpec } from '../src/vehicles/catalog';
import { makeExtras } from '../src/vehicles/extras';
import { itemsOf } from '../src/vehicles/looks';
import { type Setup, SHELVES, tuned } from '../src/vehicles/tuning';
import { trialText, triedPart } from '../src/vehicles/tuningShop';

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
  it('racing tyres and bath soap look different from the usual ones', () => {
    const [spec] = CAR_SPECS;
    for (const tyres of ['race', 'hard']) expect(extras(tuned(spec, { tyres }))?.tyre, tyres).toBeDefined();
    expect(extras(tuned(spec, { tyres: 'rough' }))?.tyre).toBeUndefined();
    expect(extras(spec)).toBeUndefined();
  });
  it('engines also sound different', () => {
    const [spec] = CAR_SPECS,
      voices = ['', 'big', 'electric', 'small'].map((engine) => JSON.stringify(tuned(spec, { engine }).engine));
    expect(new Set(voices).size).toBe(4);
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
