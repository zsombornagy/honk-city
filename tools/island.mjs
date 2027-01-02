/**
 * Plays on the big island: a robot drives the races and the jobs, finds places, jumps from the map, falls into the
 * water and annoys the police. Time passes faster than on the clock.
 */
import { open, serve, takeTurns } from './browser.mjs';

const server = process.env.GAME_URL ? undefined : await serve();
if (server) process.env.GAME_URL = server.url;
let failed = false;
const check = (what, good, seen) => {
  console.log(good ? 'good   ' : 'WRONG  ', what, good ? '' : JSON.stringify(seen));
  failed ||= !good;
};

/** A new game in a new browser. */
async function play(steps) {
  const { page, errors, close } = await open();
  await page.evaluate(async () => {
    window.plan = await import('/src/world/plan/index.ts');
    window.ground = plan.makeGround(bench.layout);
    window.put = (x, z, yaw = 0, y = 1000) => {
      bench.car.place(x, z, yaw, y === 1000 ? plan.land.height(x, z) + 0.3 : y);
      bench.run(0.3, undefined, false);
    };
    bench.play();
    bench.save.dayMode = 'day';
    bench.save.stats.pizzas = 1;
  });
  await steps(page);
  check('no errors in the browser', errors.length === 0, errors.slice(0, 3));
  await close();
}

const drive = (ids) => async (page) => {
  for (const id of ids) {
    const r = await page.evaluate(async (id) => {
      bench.startJob(id);
      const start = bench.job.definition.startsAt(bench.layout);
      bench.endJob();
      put(start.x, start.z, start.yaw);
      bench.startJob(id);
      const { job } = bench,
        robot = bench.racer(0.9);
      let seconds = 0,
        still = 0,
        tries = 0,
        since = 0;
      while (bench.job === job && seconds < 900) {
        // A rescue from the water fades the screen, and that takes real time. Without a break here it would never come.
        while (bench.rescuing) await new Promise((next) => setTimeout(next, 50));
        bench.run(1, robot, false);
        seconds++;
        // With the nose against a wall: back up and turn, as everybody does.
        still = Math.abs(bench.car.speed) < 0.5 ? still + 1 : 0;
        if (still > 4) {
          const turned = -robot(bench).steer || 0.6;
          bench.run(1.8, () => ({ brake: 1, gas: 0, steer: turned }), false);
          // Behind a fence that does not help, however often: then along it for a while, each time further and to the other side.
          if (seconds - since > 40) tries = 0;
          since = seconds;
          if (++tries > 2) {
            const side = tries % 2 ? 1 : -1;
            bench.run(1.2, () => ({ gas: 0.7, brake: 0, steer: side }), false);
            bench.run(tries, () => ({ gas: 0.7, brake: 0, steer: 0 }), false);
          }
          still = 0;
        }
        if (bench.damage > 0.9) bench.fix();
      }
      return {
        done: job.done,
        stop: job.index,
        seconds,
        medal: job.medal,
        race: !!job.definition.course,
        earned: job.earned,
        ...(job.done ? {} : { trouble: bench.trouble }),
      };
    }, id);
    check(`${id}: ${r.seconds} s, ${r.race ? `medal ${r.medal}` : `${r.earned} coins`}`, r.done && r.earned > 0, r);
  }
};

