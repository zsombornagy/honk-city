/**
 * A whole trip by plane in the real game: into the ring at the airport, choosing one of three, up, through every ring in the sky, a loop, against a house,
 * down on the runway and on a lake, paint on balloons and cars, and back into the car.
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
  /** Somewhere in the air, looking this way. */
  window.air = (at, yaw = 0, speed = 44, pitch = 0) => {
    // Nobody pulls any more: that hand was in the scene before.
    Object.assign(bench.plane, at, { speed, flying: true, afloat: false, pull: 0, rolling: 0 });
    bench.plane.point(yaw, pitch);
  };
  /** Steers like a child: at the next ring, a bit late, and pulls or pushes until the nose points there. */
  window.pilot = (to) => () => {
    const p = bench.plane,
      goal = to(),
      far = Math.hypot(goal.x - p.x, goal.z - p.z),
      off = Math.atan2(goal.x - p.x, goal.z - p.z) - p.yaw,
      turn = Math.atan2(Math.sin(off), Math.cos(off)),
      // Too close to turn into it: straight on, and around once more
      late = Math.abs(turn) > 0.9 && far < 220,
      // Over hills it stays a little higher
      up = Math.atan2(goal.y - p.y, Math.max(60, far)),
      ahead = bench.island.land.open(p.x + Math.sin(p.yaw) * 120, p.z + Math.cos(p.yaw) * 120) + 25,
      want = p.y < ahead ? 0.45 : up;
    return {
      steer: late ? 0 : Math.max(-1, Math.min(1, -turn * 2)),
      lift: Math.max(-1, Math.min(1, (want + p.pitch) * 3)),
      stick: 3,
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
const choice = await page.evaluate(() => [
  document.querySelector('.screen h2')?.textContent,
  document.querySelectorAll('.card.plane').length,
  document.querySelector('.focus')?.textContent,
  bench.riding,
]);
check(
  'whoever stops in the ring may choose between three planes',
  choice[0] === 'Which plane?' && choice[1] === 3 && /Ladybird/.test(choice[2]) && !choice[3],
  choice,
);
await page.keyboard.press('Enter');
await page.evaluate(() => bench.tick());
await seated();
const aboard = await page.evaluate(() => ({
  riding: bench.riding,
  mirror: bench.mirrorOn,
  x: bench.car.x,
  there: plan.TAKE_OFF.x,
  menu: menu(),
}));
check('then one sits in it on the runway', aboard.riding && Math.abs(aboard.x - aboard.there) < 2, aboard);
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
  bench.run(7, () => ({ gas: 1, lift: 0.4 }), false);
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
      air({ x: b.x - 160, z: b.z, y }, Math.PI / 2);
      bench.run(6, () => ({ lift: 0 }), false);
      return Math.round(p.x - b.x);
    };
  return { h: b.h, over: fly(b.y + b.h + 12), against: fly(b.y + b.h - 15), damage: bench.damage };
});
check(
  'it flies over a tower, and bounces off when it is too low',
  tower.over > 60 && tower.against < 60 && !tower.damage,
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
  air({ x: roof.x, z: roof.z - 12, y: roof.y + roof.h + 5 }, 0, 32, 0.4);
  const most = jump(1.5, { lift: 0 }),
    w = plan.TOWN_WALL;
  air({ x: w.x - 200, z: w.z, y: 200 }, Math.PI / 2);
  jump(8, { lift: 0 });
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
  air({ x: a.x - Math.sin(yaw) * 25, z: a.z - Math.cos(yaw) * 25, y }, yaw);
  let most = 0,
    last = y;
  bench.run(
    1,
    () => {
      most = Math.max(most, Math.abs(p.y - last));
      last = p.y;
      return { lift: 0 };
    },
    false,
  );
  return { deck: a.y, y, most };
});
check('it flies under a bridge, and is not thrown up onto it', bridge.most < 0.6, bridge);

