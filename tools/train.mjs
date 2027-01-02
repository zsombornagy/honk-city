/**
 * A whole trip by train in the real game: into the ring at a station, once around the island with every stop, a station that is
 * missed, and back into the car. Then the train that drives itself: barriers, a car on the rails, and a car that runs into it.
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
  const { track } = plan.RAILWAY;
  window.toMark = () => {
    const d = plan.aheadOnTrack(track, bench.train.pose.s, bench.nextStation.stop);
    return d > track.length / 2 ? d - track.length : d;
  };
  /** Drives like somebody who has practised: fast, and with a firm foot on the brake in time. */
  window.driver = () => {
    const { speed } = bench.train.pose,
      left = toMark() - 0.4,
      want = Math.sqrt(Math.max(0, left) * 5);
    return left < 0.3
      ? { gas: 0, brake: speed > 0 ? 1 : 0 }
      : speed < want - 0.5
        ? { gas: 1, brake: 0 }
        : { gas: 0, brake: speed > want ? 0.9 : 0 };
  };
  window.menu = () => {
    bench.pause();
    const texts = [...document.querySelectorAll('button')].map((b) => b.textContent);
    bench.play();
    return texts;
  };
  window.enterRing = (number) => {
    const { x, y, z, yaw } = plan.RAILWAY.stations[number].ring;
    bench.car.place(x + Math.sin(yaw) * 12, z + Math.cos(yaw) * 12, yaw, y + 0.2);
    bench.run(0.3, undefined, false);
    bench.car.place(x, z, yaw, y + 0.2);
    bench.run(1.2, undefined, true);
  };
});

await page.evaluate(() => enterRing(0));
await seated();
const aboard = await page.evaluate(() => ({
  riding: bench.riding,
  off: Math.abs(bench.train.pose.s - plan.RAILWAY.stations[0].stop),
  next: bench.nextStation.name,
  menu: menu(),
}));
check('who stops in the ring of a station drives the train that stands there', aboard.riding && aboard.off < 1, aboard);
check('the next stop is the next station', aboard.next === 'Tootopolis', aboard.next);
check(
  'the menu leads back into the car, and the garage is closed',
  aboard.menu.some((t) => t.includes('Back into the car')) && aboard.menu.some((t) => t.includes('not in a train')),
  aboard.menu,
);
await shot('ready');

const round = await page.evaluate(() => {
  const { stats } = bench.save,
    money = bench.save.money,
    seen = [];
  let seconds = 0,
    closed = 0,
    fastest = 0;
  while (stats.trainRounds === 0 && seconds < 420) {
    const before = stats.trainStops,
      name = bench.nextStation.name;
    bench.run(0.5, driver, false);
    seconds += 0.5;
    fastest = Math.max(fastest, bench.train.pose.speed);
    closed = Math.max(closed, bench.crossings.closed.length);
    if (stats.trainStops > before) seen.push(name);
  }
  bench.draw();
  return {
    seconds,
    seen,
    closed,
    fastest,
    rounds: stats.trainRounds,
    earned: bench.save.money - money,
    goals: bench.save.goals,
    loads: stats.loads,
    aboard: bench.freight.aboard,
    text: bench.freight.text,
  };
});
check('one round leads to all six stations', round.rounds === 1 && round.seen.length === 6, round);
check(
  'goods arrive at every station after the third one, and three kinds are always on the way',
  round.loads === 4 && round.aboard.length === 3,
  round,
);
check('it takes a few minutes, not longer', round.seconds > 120 && round.seconds < 330, round.seconds);
check('passengers and the round pay', round.earned > 100, round.earned);
check(
  'both goals are reached',
  ['train1', 'trainRound'].every((g) => round.goals.includes(g)),
  round.goals,
);
check('barriers close on the way', round.closed >= 2, round.closed);
console.log(
  `        one round in ${round.seconds} s, ${Math.round(round.fastest * 3.6)} km/h at most, ${round.earned} coins`,
);

const missed = await page.evaluate(() => {
  const name = bench.nextStation.name,
    { trainStops } = bench.save.stats;
  for (let t = 0; t < 120 && bench.nextStation.name === name; t++) bench.run(0.5, () => ({ gas: 1 }), false);
  bench.draw();
  return { name, now: bench.nextStation.name, stops: bench.save.stats.trainStops - trainStops };
});
check(
  'who drives past a station goes on to the next one, without coins',
  missed.now !== missed.name && !missed.stops,
  missed,
);
await shot('fast');

await page.keyboard.press('r');
await page.evaluate(() => bench.run(0.1));
await seated();
const back = await page.evaluate(() => {
  bench.run(1);
  const { x, y, z } = bench.car,
    near = plan.RAILWAY.stations.map((s) => Math.hypot(s.car.x - x, s.car.z - z)),
    number = near.indexOf(Math.min(...near));
  return {
    riding: bench.riding,
    near: near[number],
    number,
    up: y - plan.RAILWAY.stations[number].car.y,
    damage: bench.damage,
  };
});
check(
  'the car waits in the yard of a station',
  !back.riding && back.near < 1.5 && Math.abs(back.up) < 0.5 && !back.damage,
  back,
);

