/**
 * A whole trip by plane in the real game: into the ring at the airport, up, through every ring in the sky, against a house,
 * down on the runway, and back into the car.
 */
import { open } from './browser.mjs';

const out = process.argv[2];
const { page, errors, close } = await open({ paints: !!out || undefined });
const shot = (name) => out && page.screenshot({ path: `${out}/${name}.png` });
let failed = false;
const check = (what, good, seen) => {
  console.log(good ? 'good   ' : 'WRONG  ', what, good ? '' : JSON.stringify(seen));
  failed ||= !good;
};
/** The screen goes dark while the driver changes seats, and that takes real time. */
const seated = () => page.waitForFunction(() => !bench.rescuing);

await page.evaluate(async () => {
  window.plan = await import('/src/world/plan/index.ts');
  bench.freeze();
  bench.play();
  bench.save.dayMode = 'day';
  bench.setHour(11);
  bench.run(0.2);
  /** Steers like a child: at the next ring, a bit late, with gas when it is higher and brake when it is lower. */
  window.pilot = (to) => () => {
    const p = bench.plane,
      goal = to(),
      far = Math.hypot(goal.x - p.x, goal.z - p.z),
      off = Math.atan2(goal.x - p.x, goal.z - p.z) - p.yaw,
      turn = Math.atan2(Math.sin(off), Math.cos(off)),
      // Too close to turn into it: straight on, and around once more
      late = Math.abs(turn) > 0.9 && far < 170,
      up = (goal.y - p.y) / Math.max(1, far / 45);
    return {
      steer: late ? 0 : Math.max(-1, Math.min(1, -turn * 2.5)),
      gas: up > 1 ? Math.min(1, up / 11) : 0,
      brake: up < -1 ? Math.min(1, -up / 11) : 0,
    };
  };
  window.menu = () => {
    bench.pause();
    const texts = [...document.querySelectorAll('button')].map((b) => b.textContent);
    bench.play();
    return texts;
  };
});

await page.evaluate(() => {
  // From the seat with the mirror
  bench.save.view = 'inside';
  const { x, y, z, yaw } = plan.BOARDING;
  bench.car.place(x, z - 14, yaw, y + 0.2);
  bench.run(0.3, undefined, false);
  bench.car.place(x, z, yaw, y + 0.2);
  bench.run(1.2, undefined, true);
});
await seated();
const aboard = await page.evaluate(() => ({
  riding: bench.riding,
  mirror: bench.mirrorOn,
  x: bench.car.x,
  there: plan.TAKE_OFF.x,
  menu: menu(),
}));
check(
  'who stops in the ring sits in the plane on the runway',
  aboard.riding && Math.abs(aboard.x - aboard.there) < 2,
  aboard,
);
check(
  'the menu leads back into the car, and the garage is closed',
  aboard.menu.some((t) => t.includes('Back into the car')) && aboard.menu.some((t) => t.includes('not in a plane')),
  aboard.menu,
);
check('nobody paints the mirror of a car that nobody sees', !aboard.mirror, aboard.mirror);
await page.evaluate(() => {
  bench.save.view = 'behind';
  bench.run(0.1);
});
await shot('ready');

const round = await page.evaluate(() => {
  const money = bench.save.money,
    places = bench.save.maps?.length,
    first = bench.skyRing;
  let seconds = 0,
    rings = 0,
    last = first,
    police = false,
    low = Infinity;
  bench.run(8, () => ({ gas: 1 }), false);
  while (seconds < 420) {
    bench.run(
      0.5,
      pilot(() => bench.skyRing),
      false,
    );
    seconds += 0.5;
    police ||= bench.police.active;
    low = Math.min(low, bench.plane.y - bench.island.land.open(bench.plane.x, bench.plane.z));
    if (bench.skyRing !== last) {
      rings++;
      last = bench.skyRing;
      if (last === first) break;
    }
  }
  bench.draw();
  return { rings, seconds: Math.round(seconds), money: bench.save.money - money, police, low: Math.round(low), places };
});
console.log('        around the island', JSON.stringify(round));
check('it flies through all rings, once around the island', round.rings === 11 && round.money >= 60, round);
check('no police in the sky', !round.police, round);
await shot('round');