const explore = async (page) => {
  const found = await page.evaluate(() => {
    for (const { x, y, z } of plan.PLACES) {
      const at = plan.NETWORK.nearest({ x, z }).at;
      put(at.x, at.z, 0, y === undefined ? 1000 : y + 0.3);
      bench.run(0.2, undefined, false);
    }
    return [bench.save.found.length, plan.PLACES.length];
  });
  check('every place can be found', found[0] === found[1], found);

  const stars = await page.evaluate(() => {
    for (const { x, y, z } of plan.ISLAND_STARS) put(x, z, 0, y - 1);
    return bench.save.stars.length;
  });
  check('every star of the island can be taken', stars === 20, stars);

  await page.evaluate(() => {
    put(870, -86.6);
    bench.endJob();
    bench.pause();
    bench.unfreeze();
  });
  await page.getByRole('button', { name: '🗺️ Map' }).click();
  await page.locator('.task', { hasText: 'Muffin Top' }).getByRole('button', { name: 'Jump' }).click();
  // However long a picture takes
  await page.waitForFunction(
    () => bench.playing && !bench.rescuing && Math.hypot(bench.car.x - 870, bench.car.z + 86.6) > 20,
  );
  const jumped = await page.evaluate(() => [bench.car.x, bench.car.y, bench.car.z, bench.playing]);
  const top = await page.evaluate(() => plan.PLACES.find((p) => p.id === 'summit').arrive);
  check('the map jumps to a place', Math.hypot(jumped[0] - top.x, jumped[2] - top.z) < 5 && jumped[3], jumped);
};

const trouble = async (page) => {
  const rescued = async (name, x, z) => {
    await page.evaluate(
      ([x, z]) => {
        bench.freeze();
        put(x, z);
        bench.run(2, undefined, false);
        bench.unfreeze();
      },
      [x, z],
    );
    // However long a picture takes. If nobody comes to help, the check below says so.
    await page
      .waitForFunction(
        () => !bench.rescuing && ground.surface(bench.car.x, bench.car.z, bench.car.y + 1) !== 'water',
        undefined,
        { timeout: 30_000 },
      )
      .catch(() => {});
    const r = await page.evaluate(() => {
      const { x, y, z } = bench.car;
      return [x, y, z, ground.surface(x, z, y + 1)];
    });
    check(`out of the ${name} and back on a road`, r[3] === 'road' || r[3] === 'dirt', r);
  };
  await rescued('lake', 120, -905);
  await rescued('sea', 700, 560);
  await rescued('bay', 300, -300);

  const police = await page.evaluate(() => {
    bench.freeze();
    const { x, y, z, yaw } = plan.onWay('Cloud Street', 0.1);
    put(x, z, yaw, y + 0.3);
    let near = 999,
      worst = 0;
    bench.callPolice();
    bench.run(1, undefined, false);
    const { active } = bench.police;
    for (let i = 0; i < 100; i++) {
      bench.run(0.25, () => ({ gas: 0, brake: 0 }), false);
      const car = bench.police.cars[0];
      near = Math.min(near, car.distance);
      if (bench.police.active) worst = Math.max(worst, Math.abs(car.y - plan.land.height(car.x, car.z, car.y + 1.5)));
    }
    return { active, near, worst, caught: bench.save.stats.caught };
  });
  check('the police of Tootopolis come', police.active && police.near < 12, police);
  check('their cars stay on the ground', police.worst < 0.6, police);

  const honks = await page.evaluate(() => {
    const { x, y, z, yaw } = plan.onWay('Mole Tunnel', 0.5);
    put(x, z, yaw, y + 0.3);
    return bench.car.y - y;
  });
  check('one can stand in the tunnel', Math.abs(honks) < 0.5, honks);
  await page.keyboard.down('KeyH');
  await page.evaluate(() => bench.run(0.1, undefined, false));
  await page.keyboard.up('KeyH');
  const echo = await page.evaluate(() => bench.save.stats.tunnelHonks);
  check('the horn echoes in the tunnel', echo === 1, echo);
};

// None of them needs another one.
await takeTurns([
  () => play(drive(['race:climb', 'race:rally', 'race:speedway', 'hikers'])),
  () => play(drive(['race:island', 'post', 'eggs'])),
  () =>
    play(async (page) => {
      await explore(page);
      await trouble(page);
    }),
]);
console.log(failed ? 'Something is wrong' : 'All good');
server?.close?.();
process.exit(failed ? 1 : 0);
