import { along, clip, crossings, distance, lengthOf, nearestOnLine, simplify } from './geometry.mjs';

/** What each kind of street of OpenStreetMap is in the game. The rest is left out: footpaths, drives of houses. */
const KINDS = {
  motorway: 'motorway',
  trunk: 'motorway',
  motorway_link: 'slip',
  trunk_link: 'slip',
  primary: 'road',
  secondary: 'road',
  tertiary: 'road',
  primary_link: 'slip',
  secondary_link: 'slip',
  tertiary_link: 'slip',
  unclassified: 'village',
  residential: 'village',
  living_street: 'village',
  track: 'dirt',
};
/** Tracks shorter than this are the way into a field. */
const SHORT_TRACK = 150;
/** Places where roads meet are never closer together than this. */
const CLOSE = 14;
/** Height of a bridge over a road and over a river, and metres of bridge on each side of the crossing. */
const OVER_ROAD = { rise: 6.4, half: 95 },
  OVER_RIVER = { rise: 1.2, half: 12 };

const is = (tag) => !!tag && tag !== 'no';
/** Ten centimetres are enough for a map. */
const tenth = (v) => Math.round(v * 10) / 10;
/** One end of a line at another place. */
const moveEnd = (line, first, to) => (first ? [to, ...line.slice(1)] : [...line.slice(0, -1), to]);