const tower = await page.evaluate(() => {
  const b = plan.planCountry().buildings.reduce((a, c) => (c.h > a.h ? c : a)),
    p = bench.plane,
    fly = (y) => {
      Object.assign(p, { x: b.x - 160, z: b.z, y, yaw: Math.PI / 2, speed: 44, vy: 0, flying: true });
      bench.run(6, undefined, false);
      return Math.round(p.x - b.x);
    };
  return { h: b.h, over: fly(b.y + b.h + 12), against: fly(b.y + b.h - 15), damage: bench.damage };
});
check(
  'it flies over a tower, and bounces off when it is too low',
  tower.over > 60 && tower.against < 0 && !tower.damage,
  tower,
);

const wide = await page.evaluate(() => {
  const p = bench.plane,
    { buildings } = plan.planCountry(),
    roof = buildings.filter((b) => b.h > 20).reduce((a, b) => (Math.min(b.w, b.d) > Math.min(a.w, a.d) ? b : a)),
    // Down onto the middle of its roof, with the brake all the time
    jump = (seconds, input) => {
      let most = 0,
        [x, z] = [p.x, p.z];
      bench.run(
        seconds,
        () => {
          most = Math.max(most, Math.hypot(p.x - x, p.z - z));
          [x, z] = [p.x, p.z];
          return input;
        },
        false,
      );
      return most;
    };
  Object.assign(p, { x: roof.x, z: roof.z - 6, y: roof.y + roof.h + 5, yaw: 0, speed: 32, vy: -8, flying: true });
  const most = jump(1.5, { brake: 1 }),
    w = plan.TOWN_WALL;
  Object.assign(p, { x: w.x - 200, z: w.z, y: 200, yaw: Math.PI / 2, speed: 44, vy: 0, flying: true });
  jump(8, {});
  return { most, over: Math.round(p.x - w.x) };
});
// 60 metres a second are one metre in a picture.
check('it hops off a roof, and nothing stops it high over the old town', wide.most < 1.2 && wide.over > 120, wide);

const bridge = await page.evaluate(() => {
  const p = bench.plane,
    { points } = plan.land.roads.roads.find((r) => r.name === 'Canyon Bridge') ?? { points: [] },
    decks = points.filter((q) => plan.land.roads.overAt(q.x, q.z)?.over === 'bridge'),
    a = decks[Math.floor(decks.length / 2)],
    b = decks[Math.floor(decks.length / 2) + 1],
    yaw = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2,
    y = (a.y + plan.land.open(a.x, a.z)) / 2;
  Object.assign(p, {
    x: a.x - Math.sin(yaw) * 25,
    z: a.z - Math.cos(yaw) * 25,
    y,
    yaw,
    speed: 44,
    vy: 0,
    flying: true,
  });
  let most = 0,
    last = y;
  bench.run(
    1,
    () => {
      most = Math.max(most, Math.abs(p.y - last));
      last = p.y;
      return {};
    },
    false,
  );
  return { deck: a.y, y, most };
});
check('it flies under a bridge, and is not thrown up onto it', bridge.most < 0.6, bridge);

const roll = await page.evaluate(() => {
  Object.assign(bench.plane, { x: 0, z: 0, y: 200, yaw: 0, speed: 44, vy: 0, flying: true });
  bench.run(1, undefined, false);
  let most = 0,
    all = 0,
    last = bench.planeLean;
  // More pictures than steps, so that nearly all of them fall between two steps
  bench.run(
    1.5,
    () => {
      const d = bench.planeLean - last,
        turn = Math.atan2(Math.sin(d), Math.cos(d));
      most = Math.max(most, Math.abs(turn));
      all += turn;
      last = bench.planeLean;
      return { handbrake: true };
    },
    false,
    144,
  );
  return { most, all };
});
check(
  'it rolls once around, and no picture shows it upside down too early',
  roll.most < 0.3 && Math.abs(roll.all) > 6,
  roll,
);