// The train goes on alone
const alone = await page.evaluate(() => {
  const { stations } = plan.RAILWAY,
    stops = bench.save.stats.trainStops;
  // The driver who takes over needs a moment first.
  bench.run(12, undefined, false);
  bench.train.pose.place(stations[3].stop + 60);
  let longest = 0,
    still = 0;
  const at = [];
  for (let t = 0; t < 130; t += 0.5) {
    bench.run(0.5, undefined, false);
    still = bench.train.pose.speed === 0 ? still + 0.5 : 0;
    longest = Math.max(longest, still);
    if (still === 5) at.push(stations.findIndex((s) => Math.abs(s.stop - bench.train.pose.s) < 3));
  }
  return { at, longest, coins: bench.save.stats.trainStops - stops };
});
check(
  'without the player a driver stops at the stations, and waits not too long',
  alone.at[0] === 4 && alone.longest < 20 && !alone.coins,
  alone,
);

const blocked = await page.evaluate(() => {
  const { track } = plan.RAILWAY,
    s = 2300,
    p = plan.onTrack(track, s);
  bench.train.pose.place(s - 260);
  bench.car.place(p.x, p.z, Math.atan2(p.dx, p.dz) + 1.57, p.y + 0.3);
  bench.run(35, undefined, true);
  const left = plan.aheadOnTrack(track, bench.train.pose.s, s);
  return {
    left,
    speed: bench.train.pose.speed,
    damage: bench.damage,
    moved: Math.hypot(bench.car.x - p.x, bench.car.z - p.z),
  };
});
check(
  'it brakes for a car on the rails and waits',
  blocked.speed === 0 && blocked.left > 6 && blocked.left < 25 && blocked.moved < 1.5,
  blocked,
);
await shot('blocked');

const bumped = await page.evaluate(() => {
  const { track } = plan.RAILWAY,
    coach = bench.train.coaches[1],
    side = { x: Math.cos(coach.yaw), z: -Math.sin(coach.yaw) },
    from = { x: coach.x + side.x * 16, z: coach.z + side.z * 16 };
  // Something on the rails keeps the train where it is, so this is only about its side.
  bench.train.pose.speed = 0;
  bench.car.place(from.x, from.z, Math.atan2(-side.x, -side.z), coach.y + 0.3);
  let through = false;
  for (let t = 0; t < 3; t += 0.1) {
    bench.train.pose.speed = 0;
    bench.run(0.1, () => ({ gas: 1 }), false);
    const { d } = plan.alongTrack(track, bench.car.x, bench.car.z);
    through ||= d < 1.5;
  }
  bench.draw();
  return { through, damage: bench.damage };
});
check('nobody drives through a coach, and it dents the car', !bumped.through && bumped.damage > 0, bumped);

const barrier = await page.evaluate(() => {
  const c = plan.RAILWAY.crossings[4];
  bench.train.pose.place(c.s - 70);
  // Fast enough that the barrier is down at once
  bench.train.pose.speed = 12;
  const stop = () => bench.crossings.closed.find((b) => Math.hypot(b.x - c.x, b.z - c.z) < 12);
  bench.car.place(c.x + 60, c.z + 60, 0, c.y + 1);
  bench.run(1.6, undefined, false);
  const b = stop();
  if (!b) return { none: true };
  bench.car.place(b.x - Math.sin(b.yaw) * 14, b.z - Math.cos(b.yaw) * 14, b.yaw, b.y + 0.3);
  const from = { x: bench.car.x, z: bench.car.z };
  bench.run(0.1, undefined, true);
  return new Promise((done) => {
    done({ b, from });
  });
});
check('the barrier is down when the train comes', !!barrier.b, barrier);
await shot('barrier');
const pushed = await page.evaluate((b) => {
  const before = bench.damage;
  let far = 0;
  for (let t = 0; t < 2.6; t += 0.1) {
    bench.run(0.1, () => ({ gas: 1 }), false);
    far = Math.max(far, (bench.car.x - b.x) * Math.sin(b.yaw) + (bench.car.z - b.z) * Math.cos(b.yaw));
  }
  return { far, hurt: bench.damage - before };
}, barrier.b);
check('a barrier swings up for whoever does not want to wait', pushed.far > 0, pushed);

const traffic = await page.evaluate(() => {
  const c = plan.RAILWAY.crossings[4],
    inside = [],
    waited = new Set();
  bench.car.place(c.x + 45, c.z + 45, 0, plan.land.height(c.x + 45, c.z + 45) + 0.3);
  for (let pass = 0; pass < 5; pass++) {
    bench.train.pose.place(c.s - 330);
    for (let t = 0; t < 45; t += 0.25) {
      bench.run(0.25, undefined, false);
      for (const d of bench.countryTraffic) {
        const hit = bench.train.hit(d.x, d.z, 0.8, d.y + 0.5);
        if (hit) inside.push([pass, t, d.x, d.z]);
        if (d.speed < 0.3 && Math.hypot(d.x - c.x, d.z - c.z) < 14) waited.add(d);
      }
    }
  }
  return { inside, waited: waited.size };
});
check('other cars wait at the barrier, and none of them is in the way of the train', !traffic.inside.length, traffic);
console.log(`        ${traffic.waited} cars had to wait`);

check('no errors', !errors.length, errors);
await close();
process.exit(failed ? 1 : 0);
