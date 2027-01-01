import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { carParts, drawCar } from '../src/vehicles/carParts';
import { CAR_SPECS, type CarId, carSpec } from '../src/vehicles/catalog';
import { mirrorPlace } from '../src/vehicles/cockpit';

/** All that one sees of a car, each part with its name. */
function model(id: CarId) {
  const car = drawCar(carSpec(id)),
    group = new THREE.Group(),
    add = (name: string, shape?: THREE.BufferGeometry) => {
      if (!shape) return;
      const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      mesh.name = name;
      group.add(mesh);
    };
  add('shell', car.shell);
  add('cabin', car.cabin);
  for (const k of ['painted', 'detail', 'shiny', 'plates', 'lamps', 'brakes'] as const) add(k, car[k].geometry());
  group.updateMatrixWorld(true);
  /** What somebody sees first who looks at this point from in front (1) or from behind (-1). */
  const seen = (x: number, y: number, from: 1 | -1 = 1) =>
    new THREE.Raycaster(new THREE.Vector3(x, y, 9 * from), new THREE.Vector3(0, 0, -from)).intersectObject(group)[0];
  const beside = (y: number, z: number) =>
    new THREE.Raycaster(new THREE.Vector3(9, y, z), new THREE.Vector3(-1, 0, 0)).intersectObject(group)[0];
  const part = (name: string) => (group.getObjectByName(name) as THREE.Mesh).geometry.attributes.position;
  return { car, seen, beside, part };
}

describe.each(CAR_SPECS.map((s) => [s.id] as const))('%s', (id) => {
  const { seen, part } = model(id);
  it('has number plates that one can read', () => {
    const at = part('plates');
    for (const from of [1, -1] as const) {
      const ys: number[] = [];
      for (let i = 0; i < at.count; i++) if (at.getZ(i) * from > 0) ys.push(at.getY(i));
      if (!ys.length) continue;
      const y = (Math.min(...ys) + Math.max(...ys)) / 2;
      const hidden = [];
      for (let x = -0.22; x <= 0.221; x += 0.055)
        for (const up of [-0.045, 0, 0.03])
          if (seen(x, y + up, from)?.object.name !== 'plates') hidden.push([x.toFixed(2), up]);
      // An exhaust pipe may cover a corner.
      expect(hidden.length, `${from > 0 ? 'in front' : 'at the back'}: ${hidden.join(' | ')}`).toBeLessThan(3);
    }
  });
});

describe('details of the new cars', () => {
  /** The highest and the lowest point of what stands out in front, near the middle. */
  const reach = (id: CarId, name: string, beyond: number, half: number, above = 0) => {
    const { car, part } = model(id),
      at = part(name),
      ys: number[] = [];
    for (let i = 0; i < at.count; i++)
      if (at.getZ(i) > car.front + beyond && Math.abs(at.getX(i)) < half && at.getY(i) > above) ys.push(at.getY(i));
    return [Math.min(...ys), Math.max(...ys)];
  };
  it('puts the columns of Baron Bling between the two beams', () => {
    const [low, high] = reach('baron', 'shiny', 0.045, 0.31, 0.44);
    expect(low).toBeGreaterThan(0.45);
    expect(high).toBeLessThan(0.87);
  });
  it('shows both chrome strips of Baron Bling, and a round fuel flap', () => {
    const { beside, part } = model('baron');
    for (const y of [0.34, 0.92])
      for (const z of [-0.6, 0.6]) expect(beside(y, z)?.object.name, `${y} ${z}`).toBe('shiny');
    // The ring lies on the paint: next to each of its points the car is as wide as there.
    const at = part('detail');
    for (let i = 0; i < at.count; i++) {
      const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)],
        r = Math.hypot(y - 0.84, z + 1.95);
      if (x < 0 && r > 0.058 && r < 0.072) expect(Math.abs(beside(y, z)!.point.x + x), `${y} ${z}`).toBeLessThan(0.02);
    }
  });
  it('keeps the net of Quick Quentin in its mouth', () => {
    const [low, high] = reach('estate', 'detail', 0.036, 0.36, 0.31);
    expect(low).toBeGreaterThan(0.28);
    expect(high).toBeLessThan(0.62);
  });
  it.each([
    ['wedge', 0.48, 0.72, [0.27, 0.31, 0.35]],
    ['estate', 0.54, 0.74, [0.3, 0.33, 0.36]],
  ] as const)('shows no paint in the outer air intakes of %s', (id, from, to, heights) => {
    const { seen } = model(id);
    for (const s of [-1, 1])
      for (let x = from; x <= to + 0.001; x += 0.02)
        for (const y of heights) expect(seen(s * x, y)?.object.name, `${s * x} ${y}`).toBe('detail');
  });
  it('lets nothing stick out of the wing of Lady Lightning', () => {
    const { car, part } = model('wedge'),
      highest = (name: string) => {
        const at = part(name);
        let y = 0;
        for (let i = 0; i < at.count; i++)
          if (at.getZ(i) < car.back + 0.3 && Math.abs(at.getX(i)) > 0.5 && Math.abs(at.getX(i)) < 0.65)
            y = Math.max(y, at.getY(i));
        return y;
      };
    expect(highest('detail')).toBeLessThan(highest('painted'));
  });
});