const landing = await page.evaluate(() => {
  const { RUNWAY: r, TAKE_OFF: t } = plan;
  Object.assign(bench.plane, { x: r.x - r.w / 2 - 60, z: r.z, y: 45, yaw: t.yaw, speed: 44, vy: 0, flying: true });
  let down = 0;
  bench.run(12, () => {
    if (bench.plane.flying) down = bench.plane.x;
    return bench.plane.flying || bench.plane.speed > 1 ? { brake: 1 } : {};
  });
  const p = bench.plane;
  return { flying: p.flying, speed: p.speed, down: Math.round(down), at: Math.round(p.x), end: r.x + r.w / 2 };
});
check(
  'it lands on the runway with the brake',
  !landing.flying && landing.at < landing.end && landing.speed < 1.5,
  landing,
);
await shot('landed');

await page.keyboard.press('r');
await page.evaluate(() => bench.run(0.1));
await seated();
const out1 = await page.evaluate((at) => {
  bench.run(0.5);
  return {
    riding: bench.riding,
    away: Math.abs(bench.car.x - at),
    plane: Math.hypot(bench.plane.x - plan.PARKED_PLANE.x, bench.plane.z - plan.PARKED_PLANE.z),
  };
}, landing.at);
check(
  'the car stands where the pilot got out, and the plane is parked',
  !out1.riding && out1.away < 3 && out1.plane < 0.1,
  out1,
);
await shot('back');

const parked = await page.evaluate(() => bench.propellerStands);
check('the propeller of the parked plane stands still', parked, parked);

// Down in a field, and the brake makes it roll backwards
const field = await page.evaluate(() => {
  bench.boardPlane();
  Object.assign(bench.plane, { x: 330, z: -1440, y: 0, yaw: 0, speed: 0 });
  bench.plane.y = plan.land.open(330, -1440);
  bench.run(1.5, () => ({ brake: 1 }), false);
  return { x: bench.plane.x, z: bench.plane.z, speed: bench.plane.speed, flying: bench.plane.flying };
});
await page.keyboard.press('r');
await page.evaluate(() => bench.run(0.1, () => ({ brake: 1 })));
await seated();
const left = await page.evaluate((f) => Math.hypot(bench.car.x - f.x, bench.car.z - f.z), field);
check('the car also stands there when the plane still rolls', field.speed < -1.5 && !field.flying && left < 5, {
  field,
  left,
});

const wall = await page.evaluate(() => {
  const { x, z, y } = plan.PARKED_PLANE;
  bench.car.place(x, z + 14, Math.PI, y + 0.2);
  bench.run(2.5, () => ({ gas: 0.6 }));
  return Math.hypot(bench.car.x - x, bench.car.z - z);
});
check('nobody drives through the parked plane', wall > 3, wall);

await page.evaluate(() => {
  bench.boardPlane();
  bench.run(14, () => ({ gas: 1 }), false);
});
const high = await page.evaluate(() => bench.plane.y);
await page.keyboard.press('r');
await page.evaluate(() => bench.run(0.1));
await seated();
const out2 = await page.evaluate(() => {
  bench.run(1);
  return {
    riding: bench.riding,
    y: bench.car.y,
    away: Math.hypot(bench.car.x - plan.BOARDING.x, bench.car.z - plan.BOARDING.z),
    plane: Math.hypot(bench.car.x - plan.PARKED_PLANE.x, bench.car.z - plan.PARKED_PLANE.z),
  };
});
check(
  'who gets out in the air stands at the airport',
  high > 60 && !out2.riding && out2.away < 80 && out2.plane > 12 && out2.y < 10,
  {
    high,
    ...out2,
  },
);

check('no errors in the browser', errors.length === 0, errors.slice(0, 3));
await close();
process.exit(failed ? 1 : 0);
