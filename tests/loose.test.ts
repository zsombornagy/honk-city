import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Colliders } from '../src/world/colliders';
import { plants } from '../src/world/island';
import { plantColliders, topples } from '../src/world/island/forest';
import { Rails, railWalls } from '../src/world/island/rails';
import { type Look, LooseThings, type Owner } from '../src/world/looseThings';

const tree = { name: 'tree' };
/** One tree at 10, 0 in a flat world, and what the picture shows of it. */
function world(falls = false) {
  const obstacles = new Colliders(),
    shown = new Set<object>([tree]);
  obstacles.add({ x: 10, z: 0, hw: 0.4, hd: 0.4, r: 0.4, loose: tree });
  const shape = new THREE.BoxGeometry(),
    material = new THREE.MeshBasicMaterial();
  const owner: Owner = {
    look: (thing): Look | undefined =>
      thing === tree
        ? {
            parts: [{ shape, material }],
            x: 10,
            y: 0,
            z: 0,
            turn: new THREE.Quaternion(),
            size: new THREE.Vector3(1, 1, 1),
            middle: 2,
            falls,
          }
        : undefined,
    show: (thing, on) => void (on ? shown.add(thing) : shown.delete(thing)),
  };
  const loose = new LooseThings(obstacles, [owner], { height: () => 0 });
  return { obstacles, shown, loose };
}
const car = { x: 8, z: 0, vx: 15, vz: 0 };
const wait = (loose: LooseThings, seconds: number, x: number) => {
  for (let t = 0; t < seconds; t += 0.05) loose.update(0.05, { x, z: 0 });
};
const visible = (loose: LooseThings) =>
  loose.group.children.reduce((n, m) => n + (m.visible ? (m as THREE.InstancedMesh).count : 0), 0);

describe('things that a car knocks away', () => {
  it('do not stop a car that knocks, but everybody else', () => {
    const { obstacles } = world(),
      hit: object[] = [];
    expect(obstacles.hit(10, 0, 1, 0, (thing) => hit.push(thing))).toBeUndefined();
    expect(hit).toContain(tree);
    expect(obstacles.hit(10, 0, 1, 0)).toBeDefined();
  });
  it('houses still stop it', () => {
    const { obstacles } = world();
    obstacles.add({ x: 10, z: 0, hw: 2, hd: 2 });
    expect(obstacles.hit(10, 0, 1, 0, () => {})).toBeDefined();
  });
  it('fly away, disappear, and are in nobody’s way', () => {
    const { obstacles, shown, loose } = world();
    expect(loose.knock(tree, car)).toBeDefined();
    expect(shown.has(tree)).toBe(false);
    expect(obstacles.hit(10, 0, 1, 0)).toBeUndefined();
    // Gone is gone: nobody can hit it twice.
    expect(loose.knock(tree, car)).toBeUndefined();
    wait(loose, 1, 10);
    expect(visible(loose)).toBe(1);
    wait(loose, 2, 10);
    expect(visible(loose)).toBe(0);
  });
  it('do not come down on the car', () => {
    const { loose } = world(),
      m = new THREE.Matrix4();
    loose.knock(tree, car);
    for (let t = 0.05; t < 2.4; t += 0.05) {
      loose.update(0.05, car);
      (loose.group.children[0] as THREE.InstancedMesh).getMatrixAt(0, m);
      const middle = new THREE.Vector3(0, 2, 0).applyMatrix4(m);
      // The tree stood ahead of the car, which drives on.
      if (t > 0.4) expect(Math.hypot(middle.x - (8 + 15 * t), middle.z), `after ${t.toFixed(1)} s`).toBeGreaterThan(2);
    }
  });
  it('fall over and stay lying for a while if they are trees', () => {
    const { loose } = world(true),
      m = new THREE.Matrix4(),
      foot = new THREE.Vector3(),
      top = new THREE.Vector3();
    loose.knock(tree, car);
    let highest = 0,
      furthest = 0,
      lies = 0;
    for (let t = 0.05; t < 5; t += 0.05) {
      loose.update(0.05, car);
      (loose.group.children[0] as THREE.InstancedMesh).getMatrixAt(0, m);
      foot.set(0, 0, 0).applyMatrix4(m);
      top.set(0, 4, 0).applyMatrix4(m);
      highest = Math.max(highest, foot.y, top.y);
      furthest = Math.max(furthest, Math.hypot(foot.x - 10, foot.z));
      if (top.y < 0.9) lies += 0.05;
    }
    expect(highest).toBeLessThan(4.01);
    expect(furthest).toBeLessThan(0.1);
    expect(lies).toBeGreaterThan(2);
    // Away from the car, and beside its way
    expect(top.x).toBeGreaterThan(11);
    expect(Math.abs(top.z)).toBeGreaterThan(1);
    wait(loose, 4, 10);
    expect(visible(loose)).toBe(0);
  });
  it('are trees and cacti when they fall, stones and guard rails fly', () => {
    const kinds = new Map(plantColliders(plants).map((c) => [(c.loose as { kind: string }).kind, c.loose!]));
    expect(new Set([...kinds.keys()].filter((k) => topples(k as never)))).toEqual(
      new Set([...kinds.keys()].filter((k) => k !== 'rock')),
    );
  });
  it('come back later, but not in front of the player', () => {
    const { obstacles, shown, loose } = world();
    loose.knock(tree, car);
    wait(loose, 60, 100);
    expect(shown.has(tree)).toBe(false);
    wait(loose, 0.1, 400);
    expect(shown.has(tree)).toBe(true);
    expect(obstacles.hit(10, 0, 1, 0)).toBeDefined();
  });
  it('are all trees, stones and cacti of the island, and every guard rail', () => {
    for (const c of [...plantColliders(plants), ...railWalls()]) expect(c.loose).toBeDefined();
  });
});

describe('guard rails', () => {
  const rails = new Rails();
  it('are drawn where the wall is', () => {
    for (const { loose, x, z } of railWalls()) {
      const look = rails.look(loose!)!,
        end = new THREE.Vector3(0, 0, 1).applyQuaternion(look.turn);
      expect(Math.hypot(look.x - x, look.z - z)).toBeLessThan(0.1);
      expect(Math.abs(end.y)).toBeLessThan(0.5);
    }
  });
  it('disappear one by one', () => {
    const [first, second] = railWalls().map((c) => c.loose!),
      size = (i: number) => {
        const m = new THREE.Matrix4();
        rails.mesh.getMatrixAt(i, m);
        return new THREE.Vector3().setFromMatrixScale(m).x;
      };
    rails.show(first, false);
    expect(size(0)).toBe(0);
    expect(size(1)).toBeCloseTo(1);
    rails.show(first, true);
    expect(size(0)).toBeCloseTo(1);
    expect(rails.look(second)).toBeDefined();
    expect(rails.look({})).toBeUndefined();
  });
});