describe.each(CAR_SPECS.map((s) => [s.id] as const))('the seat of %s', (id) => {
  const { seat } = carParts(carSpec(id)),
    { eye, roof, header } = seat,
    up = (y: number, z: number) => (Math.atan2(y - eye[1], z - eye[2]) * 180) / Math.PI;
  it('has a windscreen that shows more than a slit', () => {
    expect(up(roof, header)).toBeGreaterThan(20);
  });
  it('has thin pillars: nothing wide is in the way on the left', () => {
    const { shell, cabin } = drawCar(carSpec(id)),
      from = new THREE.Vector3(...eye),
      skins = [shell, cabin].flatMap((g) => {
        if (!g) return [];
        const all = Array.from({ length: 4 }, () => new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
        return [new THREE.Mesh(g, all)];
      });
    const dark: number[] = [];
    // From straight ahead to where the picture ends, at the height where cars and houses are
    for (let degrees = 0; degrees <= 46; degrees++) {
      const a = (degrees * Math.PI) / 180,
        ray = new THREE.Raycaster(from, new THREE.Vector3(Math.sin(a), 0.05, Math.cos(a)).normalize(), 0, 4),
        first = ray
          .intersectObjects(skins)
          .filter((h) => h.face!.materialIndex === 0 || h.face!.materialIndex === 2)[0];
      if (first && first.distance < 2.2) dark.push(degrees);
    }
    expect(dark.length, dark.join()).toBeLessThan(10);
  });
  it('looks over its own engine: one sees the road and the car ahead', () => {
    const { shell, painted, detail, shiny } = carParts(carSpec(id)),
      from = new THREE.Vector3(...eye),
      both = () => new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
      skins = [shell, painted, detail, shiny].flatMap((g) =>
        g ? [new THREE.Mesh(g, g.groups.length ? Array.from({ length: 6 }, both) : both())] : [],
      ),
      free = (x: number, y: number, far: number) => {
        const way = new THREE.Vector3(x, y, far).sub(from);
        // The dashboard is drawn apart, and nothing of the car is nearer than that.
        return !new THREE.Raycaster(from, way.clone().normalize(), 0.95, way.length()).intersectObjects(skins).length;
      };
    // The own lane, from its left line to its right one
    for (const x of [1.5, 0.8, 0, -0.8, -1.5]) expect(free(x, 0, 18), `road, ${x} m to the side`).toBe(true);
    for (const x of [0.8, 0, -0.8]) expect(free(x, 0.9, 9.5), `car ahead, ${x} m to the side`).toBe(true);
  });
  it('leaves room for a dashboard between the gauges and the windscreen', () => {
    // As in `Cockpit`: the gauges are 60 cm in front of the eyes.
    expect(seat.cowl - (eye[2] + 0.6) + 0.1).toBeGreaterThan(0.05);
  });
  it('has a mirror that hangs above the road ahead', () => {
    const at = mirrorPlace(seat);
    // Half of the glass is about 4 degrees high.
    expect(up(at.y, at.z) - 4).toBeGreaterThan(8);
    expect(up(at.y, at.z)).toBeLessThan(20);
  });
});
