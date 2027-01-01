import * as THREE from 'three';
import { thingsIn } from '../stretch';
import type { PieceId, WreckParts } from '../wreckParts';

/** In a crash, or when a lid opens, each piece of the car takes along what was put onto it. */

/** Cuts the stripes where the bonnet and the boot begin: each piece takes its own part along when it opens. */
export function cutStripes(shape: THREE.BufferGeometry, pieces: WreckParts['pieces']) {
  const at = shape.attributes.position,
    from = shape.index!,
    faces = new Map<PieceId | undefined, number[]>(),
    middle = new THREE.Vector3(),
    lids = (['bonnet', 'boot'] as const).map((id) => {
      const box = new THREE.Box3();
      for (const g of pieces[id]?.skins ?? [])
        box.union(new THREE.Box3().setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute));
      return { id, box: box.expandByVector(new THREE.Vector3(0, 0.03, 0)) };
    });
  for (let i = 0; i < from.count; i += 3) {
    const corners = [from.getX(i), from.getX(i + 1), from.getX(i + 2)];
    middle.set(0, 0, 0);
    for (const c of corners) middle.add(new THREE.Vector3(at.getX(c), at.getY(c), at.getZ(c)).divideScalar(3));
    const lid = lids.find(({ box }) => box.containsPoint(middle))?.id;
    faces.set(lid, [...(faces.get(lid) ?? []), ...corners]);
  }
  return [...faces].map(([piece, index]) => ({ piece, shape: shape.clone().setIndex(index) }));
}

/** So much further than a piece of the car reaches what sits on it, in metres: to the side, up and down, along. */
const SITS_ON: Partial<Record<PieceId, [side: number, up: number, down: number, along: number]>> = {
  bumperFront: [0.2, 0.25, 0.25, 0.45],
  doorLeft: [0.12, 0.1, 0.1, 0.02],
  doorRight: [0.12, 0.1, 0.1, 0.02],
  bonnet: [0.1, 0.5, 0.05, 0.06],
  boot: [0.1, 0.3, 0.05, 0.06],
};
const FROM = new THREE.Vector3();
/** What touches belongs together: a plate and its rivets, a ram with its teeth and its arms. */
function touching(shape: THREE.BufferGeometry) {
  let groups = thingsIn(shape).map((corners) => {
    const box = new THREE.Box3();
    for (const c of corners) box.expandByPoint(FROM.fromBufferAttribute(shape.attributes.position, c));
    return { box, boxes: [box.clone()], corners };
  });
  for (let n = 0; n < groups.length; n++) {
    const one = groups[n];
    for (let again = true; again; ) {
      // Not the box around all of them: two plates beside each other do not touch.
      const more = groups.filter((g) => g !== one && g.boxes.some((a) => one.boxes.some((b) => a.intersectsBox(b))));
      for (const g of more) {
        one.box.union(g.box);
        one.boxes.push(...g.boxes);
        one.corners = [...one.corners, ...g.corners];
      }
      groups = groups.filter((g) => !more.includes(g));
      n = groups.indexOf(one);
      again = more.length > 0;
    }
  }
  return groups;
}
/** Sorts everything that was put onto the car by the piece of it on which it sits: that takes it along when it flies open or off. Each thing stays whole. */
export function cutThings(shape: THREE.BufferGeometry, pieces: WreckParts['pieces']) {
  const from = shape.index!,
    boxes = Object.entries(SITS_ON).flatMap(([id, [side, up, down, along]]) => {
      const box = new THREE.Box3();
      const { skins = [], painted, detail: small, shiny } = pieces[id as PieceId] ?? {};
      // A bumper may be nothing but a chrome bar.
      for (const g of [...skins, painted, small, shiny])
        if (g) box.union(new THREE.Box3().setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute));
      if (box.isEmpty()) return [];
      box.min.sub(new THREE.Vector3(side, down, along));
      box.max.add(new THREE.Vector3(side, up, along));
      return [{ id: id as PieceId, box }];
    }),
    owner = new Map<number, PieceId | undefined>(),
    faces = new Map<PieceId | undefined, number[]>();
  for (const { box: thing, corners } of touching(shape)) {
    const middle = thing.getCenter(new THREE.Vector3()),
      id = boxes.find(({ box }) => box.containsPoint(middle))?.id;
    for (const c of corners) owner.set(c, id);
  }
  for (let i = 0; i < from.count; i += 3) {
    const id = owner.get(from.getX(i)),
      list = faces.get(id) ?? [];
    list.push(from.getX(i), from.getX(i + 1), from.getX(i + 2));
    faces.set(id, list);
  }
  return [...faces].map(([piece, index]) => ({ piece, shape: shape.clone().setIndex(index) }));
}
