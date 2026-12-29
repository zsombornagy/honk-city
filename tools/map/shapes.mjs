/** Puts together what OpenStreetMap keeps in pieces: outlines with holes, and rivers. */
import { areaOf, clip, clipShape, distance, isInside, lengthOf, simplify } from './geometry.mjs';

const same = (a, b) => distance(a, b) < 0.05;

/** Closed rings from lines that touch each other at their ends. */
function closeRings(lines) {
  const open = lines.map((line) => [...line]),
    closed = [];
  while (open.length) {
    let ring = open.pop();
    while (!same(ring[0], ring.at(-1))) {
      const k = open.findIndex((o) => [o[0], o.at(-1)].some((end) => same(end, ring.at(-1))));
      if (k < 0) break;
      const [next] = open.splice(k, 1);
      ring = [...ring, ...(same(next[0], ring.at(-1)) ? next : next.reverse()).slice(1)];
    }
    if (ring.length > 3) closed.push(ring);
  }
  return closed;
}
/** The outlines of a relation, each with its own holes. `lines` are its members: { role, dots }. */
export function outlinesOf(lines) {
  const holes = closeRings(lines.filter((l) => l.role === 'inner').map((l) => l.dots));
  return closeRings(lines.filter((l) => l.role !== 'inner').map((l) => l.dots)).map((dots) => ({
    dots,
    holes: holes.filter((h) => isInside(dots, h[0])),
  }));
}
/** One outline that goes along a narrow slit into each hole, around it and back. So a hole needs no word of its own. */
export function withSlits(dots, holes) {
  let ring = same(dots[0], dots.at(-1)) ? dots.slice(0, -1) : dots;
  for (const h of holes) {
    const hole = same(h[0], h.at(-1)) ? h.slice(0, -1) : h;
    let best = { d: Infinity, i: 0, j: 0 };
    ring.forEach((p, i) => {
      hole.forEach((q, j) => {
        const d = distance(p, q);
        if (d < best.d) best = { d, i, j };
      });
    });
    const { i, j } = best;
    ring = [...ring.slice(0, i + 1), ...hole.slice(j), ...hole.slice(0, j + 1), ...ring.slice(i)];
  }
  return ring;
}
/** Shapes with holes as outlines, without what lies outside of the map. `outer` is where they are cut. */
export function cutShapes(shapes, land, outer, least, error) {
  return shapes
    .filter((s) => areaOf(s.dots) > least && clipShape(s.dots, land).length > 2)
    .map((s) =>
      clipShape(
        withSlits(
          simplify(s.dots, error),
          (s.holes ?? []).filter((h) => areaOf(h) > least).map((h) => simplify(h, error)),
        ),
        outer,
      ),
    )
    .filter((s) => s.length > 2);
}

/** A river comes in many pieces. Where several meet, the longest one goes on. Lines run from the spring to the mouth. */
export function joinRivers(pieces, outer) {
  let all = pieces.map((p) => ({ ...p, metres: lengthOf(p.line) }));
  for (let again = true; again; ) {
    again = false;
    for (const next of all) {
      const above = all
        .filter((p) => p !== next && same(p.line.at(-1), next.line[0]))
        .reduce((a, b) => (a && a.metres >= b.metres ? a : b), undefined);
      if (!above) continue;
      const metres = above.metres + next.metres;
      all = all.filter((p) => p !== above && p !== next);
      all.push({
        line: [...above.line, ...next.line.slice(1)],
        wide: Math.round((above.wide * above.metres + next.wide * next.metres) / metres),
        metres,
      });
      again = true;
      break;
    }
  }
  return all.flatMap(({ line, wide }) =>
    clip(line, outer)
      .filter((part) => lengthOf(part) > 60)
      .map((part) => ({ wide, line: part })),
  );
}
/** Small letters and digits for the name of a file, and the number of the place, because many places have the same name. */
export function mapId(name, kind = '', number = '') {
  const word = name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ł/gi, 'l')
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase()
    .slice(0, 40);
  return `${word || 'place'}-${kind.slice(0, 1)}${number}`;
}
