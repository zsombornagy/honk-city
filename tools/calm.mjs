/**
 * Does the picture stay calm while somebody drives? Three things that nobody sees in a photo:
 *
 * - **pops**: along nine roads the same view is drawn twice, with the details for the place before and for this one. What differs has
 *   appeared, disappeared or changed its shape in one moment.
 * - **flicker**: the camera moves by three millimetres. Only edges may change, never a whole piece of a wall or a road.
 * - **camera**: a car drives close to houses, and the camera behind it must not jump. It never ends up in a house or outside of the tunnel.
 */
import { open, runParts } from './browser.mjs';

/** Name, road, and from where to where in metres. */
const ROADS = [
  ['forest', 'Pine Road', 40, 340],
  ['village', 'Cabbage Road', 60, 360],
  ['new city', 'Tower Road', 60, 390],
  ['old town', 'Mill Road', 180, 10],
  ['lake', 'Lake Road', 60, 360],
  ['desert', 'Lizard Road', 60, 360],
  ['coast', 'Coast Road', 100, 400],
  ['bridge', 'East Bridge', 100, 400],
  ['mountain', 'Yodel Climb', 60, 260],
];
/** Every other view: where the eye is, and where it looks. */
const FROM_THE_AIR = [
  ['air over Honk City', [0, 90, 330], [0, 0, 0]],
  ['air over the lake', [560, 80, 120], [800, 10, -80]],
  ['air over the new city', [900, 90, -500], [950, 10, -760]],
];
/** The picture is cut into squares of 32 by 32 pixels. So many of the 1024 may change at once: a leaf or an edge, not a house. */
const MOST = { pops: 130, flicker: 80 };
/** One or two small programs for shadows depend on what the first picture shows. */
const LATE = 3;
/** Metres that the camera may come closer or go away within one frame. */
const JUMP = { behind: 0.45, far: 0.95 };

const part = process.argv[2];
if (!part) {
  const parts = ['pops:0', 'pops:1', 'flicker', 'camera'];
  process.exit((await runParts(process.argv[1], parts, { atOnce: 2 })) ? 0 : 1);
}

const { page, errors, close } = await open({ width: 960, height: 540, sharp: 1, paints: true });
let failed = false;
const check = (what, good, seen) => {
  console.log(good ? 'good   ' : 'WRONG  ', what, seen);
  failed ||= !good;
};
await page.evaluate(async () => {
  window.plan = await import('/src/world/plan/index.ts');
  window.tunnels = await import('/src/world/island/tunnel.ts');
  bench.freeze();
  bench.play();
  bench.save.dayMode = 'day';
  bench.setHour(11);
  bench.run(0.5);
  /** The square of the picture where most pixels differ. */
  window.worst = (a, b) => {
    const count = new Map();
    for (let i = 0; i < a.wide * a.high; i++) {
      const k = i * 4;
      let d = 0;
      for (let c = 0; c < 3; c++) d += Math.abs(a.colors[k + c] - b.colors[k + c]);
      if (d < 78) continue;
      const at = `${Math.floor((i % a.wide) / 32)},${Math.floor(Math.floor(i / a.wide) / 32)}`;
      count.set(at, (count.get(at) ?? 0) + 1);
    }
    return Math.max(0, ...count.values());
  };
  /** The eyes of the driver on a road. */
  window.onRoad = (name, from, to, s) => {
    const way = Math.sign(to - from),
      p = plan.NETWORK.along(plan.wayByName(name), from + way * s),
      y = plan.land.height(p.x, p.z, p.y + 2),
      dx = p.dx * way,
      dz = p.dz * way;
    return [
      [p.x - dz * 2, y + 3.5, p.z + dx * 2],
      [p.x + dx * 40, y + 3, p.z + dz * 40],
    ];
  };
});

if (part.startsWith('pops')) {
  const programs = await page.evaluate(() => {
    bench.emptyWorld();
    return bench.programs;
  });
  for (const [name, ...road] of ROADS.filter((_, i) => i % 2 === Number(part.at(-1)))) {
    const [most, where] = await page.evaluate(([road, from, to]) => {
      const STEP = 2;
      let time = bench.time,
        worst = [0, 0];
      for (let k = 0; k < 2; k++) bench.prepare(onRoad(road, from, to, 0)[0], time, k === 0);
      for (let s = STEP; s <= Math.abs(to - from); s += STEP) {
        const [eye, at] = onRoad(road, from, to, s);
        bench.lookAt(eye, at);
        const before = bench.pixels();
        for (let k = 0; k < 4; k++) {
          time += 0.025;
          bench.prepare(eye, time);
        }
        const now = window.worst(before, bench.pixels());
        if (now > worst[0]) worst = [now, s];
      }
      return worst;
    }, road);
    check(`${name}: nothing pops up`, most < MOST.pops, `${most} of 1024 pixels after ${where} m`);
  }
  const more = (await page.evaluate(() => bench.programs)) - programs;
  check('the graphics card had learnt nearly everything before the drive', more <= LATE, `${more} new programs`);
}