const roll = await page.evaluate(() => {
  air({ x: 0, z: 0, y: 200 });
  bench.run(1, () => ({ lift: 0 }), false);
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
      return { handbrake: true, lift: 0 };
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

// With real keys: the arrow is the nose. Nobody steers meanwhile.
await page.evaluate(() => {
  air({ x: 0, z: 0, y: 260 }, 0.3, 70);
  bench.plane.lever = 1;
});
await page.keyboard.down('ArrowUp');
const loop = await page.evaluate(() => {
  const p = bench.plane,
    eye = bench.game.stage.camera;
  let back = false,
    upright = 0,
    jump = 0,
    last = eye.quaternion.clone();
  for (let t = 0; t < 9 && !upright; t += 1 / 60) {
    bench.run(1 / 60, undefined, false);
    jump = Math.max(jump, eye.quaternion.angleTo(last));
    last = eye.quaternion.clone();
    back ||= p.top.y < -0.9;
    if (back && p.top.y > 0.98) upright = t;
  }
  return { back, upright, yaw: p.yaw, jump };
});
await page.keyboard.up('ArrowUp');
check(
  'the arrow up flies a loop, and the camera comes along without a jump',
  loop.back && loop.upright > 2 && Math.abs(loop.yaw - 0.3) < 0.3 && loop.jump < 0.12,
  loop,
);

const landing = await page.evaluate(() => {
  const { RUNWAY: r, TAKE_OFF: t } = plan;
  air({ x: r.x - r.w / 2 - 40, z: r.z, y: plan.AIRPORT.y + 11 }, t.yaw, 36, 0.13);
  let down = 0;
  bench.run(14, () => {
    const p = bench.plane;
    if (p.flying) {
      down = p.x;
      return { lift: 0, stick: 1 };
    }
    return p.speed > 1 ? { brake: 1 } : {};
  });
  const p = bench.plane;
  return { flying: p.flying, speed: p.speed, down: Math.round(down), at: Math.round(p.x), end: r.x + r.w / 2 };
});
check(
  'it lands on the runway when it comes down gently, and stops',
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
  Object.assign(bench.plane, { x: 330, z: -1440, y: 0, speed: 0 });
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
  bench.run(9, () => ({ gas: 1, lift: 0.5 }), false);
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

// The seaplane: onto the lake, off it again, and clean afterwards
const sea = await page.evaluate(() => {
  bench.boardPlane('sea');
  const p = bench.plane,
    level = plan.freshWater(120, -905);
  air({ x: 60, z: -960, y: level + 9 }, 0.5, 26, 0.16);
  bench.run(5, () => ({ lift: 0, stick: 1 }), false);
  const down = { afloat: p.afloat, flying: p.flying, off: Math.abs(p.y - level) };
  bench.run(7, () => ({ gas: 1, stick: 5 }), false);
  return { ...down, again: p.flying, high: p.y - level };
});
check(
  'the seaplane lands on the lake, and takes off from it',
  sea.afloat && !sea.flying && sea.off < 0.3 && sea.again && sea.high > 5,
  sea,
);

const jet = await page.evaluate(() => {
  bench.game.rides.leave();
  bench.boardPlane('jet');
  air({ x: 0, z: 500, y: 300 }, Math.PI, 90);
  bench.run(9, () => ({ lift: 0, stick: 6 }), false);
  return bench.plane.speed * 3.6;
});
check('the jet is faster than every car', jet > 450, jet);

// Paint, with the real key
await page.evaluate(() => {
  const [b] = bench.game.rides.plane.balloons.targets;
  air({ x: b.target.x, y: b.target.y, z: b.target.z - 180 }, 0, 60);
});
await page.keyboard.down('Space');
const balloon = await page.evaluate(() => {
  const before = [bench.save.stats.balloons, bench.save.money];
  bench.run(1.6, undefined, false);
  return [bench.save.stats.balloons - before[0], bench.save.money - before[1], bench.plane.top.y];
});
check(
  'the space bar shoots, hits a balloon, and does not roll the plane',
  balloon[0] >= 1 && balloon[1] >= 2 && balloon[2] > 0.9,
  balloon,
);
const car = await page.evaluate(() => {
  const before = bench.save.stats.painted,
    near = bench.game.traffic.cars.find((c) => c.mesh.root.visible),
    from = { x: near.x, y: near.y + 40, z: near.z - 70 };
  air(from, 0, 40, Math.atan2(39, 70));
  // It waits for the plane, because nobody aims for it here.
  const at = { x: near.x, z: near.z };
  for (let i = 0; i < 20; i++) {
    air({ x: near.x - Math.sin(0) * 70, y: near.y + 40, z: near.z - 70 }, 0, 40, Math.atan2(39, 70));
    Object.assign(near, at, { speed: 0 });
    bench.run(0.1, undefined, false);
  }
  return { painted: bench.save.stats.painted - before, moved: Math.hypot(near.x - at.x, near.z - at.z) };
});
await page.keyboard.up('Space');
check('cars on the road get paint on them as well', car.painted > 0, car);
const washed = await page.evaluate(() => {
  const { paint, player } = bench.game;
  paint.seeSplat(
    { kind: 'splat', who: 0, color: 0xff0000, at: [1, 2, 0, 0, 1, 0], counts: true },
    true,
    undefined,
    'Bean',
  );
  const dirty = paint.spots;
  player.paintwork.clean();
  return [dirty, paint.spots];
});
check('whoever was hit is washed with one button', washed[0] === 1 && washed[1] === 0, washed);

check('no errors in the browser', errors.length === 0, errors.slice(0, 3));
await close();
process.exit(failed ? 1 : 0);