/** Streets, cut where they meet, joined where nothing happens, and with bridges where they cross without meeting. */
export function planRoads(ways, rivers, land) {
  // OpenStreetMap cuts a street wherever anything about it changes. Two streets meet where they share a point.
  const used = new Map();
  const roads = ways
    .filter((w) => KINDS[w.tags.highway] && w.tags.area !== 'yes' && w.tags.access !== 'private')
    .map((w) => {
      const back = w.tags.oneway === '-1',
        // Only a motorway has one direction without saying so. A big road with both on one strip is an ordinary road.
        oneWay = back || w.tags.oneway === 'yes' || (w.tags.highway === 'motorway' && w.tags.oneway !== 'no'),
        big = KINDS[w.tags.highway],
        kind = big === 'motorway' && !oneWay ? 'road' : big,
        round = ['roundabout', 'circular'].includes(w.tags.junction),
        dots = w.dots.map((at, i) => ({ at, id: w.nodes[i] }));
      return {
        name: w.tags.name ?? w.tags.ref ?? '',
        kind,
        oneWay: round || oneWay || undefined,
        dots: back ? dots.reverse() : dots,
        level: Number(w.tags.layer ?? (is(w.tags.bridge) ? 1 : is(w.tags.tunnel) ? -1 : 0)) || 0,
      };
    });
  for (const r of roads)
    r.dots.forEach(({ id }, i) => {
      used.set(id, (used.get(id) ?? 0) + (i === 0 || i === r.dots.length - 1 ? 1 : 2));
    });

  // Pieces from one meeting to the next. `a` and `b` name the ends.
  let pieces = [];
  for (const r of roads) {
    let from = 0;
    for (let i = 1; i < r.dots.length; i++) {
      if (i < r.dots.length - 1 && used.get(r.dots[i].id) < 3) continue;
      const line = r.dots.slice(from, i + 1).map((d) => d.at),
        ends = [r.dots[from].id, r.dots[i].id];
      for (const part of clip(line, land))
        pieces.push({
          ...r,
          dots: undefined,
          line: part,
          a: distance(part[0], line[0]) < 0.01 ? ends[0] : `edge ${part[0]}`,
          b: distance(part.at(-1), line.at(-1)) < 0.01 ? ends[1] : `edge ${part.at(-1)}`,
        });
      from = i;
    }
  }
  const byEnd = () => {
    const at = new Map();
    for (const p of pieces) for (const end of [p.a, p.b]) at.set(end, [...(at.get(end) ?? []), p]);
    return at;
  };
  const rename = (from, to, place) => {
    for (const p of pieces) {
      if (p.a === from) [p.a, p.line] = [to, moveEnd(p.line, true, place)];
      if (p.b === from) [p.b, p.line] = [to, moveEnd(p.line, false, place)];
    }
  };

  // Joined where only two pieces of the same street meet.
  const join = () => {
    for (let again = true; again; ) {
      again = false;
      const meeting = byEnd();
      for (const [end, two] of meeting) {
        if (two.length !== 2 || two[0] === two[1]) continue;
        let [p, q] = two;
        if (p.kind !== q.kind || p.name !== q.name || !p.oneWay !== !q.oneWay) continue;
        if (!pieces.includes(p) || !pieces.includes(q)) continue;
        const turn = (x) => ({ ...x, line: [...x.line].reverse(), a: x.b, b: x.a });
        if (p.b !== end) {
          if (q.b === end) [p, q] = [q, p];
          else if (p.oneWay) continue;
          else p = turn(p);
        }
        if (q.a !== end) {
          if (q.oneWay) continue;
          q = turn(q);
        }
        // What is above or below something else stays marked, also in the longer street.
        const levels = [...p.levels, ...q.levels];
        pieces = pieces.filter((x) => !two.includes(x));
        pieces.push({ ...p, line: [...p.line, ...q.line.slice(1)], b: q.b, levels });
        again = true;
      }
    }
  };
  for (const p of pieces) {
    const half = lengthOf(p.line) / 2;
    p.levels = p.level ? [{ level: p.level, at: along(p.line, half), reach: Math.max(60, half + 10) }] : [];
  }
  join();
  pieces = pieces.filter((p) => p.kind !== 'dirt' || lengthOf(p.line) >= SHORT_TRACK);
  // Two crossings that nearly touch become one.
  for (let again = true; again; ) {
    again = false;
    for (const p of pieces) {
      if (p.a === p.b || lengthOf(p.line) >= CLOSE) continue;
      pieces = pieces.filter((x) => x !== p);
      rename(p.b, p.a, p.line[0]);
      again = true;
      break;
    }
  }
  pieces = pieces.filter((p) => p.a !== p.b || lengthOf(p.line) > 60);
  join();

  // Only what one can drive to: the biggest net.
  const meeting = byEnd(),
    nets = [];
  const seen = new Set();
  for (const start of meeting.keys()) {
    if (seen.has(start)) continue;
    const net = new Set(),
      open = [start];
    while (open.length) {
      const end = open.pop();
      if (seen.has(end)) continue;
      seen.add(end);
      for (const p of meeting.get(end)) {
        net.add(p);
        open.push(p.a, p.b);
      }
    }
    nets.push([...net]);
  }
  const long = (net) => net.reduce((sum, p) => sum + lengthOf(p.line), 0);
  pieces = nets.reduce((best, net) => (long(net) > long(best) ? net : best), []);

  // Bridges: over rivers, and where two roads cross without meeting.
  const spans = new Map(pieces.map((p) => [p, []])),
    span = (p, at, { rise, half }, wide = 0) => {
      const { s } = nearestOnLine(p.line, at),
        all = lengthOf(p.line),
        from = Math.max(11, s - half - wide),
        to = Math.min(all - 11, s + half + wide);
      if (to - from > 8) spans.get(p).push({ from, to, rise });
    };
  for (const [i, p] of pieces.entries()) {
    for (const river of rivers) for (const at of crossings(p.line, river.line)) span(p, at, OVER_RIVER, river.wide);
    for (const q of pieces.slice(i + 1))
      for (const at of crossings(p.line, q.line)) {
        if (
          [p.a, p.b].some((end) => end === q.a || end === q.b) &&
          Math.min(...[p, q].flatMap((x) => [distance(at, x.line[0]), distance(at, x.line.at(-1))])) < 3
        )
          continue;
        const level = (x) => x.levels.find((l) => distance(l.at, at) < l.reach)?.level ?? 0,
          upper = level(p) !== level(q) ? (level(p) > level(q) ? p : q) : p.kind === 'motorway' ? q : p;
        span(upper, at, OVER_ROAD);
      }
  }

  const nodes = [],
    numbers = new Map();
  const node = (end, at) => {
    if (!numbers.has(end)) {
      numbers.set(end, nodes.length);
      nodes.push(at.map(tenth));
    }
    return numbers.get(end);
  };
  const out = pieces.map((p) => {
    const over = [];
    for (const s of spans.get(p).sort((a, b) => a.from - b.from)) {
      const last = over.at(-1);
      if (last && s.from < last.to + 12)
        Object.assign(last, { to: Math.max(last.to, s.to), rise: Math.max(last.rise, s.rise) });
      else over.push({ ...s });
    }
    return {
      name: p.name,
      kind: p.kind,
      oneWay: p.oneWay,
      from: node(p.a, p.line[0]),
      to: node(p.b, p.line.at(-1)),
      via: simplify(p.line, 0.8)
        .slice(1, -1)
        .map((d) => d.map(tenth)),
      over: over.length
        ? over.map((o) => ({
            from: along(p.line, o.from).map(tenth),
            to: along(p.line, o.to).map(tenth),
            rise: o.rise,
          }))
        : undefined,
    };
  });
  return { nodes, roads: out };
}