if (part === 'flicker') {
  const views = await page.evaluate((roads) => {
    bench.emptyWorld();
    return roads.flatMap(([name, road, from, to]) =>
      [0.1, 0.5, 0.9].map((t) => [`${name} ${t * 100}%`, ...onRoad(road, from, to, Math.abs(to - from) * t)]),
    );
  }, ROADS);
  for (const [name, eye, at] of [...views, ...FROM_THE_AIR]) {
    const most = await page.evaluate(
      ([eye, at]) => {
        const moved = (p) => p.map((v, i) => v + (i === 1 ? 0.002 : 0.003));
        for (let k = 0; k < 2; k++) bench.prepare(eye, bench.time, true);
        bench.lookAt(eye, at);
        // The very first picture of a place still loads something.
        bench.pixels();
        const still = bench.pixels();
        bench.lookAt(moved(eye), moved(at));
        return window.worst(still, bench.pixels());
      },
      [eye, at],
    );
    check(`${name}: nothing flickers`, most < MOST.flicker, `${most} of 1024 pixels`);
  }
}

if (part === 'camera') {
  for (const [view, jump] of Object.entries(JUMP)) {
    const { worst, near } = await page.evaluate((view) => {
      bench.save.view = view;
      // Around four blocks, over the pavement and close to the houses
      const low = plan.roadAt(1) + 12,
        high = plan.roadAt(3) - 12,
        speed = 9,
        round = 6;
      let [x, z, yaw] = [low + round, low, Math.PI / 2],
        before = bench.cameraBehind(x, z, yaw, speed, true),
        worst = 0,
        near = Infinity;
      for (let side = 0; side < 4; side++) {
        const drive = (metres, turn) => {
          for (let s = 0; s < metres; s += speed / 60) {
            yaw += (turn * speed) / 60;
            x += (Math.sin(yaw) * speed) / 60;
            z += (Math.cos(yaw) * speed) / 60;
            const far = bench.cameraBehind(x, z, yaw, speed, false);
            worst = Math.max(worst, Math.abs(far - before));
            near = Math.min(near, far);
            before = far;
          }
        };
        drive(high - low - 2 * round, 0);
        drive((round * Math.PI) / 2, -1 / round);
      }
      return { worst, near };
    }, view);
    check(`the camera (${view}) comes closer beside a house`, near < 6, `${near.toFixed(1)} m`);
    check(`the camera (${view}) never jumps`, worst < jump, `${worst.toFixed(2)} m in one frame`);
  }
}
if (part === 'camera') {
  const back = await page.evaluate(() => {
    bench.save.view = 'behind';
    // In front of every tenth house of the city, nose to the wall
    const off = [];
    for (const b of bench.layout.buildings.filter((_, i) => i % 10 === 0)) {
      const yaw = Math.atan2(b.x - b.stop.x, b.z - b.stop.z),
        // A turned house or one far from its street: as near as a car gets
        out = Math.max(b.w, b.d) / 2 + 4,
        x = b.x - Math.sin(yaw) * out,
        z = b.z - Math.cos(yaw) * out;
      for (let k = 0; k < 60; k++) bench.cameraBehind(x, z, yaw, 0, k === 0);
      const first = bench.cameraBehind(x, z, yaw, 0, false, true);
      let last = first;
      for (let k = 0; k < 120; k++) last = bench.cameraBehind(x, z, yaw, 0, false, true);
      off.push(first - last);
    }
    return { most: Math.max(...off), houses: off.length };
  });
  check('looking back never shows the inside of a house', back.most < 0.3, JSON.stringify(back));

  const out = await page.evaluate(() => {
    let most = 0;
    for (const id of ['bean', 'fireengine', 'bus']) {
      bench.changeCar(id);
      for (const view of ['behind', 'far']) {
        bench.save.view = view;
        for (const { line } of tunnels.findTunnels())
          for (const way of [1, -1])
            for (const side of [-3, 0, 3]) {
              const road = way > 0 ? line : [...line].reverse();
              for (const [i, p] of road.entries()) {
                const to = road[Math.min(i + 1, road.length - 1)],
                  from = road[Math.max(0, i - 1)],
                  yaw = Math.atan2(to.x - from.x, to.z - from.z);
                bench.car.y = p.y;
                for (let k = 0; k < 40; k++) bench.cameraBehind(p.x + p.rx * side, p.z + p.rz * side, yaw, 0, k === 0);
                const { x, z } = bench.eye;
                // Beside the line, as long as it is between the two mouths
                const d = line.slice(1).map((b, j) => {
                  const a = line[j],
                    dx = b.x - a.x,
                    dz = b.z - a.z,
                    t = ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz);
                  return t < 0 || t > 1 ? Infinity : Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
                });
                const least = Math.min(...d);
                if (Number.isFinite(least)) most = Math.max(most, least);
              }
            }
      }
    }
    return most;
  });
  check('the camera stays in the tunnel', out < 6.6, `${out.toFixed(1)} m beside the middle of the road`);
}
if (errors.length) check('no errors', false, errors.slice(0, 3));
await close();
process.exit(failed ? 1 : 0);
