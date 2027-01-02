// Several browsers play in one world, with a PeerJS server on this computer: nothing goes over the internet.
//   npm run together             everything
//   npm run together -- games    one part, for example games, derby or four: see PARTS
//   npm run together -- speed    how much work three cars in sight are. Only alone, or it measures the other parts
import assert from 'node:assert/strict';
import { PeerServer } from 'peer';
import { chromium } from 'playwright';
import { CAREFUL, DRAWS_WITH, runParts, serve, unpainted } from './browser.mjs';

const PARTS = [
  'meet',
  'share',
  'games',
  'paint',
  'ball',
  'derby',
  'gang',
  'drift',
  'tag',
  'four',
  'care',
  'moments',
  'menus',
];
const [part] = process.argv.slice(2);
/** They paint nothing, and time passes in them as on the clock: with more at once the processor is too slow for that. */
const AT_ONCE = Number(process.env.PARTS ?? 3);
if (!part)
  process.exit((await runParts(process.argv[1], PARTS, { atOnce: AT_ONCE, most: CAREFUL ? AT_ONCE : 1 })) ? 0 : 1);

const wait = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000));
const failed = [];
const check = async (name, test) => {
  try {
    const more = await test();
    console.log(`good    ${part}: ${name}${more ? ` (${more})` : ''}`);
  } catch (e) {
    failed.push(name);
    console.log(`WRONG   ${part}: ${name}: ${e.message.split('\n').slice(0, 30).join(' ')}`);
  }
};
/** Every computer that is on, to ask what time it is in their game. */
const games = new Set();
const gameTimes = () =>
  Promise.all([...games].map((page) => page.evaluate(() => window.bench?.time ?? 0).catch(() => 0)));
/**
 * Asks again and again until the answer is yes. The seconds are those of the game: when the processor has much to do, time passes more slowly there, and everything that somebody waits
 * for comes later. The fastest game counts, because one that is stuck on purpose has no time at all. Three times as long on the clock is the end in any case.
 */
const until = async (what, ask, seconds = 8) => {
  const end = Date.now() + seconds * 1000,
    before = await gameTimes();
  while (true) {
    if (await ask()) return;
    if (Date.now() > end) {
      const passed = Math.max(0, ...(await gameTimes()).map((t, i) => t - (before[i] ?? t)));
      if (passed >= seconds || passed === 0 || Date.now() > end + seconds * 2000) break;
    }
    await wait(0.05);
  }
  assert.fail(`waited ${seconds} s for: ${what}`);
};

const port = 9100 + Math.floor(Math.random() * 800),
  introducer = await new Promise((done) => PeerServer({ port, host: '127.0.0.1', path: '/' }, done)),
  lines = new Set();
introducer.on('connection', (line) => lines.add(line));
/** As if the internet was gone. */
const cutOff = () => {
  introducer.close();
  for (const line of lines) line.destroy();
};
const server = process.env.GAME_URL ? { url: process.env.GAME_URL, close: async () => {} } : await serve();
const browser = await chromium.launch({
  args: DRAWS_WITH,
});
const errors = [];

/** One computer. Time passes in it as on the clock, but nothing is drawn. */
async function computer(car) {
  const context = await browser.newContext({ viewport: { width: 800, height: 450 } }),
    page = await context.newPage();
  games.add(page);
  page.on('close', () => games.delete(page));
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    // The browser itself says so when a test asks for a room that does not exist.
    if (
      m.type() === 'error' &&
      !/Could not connect to peer|Lost connection to server|WebSocket|ERR_CONNECTION/.test(m.text())
    )
      errors.push(m.text());
  });
  await unpainted(page);
  await page.addInitScript(() => {
    window.holdTime = true;
  });
  await page.goto(server.url);
  await page.waitForFunction(() => window.bench && !document.querySelector('#loading'));
  await page.evaluate(
    ([port, car]) => {
      const { bench } = window;
      bench.usePeerServer(port);
      bench.save.stats.pizzas = 1;
      bench.changeCar(car);
      window.drive = {};
      let last = performance.now();
      setInterval(() => {
        const now = performance.now(),
          dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        // A computer that is stuck: no pictures, and nothing moves.
        if (dt > 0 && !window.stuck) bench.run(dt, () => window.drive, false, 1 / dt);
        window.each?.(dt);
      }, 16);
    },
    [port, car],
  );
  const ask = (f, arg) => page.evaluate(f, arg);
  return {
    page,
    ask,
    see: () => ask(() => window.bench.together.inspect()),
    me: () =>
      ask(() => ({ x: bench.car.x, y: bench.car.y, z: bench.car.z, v: Math.hypot(bench.car.vx, bench.car.vz) })),
    match: () => ask(() => window.bench.together.match.state),
    view: () => ask(() => window.bench.together.view()),
    money: () => ask(() => window.bench.save.money),
    toasts: () => ask(() => [...document.querySelectorAll('.toast')].map((t) => t.textContent)),
  };
}
/** Says yes or no to the question of another player, with the keys. It hears nothing for the first moment. */
async function answer(c, plays = true) {
  await until('the question', () => c.ask(() => window.bench.asking), 5);
  await wait(1);
  if (!plays) await c.page.keyboard.press('ArrowRight');
  await wait(0.05);
  await c.page.keyboard.press('Enter');
  await until('the answer', async () => !(await c.ask(() => window.bench.asking)), 3);
}
const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
async function openRoom(referee) {
  await referee.ask(() => window.bench.together.open());
  await until('a number for the room', async () => (await referee.view()).code);
  return (await referee.view()).code;
}
async function joinRoom(guest, code) {
  await guest.ask((code) => window.bench.together.join(code), code);
  await until('the door opens', async () => (await guest.view()).phase === 'open');
}
/** Two computers that drive around in one room. */
async function pair() {
  const [a, b] = await Promise.all([computer('pickup'), computer('bean')]);
  for (const c of [a, b]) await c.ask(() => window.bench.play());
  await joinRoom(b, await openRoom(a));
  await until('they see each other', async () => (await a.see()).others[0]?.name && (await b.see()).others[0]?.x);
  return [a, b];
}
/** On a road outside of the city, so many metres from its start. */
const stand = (c, name, s, speed = 0) =>
  c.ask(
    ([name, s, speed]) => {
      const way = window.bench.island.land.roads.roads.find((r) => r.name === name),
        at = way.points.findIndex((p) => p.s >= s),
        p = way.points[at],
        q = way.points[at + 1];
      window.bench.stand({ x: p.x, y: p.y, z: p.z, yaw: Math.atan2(q.x - p.x, q.z - p.z) }, speed);
    },
    [name, s, speed],
  );

const tests = {
  async meet() {
    const [a, b] = await Promise.all([computer('pickup'), computer('bean')]);
    const press = async (c, ...keys) => {
      for (const key of keys) {
        await c.page.keyboard.press(key);
        await wait(0.05);
      }
    };
    const choose = async (c, text) => {
      for (let i = 0; i < 20; i++) {
        if ((await c.ask(() => document.querySelector('.screen .focus')?.textContent))?.includes(text)) {
          await press(c, 'Enter');
          return;
        }
        await press(c, 'Tab');
      }
      assert.fail(`cannot reach "${text}"`);
    };
    let code;
    await check('a room is opened with the keys, and its number is on the screen', async () => {
      await choose(a, 'Play together');
      await choose(a, 'Open a room');
      await until('the number', () => a.ask(() => /\d{4}/.test(document.querySelector('.room-code b')?.textContent)));
      ({ code } = await a.view());
      return code;
    });
    await check('a wrong number says so in words', async () => {
      await b.ask(() => window.bench.play());
      await b.ask(() => window.bench.pause());
      await choose(b, 'Play together');
      await choose(b, 'I have a number');
      await press(b, ...(code === '0000' ? '1111' : '0000'));
      await until('the message', async () => (await b.view()).trouble === 'nobody');
    });
    await check('typing the number leads in, and both screens show who is there', async () => {
      await choose(b, 'I have a number');
      await press(b, ...code);
      await until('two players on both screens', async () =>
        (await Promise.all([a, b].map((c) => c.ask(() => document.querySelectorAll('.screen .task').length)))).every(
          (n) => n === 2,
        ),
      );
      let names = [];
      await until('both names', async () => {
        names = (await a.view()).players.map((p) => p.name);
        return !names.includes('Somebody');
      });
      assert.ok(names.some((n) => n.includes('Bean')) && names.some((n) => n.includes('Muddy Buddy')), names.join());
      return names.join(' and ');
    });
    for (const c of [a, b]) await c.ask(() => window.bench.play());
    await check('the car of the other one is where it really is, also at speed, and moves smoothly', async () => {
      await stand(b, 'Cabbage Road', 60);
      await stand(a, 'Cabbage Road', 30);
      await b.ask(() => {
        window.drive = { gas: 0.8, steer: 0, brake: 0 };
      });
      await wait(1);
      // How far the shown car moves in each picture, compared with its neighbours: a jump would be a peak.
      await a.ask(() => {
        window.path = [];
        window.each = (dt) => {
          const { x, z } = window.bench.together.inspect().others[0];
          window.path.push([x, z, dt]);
        };
      });
      await wait(2);
      const path = await a.ask(() => {
        window.each = undefined;
        return window.path;
      });
      const speeds = path.slice(1).map(([x, z, dt], i) => Math.hypot(x - path[i][0], z - path[i][1]) / dt);
      const sorted = [...speeds].sort((p, q) => p - q),
        middle = sorted[sorted.length >> 1],
        worst = Math.max(...speeds.map((v) => Math.abs(v - middle)));
      const [seen, real] = await Promise.all([a.see(), b.me()]);
      const off = apart(seen.others[0], real);
      await b.ask(() => {
        window.drive = {};
      });
      assert.ok(real.v > 8, `it drives only ${real.v} m/s`);
      // The two questions are not asked at exactly the same moment.
      assert.ok(off < 0.6 + real.v * 0.05, `${off.toFixed(2)} m apart at ${real.v.toFixed(1)} m/s`);
      assert.ok(worst < middle * 0.8 + 3, `a jump: ${worst.toFixed(1)} m/s more than the usual ${middle.toFixed(1)}`);
      return `${off.toFixed(2)} m apart at ${real.v.toFixed(0)} m/s`;
    });
    await check('a menu does not stop the world: the car rolls to a stop, and that is no break', async () => {
      await stand(b, 'Cabbage Road', 60, 14);
      await b.ask(() => window.bench.pause());
      const before = await b.me();
      await wait(2.5);
      const after = await b.me(),
        [seen] = (await a.see()).others;
      assert.ok(
        apart(before, after) > 3 && after.v < 0.5,
        `${apart(before, after).toFixed(1)} m, ${after.v.toFixed(1)} m/s`,
      );
      assert.ok(!seen.paused && apart(seen, after) < 1, JSON.stringify(seen));
      assert.equal(await b.ask(() => window.bench.playing), false);
      await b.ask(() => window.bench.play());
    });
    await check('a computer without pictures shows as a break, and the other one drives on', async () => {
      await b.ask(() => {
        window.stuck = true;
      });
      await until('the sign', async () => (await a.see()).others[0].paused);
      await b.ask(() => {
        window.stuck = false;
      });
      await until('no sign', async () => !(await a.see()).others[0].paused);
    });
    await check('whoever rams a friend moves both cars, and none is inside of the other', async () => {
      await stand(b, 'Cabbage Road', 140);
      const before = await b.me();
      await stand(a, 'Cabbage Road', 118, 15);
      await until('the push', async () => apart(before, await b.me()) > 0.8, 4);
      await wait(1.5);
      const [p, q, one, two] = await Promise.all([
        a.me(),
        b.me(),
        a.ask(() => bench.damage),
        b.ask(() => bench.damage),
      ]);
      assert.ok(apart(p, q) > 2, `only ${apart(p, q).toFixed(1)} m between them`);
      assert.ok(one > 0 && two > 0, `damage ${one} and ${two}`);
      return `the other one was pushed ${apart(before, q).toFixed(1)} m`;
    });
    await check('a repair and another car are seen as well', async () => {
      await b.ask(() => window.bench.fix());
      await until('whole again', async () => (await a.see()).others[0].damage === 0);
      await b.ask(() => window.bench.changeCar('monster'));
      await until('the new name', async () => (await a.see()).others[0].name.includes('Big Stomper'));
    });
    await check('who leaves is gone, and both can go on alone', async () => {
      await b.ask(() => window.bench.together.leave());
      await until('nobody there', async () => (await a.see()).others.length === 0);
      assert.equal((await a.view()).phase, 'open');
      await joinRoom(b, code);
      await until('back again', async () => (await a.see()).others.length === 1);
      await a.ask(() => window.bench.together.leave());
      await until('the room is closed', async () => (await b.view()).phase === 'alone');
      assert.equal((await b.view()).trouble, 'closed');
      const { x } = await b.me();
      await b.ask(() => {
        window.drive = { gas: 1 };
      });
      await until('it still drives', async () => Math.abs((await b.me()).x - x) > 1);
    });
  },

  async share() {
    const [a, b] = await pair();
    const cars = (c) =>
      c.ask(() => ({
        city: window.bench.traffic.map(({ x, z }) => ({ x, z })),
        country: window.bench.everyCountryCar.map((d) => (d.parked ? undefined : { x: d.x, z: d.z })),
        train: window.bench.train.pose.s,
        hour: window.bench.hour,
      }));
    /** Both at once, and how far apart the same cars are, the worst one last. */
    const compare = async () => {
      const [p, q] = await Promise.all([cars(a), cars(b)]),
        far = (one, two) =>
          one.map((c, i) => (c && two[i] ? apart(c, two[i]) : c || two[i] ? 99 : 0)).sort((x, y) => x - y);
      return { city: far(p.city, q.city), country: far(p.country, q.country), p, q };
    };
    await check('both see the same traffic in the city', async () => {
      await wait(2.5);
      const { city } = await compare();
      assert.ok(city.at(-1) < 3, `one car is ${city.at(-1).toFixed(1)} m apart`);
      return `the worst of ${city.length} is ${city.at(-1).toFixed(2)} m apart`;
    });
    await check('on the island there is traffic around both of them, and it is the same', async () => {
      await stand(a, 'Cabbage Road', 100);
      await b.ask(() => {
        const { x, y, z, yaw } = window.bench.island.places.at(-1).arrive;
        window.bench.stand({ x, y, z, yaw });
      });
      let seen;
      // They come one after the other, each where nobody looks.
      await until(
        'cars around both of them',
        async () => {
          const { p } = await compare(),
            people = await Promise.all([a.me(), b.me()]);
          seen = people.map((m) => p.country.filter((c) => c && apart(c, m) < 420).length);
          return seen[0] >= 2 && seen[1] >= 1;
        },
        25,
      );
      const { country } = await compare();
      // One may have appeared or gone a moment ago.
      assert.ok(country.at(-2) < 4, `cars are ${country.at(-2).toFixed(1)} m apart`);
      return `${seen.join(' and ')} cars`;
    });
    await check('both are in the same rain, although one has played for more days than the other', async () => {
      // Whoever leads has the sky of everybody: the second day, with rain some time before the evening.
      const at = await a.ask(() => {
        const { world } = window.bench.together;
        Object.assign(world, { day: 1, hour: 9 });
        for (; world.hour < 20 && window.bench.weather.rain < 0.9; world.hour += 0.2)
          window.bench.game.weather.read(world);
        return world.hour;
      });
      const sees = (c) =>
        c.ask(() => [window.bench.weather.rain > 0.7, window.bench.game.ground.slippery(0, 0, 0)?.wet > 0.2]);
      await until('rain on both', async () => [...(await sees(a)), ...(await sees(b))].every(Boolean), 5);
      return `at ${at.toFixed(1)} o'clock`;
    });
    await check('the train and the time of day are the same', async () => {
      const { p, q } = await compare();
      assert.ok(Math.abs(p.train - q.train) < 3, `the train is ${Math.abs(p.train - q.train).toFixed(1)} m apart`);
      assert.ok(Math.abs(p.hour - q.hour) < 0.02, `${p.hour} and ${q.hour}`);
    });
    await check('when the referee opens a menu, it goes on driving the traffic of everybody', async () => {
      const before = await cars(b);
      await a.ask(() => window.bench.pause());
      await wait(2);
      const moved = (await cars(b)).city.filter((c, i) => apart(c, before.city[i]) > 5).length;
      assert.ok(moved > 8, `only ${moved} cars moved`);
      assert.ok((await a.see()).leads);
      await a.ask(() => window.bench.play());
    });
    await check('when the referee is stuck, the traffic of the other one goes on', async () => {
      await a.ask(() => {
        window.stuck = true;
      });
      await until('the other one leads', async () => (await b.see()).leads);
      const before = await cars(b);
      await wait(2);
      const after = await cars(b),
        moved = after.city.filter((c, i) => apart(c, before.city[i]) > 5).length;
      assert.ok(moved > 8, `only ${moved} cars moved`);
      await a.ask(() => {
        window.stuck = false;
      });
      await until('the referee leads again', async () => !(await b.see()).leads && (await a.see()).leads);
      await wait(0.6);
      const { city } = await compare(),
        jumped = (await cars(b)).city.filter((c, i) => apart(c, after.city[i]) > 40).length;
      assert.ok(city.at(-2) < 3, `${city.at(-2).toFixed(1)} m apart`);
      assert.equal(jumped, 0);
    });
    await check('a car that the guest hits slides away on both screens', async () => {
      const spot = await b.ask(() => {
        const { bench } = window,
          i = bench.traffic.findIndex((d) => d.dizzy <= 0 && d.speed > 3),
          d = bench.traffic[i];
        bench.place(
          d.x - Math.cos(d.yaw) * 5,
          d.z + Math.sin(d.yaw) * 5,
          Math.atan2(Math.cos(d.yaw), -Math.sin(d.yaw)),
          17,
        );
        return i;
      });
      await until('it slides here', () => b.ask((i) => window.bench.traffic[i].dizzy > 0, spot), 3);
      await until('and there', () => a.ask((i) => window.bench.traffic[i].dizzy > 0, spot), 2);
      await wait(2.5);
      const { city } = await compare();
      assert.ok(city.at(-1) < 4, `${city.at(-1).toFixed(1)} m apart afterwards`);
    });
    await check('the police of one player are seen, heard and rammed by the other', async () => {
      await a.ask(() => window.bench.place(-30, 0, 0));
      await b.ask(() => window.bench.place(-30, 25, 0));
      await b.ask(() => window.bench.callPolice());
      await until('a police car', async () => (await a.see()).police.length > 0);
      await until('it is close, and it howls', async () => (await a.see()).siren < 60, 12);
      const [seen, real] = await Promise.all([
        a.see(),
        b.ask(() => window.bench.police.cars.filter((c) => c.visible).map(({ x, z }) => ({ x, z }))),
      ]);
      assert.ok(apart(seen.police[0], real[0]) < 3, `${apart(seen.police[0], real[0]).toFixed(1)} m apart`);
      assert.equal(await a.ask(() => window.bench.police.active), false);
      await a.ask(() => {
        const { bench } = window,
          [c] = bench.together.inspect().police;
        bench.place(c.x + 5, c.z, -Math.PI / 2, 24);
      });
      await until('it slides', () => b.ask(() => window.bench.police.cars.some((c) => c.dizzy > 0)), 3);
      await b.ask(() => window.bench.police.stop());
      await until('all gone', async () => (await a.see()).police.length === 0);
    });
    await check('one drives the train, the other one sees that and cannot get in', async () => {
      await b.ask(() => window.bench.boardTrain(2));
      await b.ask(() => {
        window.drive = { gas: 1, brake: 0, handbrake: false };
      });
      await wait(3);
      const { p, q } = await compare();
      assert.ok(Math.abs(p.train - q.train) < 3, `${Math.abs(p.train - q.train).toFixed(1)} m apart`);
      assert.equal((await a.see()).others[0].ride, 'train');
      assert.ok(await a.ask(() => window.bench.together.trainDriver));
      return `at ${await a.ask(() => window.bench.train.pose.speed.toFixed(0))} m/s`;
    });
  },

  async games() {
    const [a, b] = await pair();
    await check('whoever is asked can say no, and then nobody is brought anywhere', async () => {
      await stand(a, 'Cabbage Road', 60);
      const before = await a.me();
      await b.ask(() => window.bench.together.start('cops'));
      await until('the question', () => a.ask(() => window.bench.asking), 5);
      assert.match(
        await a.ask(() => document.querySelector('.screen').textContent),
        /cops and robbers\?.*seconds head start/,
      );
      await until('how many said yes', () =>
        b.ask(() => /0 of 1 said yes/.test(document.querySelector('.job').textContent)),
      );
      // A horn that was meant for the road is no answer.
      await a.page.keyboard.press('Enter');
      await wait(0.2);
      assert.ok(await a.ask(() => window.bench.asking), 'answered by mistake');
      await answer(a, false);
      await until('nobody plays', async () => !(await a.match()) && !(await b.match()));
      assert.ok((await b.toasts()).some((t) => /Nobody wants/.test(t)));
      assert.ok(apart(before, await a.me()) < 2 && (await a.ask(() => window.bench.playing)));
    });
    await check('cops and robbers brings both to the start, and holds them there', async () => {
      await stand(b, 'Cabbage Road', 100);
      await a.ask(() => window.bench.pause());
      await b.ask(() => {
        const { together } = window.bench;
        // Two minutes to get away, and two cars of the computer for the police
        together.chosen.cops[0] = 120;
        together.chosen.cops[3] = 2;
        together.start('cops');
      });
      await answer(a);
      await until(
        'both know of it',
        async () => (await a.match())?.phase === 'ready' && (await b.match())?.phase === 'ready',
      );
      assert.equal((await b.match()).total, 120);
      await wait(1);
      for (const c of [a, b])
        await c.ask(() => {
          window.drive = { gas: 1 };
        });
      const before = await b.me();
      await wait(1.5);
      const [p, q] = await Promise.all([a.me(), b.me()]);
      assert.ok(apart(p, q) < 60 && apart(p, q) > 15, `${apart(p, q).toFixed(0)} m between them`);
      assert.ok(apart(before, q) < 1.5, 'it drove off before the start');
      assert.deepEqual([(await b.see()).others[0].badge, (await a.see()).others[0].badge], ['🦝', '🚓']);
      assert.ok(await a.ask(() => window.bench.playing), 'the referee is still in the menu');
    });
    await check('police cars of the computer come to the robber, and both see them', async () => {
      await until('go', async () => (await b.match()).phase === 'run', 9);
      for (const c of [a, b])
        await c.ask(() => {
          window.drive = { gas: 0, brake: 0, handbrake: true };
        });
      // The other player far away, so that only those cars are near.
      await b.ask(() => window.bench.place(200, 200, 0));
      await until('two cars', async () => (await b.see()).police.length === 2, 20);
      const mine = await a.ask(() => window.bench.police.cars.filter((c) => c.visible).map(({ x, z }) => ({ x, z })));
      assert.equal(mine.length, 2);
      await until('they have a hold of it', async () => (await b.match()).held > 0.1, 25);
    });
    await check('the police need some seconds at the bumper, and then they have the robber and get coins', async () => {
      const [poor, rich] = await Promise.all([a.money(), b.money()]);
      const chase = setInterval(async () => {
        const at = await a.me();
        await b.ask(({ x, z }) => window.bench.place(x, z - 5, 0), at);
      }, 300);
      await until('caught', async () => (await b.match()).phase === 'over', 9);
      clearInterval(chase);
      const { result, list } = await a.match();
      assert.equal(result, 'caught');
      // Somebody who happens to reach a goal at this moment, or has a strike, gets coins for that as well.
      const said = (await b.toasts()).filter((t) => /\+\d+ coins/.test(t) && !/You have the/.test(t));
      const goals = said.reduce((sum, t) => sum + Number(/\+(\d+)/.exec(t)[1]), 0);
      assert.equal((await b.money()) - rich, 20 + goals, said.join());
      if (goals) console.log(said.join());
      assert.equal(await a.money(), poor);
      return `after ${list[0][1]} s`;
    });
    await check('then the other one is the robber, and the water is no way out', async () => {
      await until('the second round', async () => (await b.match()).round === 1, 12);
      await until('the sign over it', async () => (await a.see()).others[0].badge === '🦝');
      await until('go', async () => (await a.match()).phase === 'run', 9);
      await b.ask(() => window.bench.together.swam());
      await until('caught', async () => (await a.match()).phase === 'over', 3);
      assert.equal((await a.match()).result, 'caught');
      await until('the end', async () => !(await a.match()) && !(await b.match()), 12);
    });
    await check('a race: the same start, everybody through all gates, coins for the first one', async () => {
      for (const c of [a, b])
        await c.ask(() => {
          window.drive = {};
        });
      await a.ask(() => window.bench.together.start('race', 'block'));
      await answer(b);
      await until('go', async () => (await a.match())?.phase === 'run' && (await b.match())?.phase === 'run', 12);
      const [p, q] = await Promise.all([a.me(), b.me()]);
      assert.ok(apart(p, q) < 14, `${apart(p, q).toFixed(0)} m between them at the start`);
      const before = await b.money();
      const race = (c) =>
        c.ask(async () => {
          const { bench } = window;
          for (let i = 0; i < 20 && bench.jobKind === 'race'; i++) {
            const { x, z } = bench.job.stop.spot;
            bench.place(x, z, 0);
            await new Promise((r) => setTimeout(r, 120));
          }
        });
      await race(b);
      await until('the first one is done', async () => (await a.match()).list.length === 1);
      assert.match(await a.ask(() => document.querySelector('.job b').textContent), /2nd of 2/);
      await race(a);
      await until('the result', async () => (await a.match())?.phase === 'over');
      const { list } = await b.match();
      assert.deepEqual(
        list.map(([who]) => who),
        [1, 0],
      );
      assert.ok((await b.money()) - before >= 15, 'no coins');
      await until('it is over', async () => !(await a.match()) && !(await b.match()), 12);
      assert.equal(await b.ask(() => window.bench.job), undefined);
    });
    await check('nothing is left of a game when the referee leaves in the middle of it', async () => {
      await a.ask(() => window.bench.together.start('cops'));
      await answer(b);
      await until('it has begun', async () => (await b.match())?.phase === 'ready');
      await a.ask(() => window.bench.together.leave());
      await until('alone', async () => (await b.view()).phase === 'alone');
      assert.ok(!(await b.match()), 'the game goes on without a referee');
      await b.ask(() => {
        window.drive = { gas: 1 };
      });
      await until('it drives', async () => (await b.me()).v > 4);
    });
  },

  /** Hits break cars, whoever drives them and whoever counts that. */
  async drift() {
    const [a, b] = await pair();
    await check('a drift duel: everybody sees the points of all, and the most win', async () => {
      await a.ask(() => window.bench.together.start('drift', 'slide-climb'));
      await until('the question', () => b.ask(() => window.bench.asking), 5);
      await answer(b);
      await until('go', async () => (await b.match())?.phase === 'run', 16);
      assert.equal(await b.ask(() => window.bench.job?.definition.id), 'race:slide-climb');
      const money = await b.money();
      await a.ask(() => (window.bench.job.points = 500));
      await b.ask(() => (window.bench.job.points = 1900));
      await until(
        'both know',
        async () => {
          const [here, there] = [await a.match(), await b.match()];
          return [here, there].every((m) => JSON.stringify(m.list) === '[[1,1900],[0,500]]');
        },
        5,
      );
      // Through all gates, whoever has fewer points first
      for (const c of [a, b])
        for (let i = 0; i < 40 && (await c.ask(() => window.bench.job)); i++) {
          await c.ask(() => {
            const { x, z, yaw } = window.bench.job.stop.spot;
            window.bench.place(x, z, yaw ?? 0, 5);
          });
          await wait(0.15);
        }
      await until('over', async () => (await a.match())?.phase === 'over', 5);
      const won = (await a.match()).list;
      assert.deepEqual(won[0], [1, 1900]);
      await until('coins for b', async () => (await b.money()) >= money + 15, 3);
      await until('it has ended', async () => !(await a.match()), 12);
    });
  },
  async gang() {
    const [a, b] = await Promise.all([computer('rocket'), computer('bean')]);
    for (const c of [a, b]) await c.ask(() => window.bench.play());
    await joinRoom(b, await openRoom(a));
    await until('they see each other', async () => (await a.see()).others[0]?.name && (await b.see()).others[0]?.x);
    const stars = (c) => c.ask(() => window.bench.police.level),
      stopped = (c) => c.ask(() => window.bench.together.match.progress.stopped);
    await check('both flee, each from police of their own', async () => {
      await a.ask(() => window.bench.together.start('gang'));
      await until('the question', () => b.ask(() => window.bench.asking), 5);
      await answer(b);
      await until('go', async () => (await b.match())?.phase === 'run', 16);
      for (const c of [a, b])
        await until(
          'police',
          () => c.ask(() => window.bench.police.active && window.bench.police.chasers.some((p) => p.visible)),
          14,
        );
    });
    await check('whoever is stopped cannot drive, and everybody hears of it', async () => {
      await b.ask(() => {
        window.bench.police.caught = 0.99;
        const { x, z } = window.bench.car;
        window.bench.police.chasers[0].place(x + 2.6, z, 0);
        window.bench.police.chasers[0].visible = true;
      });
      await until('b is stopped', () => stopped(b), 12);
      await until('a knows', async () => (await a.match())?.found.length === 1, 4);
      assert.equal((await a.match()).phase, 'run');
      // They drive home when they have said what they had to say.
      await until('the police are gone', () => b.ask(() => !window.bench.police.active), 12);
    });
    await check('a friend who comes close frees them, and the stars go on from where they were', async () => {
      // Both only stand there from now on, and would be caught again by luck.
      for (const c of [a, b])
        await c.ask(() => {
          window.each = () => {
            window.bench.police.caught = 0;
            window.bench.police.spot.seconds = 0;
          };
        });
      const before = await stars(a);
      const at = await b.ask(() => ({ x: window.bench.car.x, z: window.bench.car.z, yaw: window.bench.car.yaw }));
      // They have to come from somewhere.
      await a.ask(({ x, z, yaw }) => window.bench.place(x - Math.sin(yaw) * 60, z - Math.cos(yaw) * 60, yaw), at);
      await wait(0.6);
      await a.ask(({ x, z, yaw }) => window.bench.place(x + Math.cos(yaw) * 3.2, z - Math.sin(yaw) * 3.2, yaw), at);
      await until('b is free', async () => !(await stopped(b)), 10);
      await until('a knows', async () => (await a.match())?.found.length === 0, 4);
      await until('they are after b again', () => b.ask(() => window.bench.police.active), 5);
      assert.ok((await stars(b)) >= Math.min(before, 2), 'it began again with one star');
    });
    await check('with five stars everybody sees the helicopter', async () => {
      await b.ask(() => {
        window.bench.police.hunt.since = 300;
      });
      await until('a sees it', () => a.ask(() => window.bench.together.flyers.length === 1), 15);
    });
    await check('when all are stopped it is over for everybody, and nobody is left in the air', async () => {
      for (const c of [a, b])
        await c.ask(() => {
          window.each = () => {
            if (!window.bench.police.hunt) return;
            const { x, z } = window.bench.car,
              [first] = window.bench.police.chasers;
            // So near that the next moment does it, however short it is
            window.bench.police.caught = 0.999;
            first.place(x + 2.6, z, 0);
            first.visible = true;
          };
        });
      await until('it is over', async () => (await b.match())?.result === 'caught', 12);
      for (const c of [a, b]) await c.ask(() => (window.each = undefined));
      await until('nobody is in the air', () => a.ask(() => window.bench.together.flyers.length === 0), 14);
      await until('the next game can begin', async () => !(await a.match()) && !(await b.match()), 15);
      assert.equal(await b.ask(() => window.bench.police.active), false);
    });
    await check('police who honk get a road block in front of the robber', async () => {
      await a.ask(() => window.bench.together.start('cops'));
      await until('the question', () => b.ask(() => window.bench.asking), 5);
      await answer(b);
      await until('go', async () => (await b.match())?.phase === 'run', 16);
      // The referee is the robber first, and has to drive, or nobody knows where to put it.
      const set = async () => {
        await a.ask(() => {
          window.bench.place(68, -150, 0, 20);
        });
        await b.ask(() => window.bench.game.together.honked());
        await wait(0.15);
        return a.ask(() => window.bench.police.block.there);
      };
      await until('the road block', set, 15);
      await until('b sees it as well', async () => (await b.ask(() => window.bench.together.reckless.length)) > 0, 4);
    });
  },
  async derby() {
    const [a, b] = await Promise.all([computer('pickup'), computer('bean')]);
    for (const c of [a, b]) await c.ask(() => window.bench.play());
    await joinRoom(b, await openRoom(a));
    await until('they see each other', async () => (await a.see()).others[0]?.name && (await b.see()).others[0]?.x);
    const bots = (c) =>
        c.ask(() =>
          window.bench.together.bots.fighters.map((f, i) => ({ ...f, ...window.bench.together.bots.cars[i] })),
        ),
      damage = (c) => c.ask(() => window.bench.game.player.damage);
    await check('everybody and two cars of the computer stand at the same places on both screens', async () => {
      await a.ask(() => {
        window.bench.together.chosen.derby[0] = 4;
        window.bench.together.start('derby');
      });
      await until('the question', () => b.ask(() => window.bench.asking), 5);
      await answer(b);
      await until('ready', async () => (await a.match())?.phase === 'ready' && (await bots(b)).length === 2, 8);
      const [there, here] = [await bots(a), await bots(b)];
      assert.equal(there.length, 2);
      assert.ok(
        there.every((c, i) => apart(c, here[i]) < 1),
        'not at the same place',
      );
      await until('go', async () => (await b.match())?.phase === 'run', 14);
    });
    await check('a hit by the guest breaks a car that another computer drives, and both know it', async () => {
      const before = (await bots(a))[0].damage;
      await until(
        'a hit',
        async () => {
          // From the side, with some speed
          await b.ask(() => {
            const { car, together } = window.bench,
              [bot] = together.bots.cars,
              side = bot.yaw + Math.PI / 2,
              [x, z] = [Math.sin(side), Math.cos(side)];
            car.place(bot.x - x * 4 + bot.vx * 0.1, bot.z - z * 4 + bot.vz * 0.1, side);
            Object.assign(car, { vx: x * 18, vz: z * 18 });
          });
          await wait(0.7);
          return (await bots(a))[0].damage > before + 0.1;
        },
        12,
      );
      const [there, here] = [(await bots(a))[0].damage, (await bots(b))[0].damage];
      assert.ok(Math.abs(there - here) < 0.35, `${there} and ${here}`);
    });
    await check('landing on the roof of a friend hurts the friend', async () => {
      await a.ask(() => {
        window.bench.game.player.damage = 0;
      });
      await until(
        'a hit from above',
        async () => {
          const { x, y, z } = await a.ask(() => ({ ...window.bench.car }));
          await b.ask(
            (at) => {
              const { car } = window.bench;
              car.place(at.x, at.z, 0);
              Object.assign(car, { y: at.y + 2.3, vy: -4, airborne: true, vx: 0, vz: 0 });
            },
            { x, y, z },
          );
          await wait(0.6);
          return (await damage(a)) > 0.15;
        },
        12,
      );
    });
    await check('whoever is out stands at the gate with a whole car, and the last one wins', async () => {
      await a.ask(() => {
        window.bench.game.player.damage = 1;
      });
      await until('out', async () => (await b.match()).list.some(([who]) => who === 0), 4);
      await until(
        'at the gate and whole',
        async () => !(await damage(a)) && !(await a.ask(() => window.bench.rescuing)),
        12,
      );
      assert.equal((await b.match()).phase, 'run');
      const before = await b.money();
      await a.ask(() => {
        for (const bot of window.bench.together.bots.bots) bot.damage = 1;
      });
      await until('the end', async () => (await b.match())?.phase === 'over', 5);
      assert.equal((await b.match()).list[0][0], 1);
      assert.equal((await b.money()) - before, 30);
      await until('nobody plays', async () => !(await a.match()) && !(await b.match()), 14);
      assert.equal(await damage(b), 0);
      assert.equal((await bots(b)).length, 0);
    });
  },

  /** What the first review found, so that it stays repaired. */
  async ball() {
    const [a, b] = await Promise.all([computer('pickup'), computer('bean')]);
    for (const c of [a, b]) await c.ask(() => window.bench.play());
    // One has played alone before, and the other one waits in the stadium.
    await a.ask(() => {
      window.bench.game.ball.goals = [4, 2];
    });
    await b.ask(() => window.bench.place(790, -290, 0));
    await joinRoom(b, await openRoom(a));
    await until('they see each other', async () => (await a.see()).others[0]?.name && (await b.see()).others[0]?.x);
    await wait(1);
    await check('old goals of somebody else are nothing to cheer about', async () => {
      assert.deepEqual(await b.ask(() => window.bench.game.ball.goals), [4, 2]);
      assert.ok(!(await b.toasts()).some((t) => /GOAL/.test(t)));
      assert.equal(await b.ask(() => window.bench.save.stats.goals), 0);
    });
    const ball = (c) => c.ask(() => ({ ...window.bench.game.ball.state, goals: [...window.bench.game.ball.goals] })),
      apart3 = (p, q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
    await check('the game with the ball brings both into the stadium, each on their own side', async () => {
      await b.ask(() => {
        const { together } = window.bench;
        together.chosen.ball.splice(0, 2, 3, 0);
        together.start('ball');
      });
      await until('the question', () => a.ask(() => window.bench.asking), 5);
      assert.match(await a.ask(() => document.querySelector('.screen').textContent), /stadium\?.*3 goals wins/);
      await answer(a);
      await until(
        'both are there',
        async () => apart(await a.me(), await b.me()) > 50 && apart(await a.me(), await b.me()) < 75,
        8,
      );
      const [p, q, at] = [await a.me(), await b.me(), await ball(a)];
      assert.ok(Math.abs(apart(p, at) - apart(q, at)) < 2, 'one is nearer to the ball');
      const badges = async () => [(await a.see()).others[0].badge, (await b.see()).others[0].badge].sort();
      await until('a sign over each car', async () => String(await badges()) === String(['🔴', '🔵'].sort()), 3);
    });
    await check('the ball is at the same place on both screens, whoever pushes it', async () => {
      await until('go', async () => (await b.match()).phase === 'run', 9);
      let worst = 0,
        moved = 0;
      for (const c of [b, a]) {
        const before = await ball(a);
        // Straight at the ball, from ten metres away
        await c.ask(() => {
          const { x, z } = window.bench.game.ball.state,
            { car } = window.bench,
            yaw = Math.atan2(x - car.x, z - car.z);
          window.bench.place(x - Math.sin(yaw) * 10, z - Math.cos(yaw) * 10, yaw, 11);
          window.drive = { gas: 0.5 };
        });
        for (let i = 0; i < 16; i++) {
          await wait(0.08);
          worst = Math.max(worst, apart3(...(await Promise.all([ball(a), ball(b)]))));
        }
        await c.ask(() => {
          window.drive = { brake: 0, gas: 0, handbrake: true };
        });
        moved += apart3(before, await ball(a));
      }
      assert.ok(moved > 8, `the ball has moved only ${moved.toFixed(1)} m`);
      // Both are asked one after the other, and it flies fifteen metres in a second.
      assert.ok(worst < 4, `${worst.toFixed(1)} m apart`);
      await wait(2);
      const rest = apart3(...(await Promise.all([ball(a), ball(b)])));
      assert.ok(rest < 1, `${rest.toFixed(2)} m apart when it is calm again`);
      return `at most ${worst.toFixed(1)} m apart while it flies, ${rest.toFixed(2)} m after that`;
    });
    await check('a goal counts once, everybody hears it, and the kick-off follows', async () => {
      const score = async () => (await b.match())?.score,
        // The computer that leads decides where the ball is.
        shoot = (to) =>
          a.ask((to) => {
            const s = window.bench.game.ball.state;
            Object.assign(s, { x: 810 + to * 30, y: 10.7, z: -298, vx: to * 24, vy: 0, vz: 0 });
          }, to);
      await shoot(1);
      await until('one to nothing', async () => String(await score()) === '1,0', 6);
      // With the score of this game, and not with all goals that were ever shot
      for (const c of [a, b])
        await until('the cheering', async () => (await c.toasts()).some((t) => /GOAL for Red!.*1 : 0/.test(t)), 3);
      await until('the kick-off', async () => (await b.match()).phase === 'ready', 6);
      await until('the ball in the middle', async () => Math.abs((await ball(b)).x - 810) < 0.5, 3);
      await until('go', async () => (await b.match()).phase === 'run', 8);
      await shoot(-1);
      await until('one all', async () => String(await score()) === '1,1', 6);
      await until('go', async () => (await b.match()).round === 2 && (await b.match()).phase === 'run', 12);
      assert.deepEqual(await score(), [1, 1]);
    });
    await check('the first team with enough goals has won, and both hear who', async () => {
      const money = [await a.money(), await b.money()];
      for (let n = 2; n <= 3; n++) {
        // Each goal is followed by a new round, and while everybody cheers nothing counts.
        await until('go', async () => (await b.match())?.round === n && (await b.match()).phase === 'run', 12);
        await a.ask(() =>
          Object.assign(window.bench.game.ball.state, { x: 840, y: 10.7, z: -298, vx: 24, vy: 0, vz: 0 }),
        );
        await until(`${n} goals`, async () => (await b.match())?.score[0] === n, 6);
      }
      await until('the end', async () => (await b.match())?.phase === 'over', 6);
      await wait(0.3);
      const more = [(await a.money()) - money[0], (await b.money()) - money[1]].sort((x, y) => x - y);
      assert.deepEqual(more, [0, 25]);
      // Somebody goes on shooting while the result is shown: that is no goal of this game.
      await a.ask(() => {
        for (const t of document.querySelectorAll('.toast')) t.remove();
        Object.assign(window.bench.game.ball.state, { x: 840, y: 10.7, z: -298, vx: 24, vy: 0, vz: 0 });
      });
      await until('the goal after the end', async () => (await a.toasts()).some((t) => /GOAL/.test(t)), 6);
      assert.ok(!(await a.toasts()).some((t) => /GOAL.*\d : \d/.test(t)), 'it says a score');
      await until('no game any more', async () => !(await a.match()), 12);
    });
    await check('the computer fills up the teams, and both screens show the same cars', async () => {
      const bots = (c) => c.ask(() => window.bench.game.together.bots.cars.map(({ x, z, icon }) => ({ x, z, icon })));
      await a.ask(() => {
        const { together } = window.bench;
        together.chosen.ball[1] = 1;
        together.start('ball');
      });
      await until('the question', () => b.ask(() => window.bench.asking), 5);
      await answer(b);
      await until('go', async () => (await b.match())?.phase === 'run', 14);
      const before = await bots(a);
      assert.deepEqual(before.map((c) => c.icon).sort(), ['🔴', '🔵'].sort());
      // People only look on.
      await wait(5);
      const [there, here, at] = [await bots(a), await bots(b), await ball(b)];
      assert.ok(
        there.every((c, i) => apart(c, before[i]) > 3),
        'they stand still',
      );
      assert.ok(
        there.every((c, i) => apart(c, here[i]) < 3),
        'not at the same place',
      );
      assert.ok(apart(at, { x: 810, z: -298 }) > 1, 'nobody has touched the ball');
      // The one who leads closes the page. The other one is alone then, and so is the field.
      await a.ask(() => window.bench.together.leave());
      await until('gone', async () => !(await bots(a)).length && !(await bots(b)).length, 6);
    });
  },

  async tag() {
    const [a, b] = await pair(),
      begin = async (game) => {
        await a.ask((game) => {
          const { together } = window.bench;
          together.chosen.tag[0] = 2;
          together.chosen.hide[0] = 30;
          together.start(game);
        }, game);
        await until('the question', () => b.ask(() => window.bench.asking), 5);
        await answer(b);
        await until('go', async () => (await b.match())?.phase === 'run', 14);
        // Each computer writes it on its own screen, one a little later than the other.
        for (const c of [a, b]) await until('go on the screen', async () => !/Start in/.test(await job(c)), 3);
      },
      id = (c) => c.ask(() => window.bench.together.inspect().me),
      job = (c) => c.ask(() => document.querySelector('.job').textContent),
      shown = (c) => c.ask(() => !document.querySelector('.curtain').classList.contains('hidden')),
      beside = async (c, other, away = 2.4) => {
        const p = await other.me();
        await c.ask(([x, z]) => window.bench.place(x, z, 0), [p.x + away, p.z]);
      };
    await check('tag: a touch hands on "it", and both screens say who it is', async () => {
      await begin('tag');
      const me = await id(a),
        other = await id(b);
      assert.equal((await b.match()).robber, me);
      assert.match(await job(a), /You are "it"/);
      assert.match(await job(b), /Run from the/);
      assert.equal((await b.see()).others[0].badge, '😈');
      // It may not drive off at once.
      await wait(3.4);
      await beside(a, b);
      await until('the other one is it', async () => (await a.match()).robber === other, 4);
      await until('and knows it', async () => /You are "it"/.test(await job(b)), 2);
      await wait(1);
      assert.equal((await a.match()).robber, other, 'it went back at once');
      await a.ask(() => window.bench.together.stop());
      await until('no game', async () => !(await a.match()) && !(await b.match()), 4);
    });
    await check('hide and seek: whoever seeks sees nothing at first, and no pin on the map', async () => {
      await begin('hide');
      assert.deepEqual([await shown(a), await shown(b)], [true, false]);
      const from = await a.me();
      await a.ask(() => {
        window.drive = { gas: 1 };
      });
      await b.ask(() => window.bench.place(window.bench.car.x + 60, window.bench.car.z + 40, 0));
      await wait(1.2);
      assert.ok(apart(from, await a.me()) < 1.5, 'the seeker has driven off');
      const pins = (c) => c.ask(() => window.bench.game.together.pins.length);
      assert.deepEqual([await pins(a), await pins(b)], [0, 1]);
      await a.ask(() => {
        window.drive = { handbrake: true };
      });
    });
    await check('hide and seek: then the seeker looks, and finds', async () => {
      // Nobody wants to wait for half a minute here.
      await a.ask(() => {
        const { state } = window.bench.game.together.referee.match;
        state.clock -= 28;
      });
      await until('the curtain is gone', async () => !(await shown(a)), 6);
      assert.match(await job(a), /1 still hidden/);
      assert.match(await job(b), /Still hidden/);
      await beside(a, b, 6);
      await until('found', async () => (await a.match()).phase === 'over', 5);
      assert.ok((await b.toasts()).some((t) => /Found!|Everybody is found/.test(t)));
      await until('now the other one seeks', async () => (await a.match())?.robber === (await id(b)), 14);
      await until('with a curtain', () => shown(b), 9);
      await a.ask(() => window.bench.together.stop());
      await until('and without when it stops', async () => !(await shown(b)), 4);
    });
  },

  async paint() {
    const [a, b] = await pair(),
      plane = (c) =>
        c.ask(() => {
          const p = window.bench.plane,
            { paint } = window.bench.game;
          return {
            riding: window.bench.riding,
            ...{ x: p.x, y: p.y, z: p.z, id: p.spec.id, waits: p.waits, up: p.top.y },
            hits: paint.hits,
            spots: paint.spots,
          };
        }),
      others = (c) => c.ask(() => window.bench.together.inspect().others[0]);
    await check('the game with paint brings both into planes that wait in the sky', async () => {
      await a.ask(() => {
        window.bench.save.plane = 'jet';
      });
      await b.ask(() => {
        const { together } = window.bench;
        together.chosen.paint[0] = 5;
        together.start('paint');
      });
      await until('the question', () => a.ask(() => window.bench.asking), 5);
      assert.match(await a.ask(() => document.querySelector('.screen').textContent), /with paint\?.*5 hits wins/);
      await answer(a);
      await until('both sit in a plane', async () => (await plane(a)).riding && (await plane(b)).riding, 8);
      const before = await plane(a);
      await wait(0.8);
      const after = await plane(a);
      assert.deepEqual([before.id, (await plane(b)).id, after.waits], ['jet', 'stunt', true]);
      assert.ok(Math.hypot(before.x - after.x, before.y - after.y, before.z - after.z) < 0.5, 'it has left already');
      assert.ok(before.y > 120 && apart(before, await plane(b)) > 300);
    });
    await check('everybody sees the plane of the other one where it is, and which one it is', async () => {
      await until('go', async () => (await b.match()).phase === 'run', 9);
      for (const c of [a, b])
        await c.ask(() => {
          window.drive = { lift: 0, steer: 0 };
        });
      await wait(1);
      const [there, seen] = await Promise.all([plane(a), others(b)]);
      assert.equal(seen.ride, 'plane');
      assert.equal(await b.ask(() => window.bench.game.together.paintable[0].thing.children.length > 0), true);
      assert.ok(apart(there, seen) < 60, `${apart(there, seen).toFixed(0)} m`);
    });
    await check('whoever hits five times wins, both see the score, and the paint sticks on both screens', async () => {
      const money = await b.ask(() => window.bench.save.money);
      // One waits in the air like a balloon, and the other one comes from behind again and again.
      await a.ask(() => {
        window.hang = setInterval(() => {
          const p = window.bench.plane;
          Object.assign(p, { x: 0, y: 260, z: -400, speed: 40 });
          p.point(0);
        }, 15);
      });
      await b.ask(() => {
        window.drive = { lift: 0, steer: 0, fire: true };
        window.hunt = setInterval(() => {
          const p = window.bench.plane;
          if (p.z < -420 && p.z > -560) return;
          Object.assign(p, { x: 0, y: 259, z: -540, speed: 40 });
          p.point(0);
        }, 15);
      });
      await until('a hit', async () => (await plane(b)).hits > 0, 15);
      await until('blots on the own screen', async () => (await plane(a)).spots > 0, 3);
      await until('the first has won', async () => (await b.match())?.phase === 'over', 40);
      const { list } = await a.match(),
        me = await b.ask(() => window.bench.together.inspect().me);
      assert.deepEqual(list[0], [me, 5]);
      assert.equal(list[1][1], 0);
      await until('the prize', () => b.ask((m) => window.bench.save.money >= m + 15, money), 3);
      assert.ok(
        (await a.toasts()).some((t) => /has won/.test(t)),
        'the other one hears who has won',
      );
      // Two seconds between two hits that count
      assert.ok((await plane(a)).spots >= 5);
      const there = (await plane(a)).spots,
        here = await b.ask(
          () => window.bench.game.together.paintable[0].thing.children.filter((c) => c.name === 'blot').length,
        );
      assert.ok(Math.abs(there - here) <= 2, `${there} blots on one screen and ${here} on the other`);
      return `${(await plane(a)).spots} blots for 5 hits`;
    });
    await check('whoever washes the plane is clean for everybody, and can go on flying', async () => {
      for (const c of [a, b])
        await c.ask(() => {
          clearInterval(window.hang);
          clearInterval(window.hunt);
          window.drive = { lift: 0, steer: 0 };
        });
      const blots = () =>
        b.ask(() => {
          const { thing } = window.bench.game.together.paintable[0];
          return thing.children.filter((c) => c.name === 'blot').length;
        });
      assert.ok((await blots()) > 0);
      // The last blobs are still in the air.
      await wait(1.8);
      await a.ask(() => window.bench.game.player.paintwork.clean());
      await until('clean on the other screen', async () => (await blots()) === 0, 4);
      // Once more, while the other one has a menu open and sees nothing of it
      await b.ask(() => window.bench.pause());
      await a.ask(() => {
        const { paint } = window.bench.game;
        const splat = {
          kind: 'splat',
          who: window.bench.together.inspect().me,
          color: 1,
          at: [0, 2, 0, 0, 1, 0],
          counts: false,
        };
        window.bench.game.together.tell(splat);
        paint.seeSplat(splat, true, undefined, 'Bean');
      });
      await until('the blot', async () => (await blots()) === 1, 4);
      await a.ask(() => window.bench.game.player.paintwork.clean());
      await wait(0.8);
      await b.ask(() => window.bench.play());
      await until('clean after the menu', async () => (await blots()) === 0, 4);
      await until('the game is over', async () => !(await a.match()) && !(await b.match()), 12);
      assert.deepEqual([(await plane(a)).riding, (await plane(b)).waits], [true, false]);
    });
  },

  async care() {
    const [a, b] = await pair();
    await check('bumps from before the room opened are not told to anybody', async () => {
      const c = await computer('bean');
      await c.ask(() => window.bench.play());
      await c.ask(() => {
        for (const d of window.bench.traffic) d.touch({ x: d.x, y: d.y, z: d.z, vx: 0, vz: 0, r: 1 }).push(0, 0);
      });
      await joinRoom(c, (await a.view()).code);
      await wait(0.4);
      const dizzy = await a.ask(() => window.bench.traffic.filter((d) => d.dizzy > 0).length);
      await c.ask(() => window.bench.together.leave());
      await until('it has gone', async () => (await a.see()).others.length === 1);
      await c.page.context().close();
      assert.ok(dizzy < 3, `${dizzy} cars stand still`);
    });
    await check('stopping while the door is still closed really stops', async () => {
      const c = await computer('bean');
      await c.ask(
        (code) => {
          const { together } = window.bench;
          together.join(code);
          // Exactly when the wire is there and before anybody has answered.
          let pending;
          Object.defineProperty(together.lobby, 'pending', {
            get: () => pending,
            set: (room) => {
              pending = room;
              if (room)
                queueMicrotask(() => {
                  window.stopped = true;
                  together.leave();
                });
            },
          });
        },
        (await a.view()).code,
      );
      await until('the wire', () => c.ask(() => window.stopped));
      await wait(1);
      assert.equal((await c.view()).phase, 'alone');
      assert.equal((await a.see()).others.length, 1);
      await c.page.context().close();
    });
    await check('the referee changes the time of day in a menu while a friend drives', async () => {
      await a.ask(() => window.bench.pause());
      await a.ask(() => window.bench.together.setDay(23, false));
      await wait(0.6);
      const hours = await Promise.all([a, b].map((c) => c.ask(() => window.bench.hour)));
      assert.deepEqual(hours, [23, 23]);
    });
    await check(
      'the car of a computer that is stuck is a rock: no dents, and it does not shoot off afterwards',
      async () => {
        await a.ask(() => window.bench.play());
        await b.ask(() => window.bench.play());
        await stand(a, 'Cabbage Road', 140);
        await a.ask(() => window.bench.fix());
        await wait(2);
        await a.ask(() => {
          window.stuck = true;
        });
        await until('the break', async () => (await b.see()).others[0].paused);
        const before = await a.me();
        for (let i = 0; i < 4; i++) {
          await stand(b, 'Cabbage Road', 130, 14);
          await wait(0.9);
        }
        // The last one has bounced off and stands.
        await stand(b, 'Cabbage Road', 100);
        await wait(0.3);
        await a.ask(() => {
          window.stuck = false;
        });
        await wait(0.3);
        const after = await a.me();
        assert.ok(
          after.v < 1 && apart(before, after) < 1,
          `${after.v.toFixed(1)} m/s, ${apart(before, after).toFixed(1)} m`,
        );
        assert.equal(await a.ask(() => window.bench.damage), 0);
        assert.ok((await b.ask(() => window.bench.damage)) > 0, 'nobody has hit anything');
      },
    );
    await check('pins that a friend knocks over do not count here', async () => {
      const pins = () => Promise.all([a, b].map((c) => c.ask(() => window.bench.save.stats.pins)));
      const [mine, theirs] = await pins();
      await a.ask(() => {
        const [alley] = window.bench.layout.bowlingAlleys;
        window.bench.place(alley.x - 30, alley.z - 30, 0);
      });
      await b.ask(() => {
        const [alley] = window.bench.layout.bowlingAlleys;
        window.bench.place(alley.x, alley.z - 14, 0, 18);
      });
      await wait(2);
      const [now, others] = await pins();
      assert.ok(others > theirs, 'the friend has hit no pin');
      assert.equal(now, mine);
    });
    await check('a game that begins while the screen is dark brings the car there, and not the train', async () => {
      await b.ask(() => {
        const { x, z } = window.bench.railway.stations[1].ring;
        window.bench.place(x, z, 0);
      });
      await until('the dark screen', () => b.ask(() => window.bench.rescuing), 6);
      // Both have said yes a moment ago. A question would come behind the dark screen.
      await a.ask(() => window.bench.together.start('cops'));
      await until('it is asked', async () => (await b.match())?.phase === 'ask', 3);
      await b.ask(() => window.bench.together.reply(true));
      await until('the start', async () => (await b.match())?.phase === 'ready', 2);
      await wait(1.2);
      assert.equal((await a.see()).others.find((o) => o.id === 1).ride, '');
      assert.ok(apart(await a.me(), await b.me()) < 60, 'they are not at the start');
      await a.ask(() => window.bench.together.stop());
      await until('no game', async () => !(await b.match()));
    });
    await check('without the server on the internet the game goes on', async () => {
      cutOff();
      await wait(1.5);
      assert.deepEqual([(await a.view()).phase, (await b.view()).phase], ['open', 'open']);
      await stand(b, 'Cabbage Road', 200);
      await wait(0.5);
      const [seen, real] = await Promise.all([a.see(), b.me()]);
      assert.ok(apart(seen.others[0], real) < 1);
    });
  },

  /** Single moments that two real browsers hardly ever meet. One browser, and a friend who only pretends. */
  async menus() {
    const { ask, page } = await computer('bean');
    await page.mouse.click(5, 5);
    await ask(() => {
      const { bench } = window;
      bench.play();
      window.pause = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000));
      window.press = (text) =>
        [...document.querySelectorAll('.screen button')].find((b) => b.textContent.includes(text)).click();
      window.friend = bench.friend();
      window.friend.show({ x: 200, z: 200 });
      // It says where it is, as every computer does.
      setInterval(() => window.friend?.show({ x: 200, z: 200 }), 200);
      window.wish = (wish, more = {}) =>
        window.friend.say({ kind: 'wish', wish, course: '', rules: [], without: [], about: 0, ...more });
    });
    await wait(0.6);
    await check('whoever drives backwards while a menu opens stops, and does not go on backwards', async () => {
      const [before, after] = await ask(async () => {
        const { bench } = window;
        bench.place(-219.4, 0, 0);
        window.drive = { brake: 1 };
        await window.pause(2.5);
        const before = bench.car.speed;
        window.drive = {};
        bench.pause();
        await window.pause(2.5);
        return [before, bench.car.speed];
      });
      assert.ok(before < -1.5, `${before}`);
      assert.ok(Math.abs(after) < 0.5, `${after} m/s`);
    });
    await check('the engine is silent in the garage, and the horn is not', async () => {
      const levels = await ask(async () => {
        const { bench } = window;
        bench.play();
        await window.pause(0.5);
        const drives = bench.levels[1];
        bench.openGarage();
        await window.pause(0.8);
        return [drives, bench.levels[1], bench.audioState];
      });
      assert.ok(levels[0] > 0.1 && levels[1] < 0.01 && levels[2] === 'running', `${levels}`);
    });
    await check('a question replaces the map, and the key for the map does not close it', async () => {
      await ask(() => {
        window.bench.play();
        window.bench.openMap();
        window.wish('cops');
      });
      await until('the question', () => ask(() => window.bench.asking), 3);
      await wait(1);
      await page.keyboard.press('m');
      await wait(0.2);
      assert.ok(await ask(() => window.bench.asking), 'it is gone');
      await ask(() => window.press('Not now'));
      await wait(0.4);
      // Back in the menu from which it came, and not on the road
      assert.deepEqual(await ask(() => [window.bench.playing, !!document.querySelector('.screen')]), [false, true]);
    });
    await check('a question that comes on the title screen can be answered there', async () => {
      await ask(async () => {
        window.bench.showTitle();
        document.querySelector('#ui > div:not(.fade)').classList.add('hidden');
        await window.pause(0.5);
        window.wish('cops');
      });
      await until('the question', () => ask(() => window.bench.asking), 3);
      await wait(1);
      await ask(() => window.press('Yes, I play'));
      await until('the game', () => ask(() => window.bench.together.match.state?.phase === 'ready'), 3);
      await ask(() => window.bench.together.stop());
      await wait(0.4);
    });
    await check('a duel without anybody else says so, and its courses cannot be chosen', async () => {
      const seen = await ask(async () => {
        const { bench } = window,
          look = () => [
            [...document.querySelectorAll('.screen .cards.start button')].map((b) => b.disabled),
            [...document.querySelectorAll('.screen p:not(.hidden)')].some((p) => /Choose somebody/.test(p.textContent)),
          ];
        bench.pause();
        window.press('Play together');
        window.press('Play a game');
        window.press('Drift duel');
        const before = look();
        document.querySelector('.screen .who').click();
        const after = look();
        bench.play();
        return [before, after];
      });
      assert.deepEqual(seen, [
        [[false, false, false], false],
        [[true, true, true], true],
      ]);
    });
    await check('a question waits until the screens for the keys are closed', async () => {
      await ask(() => {
        window.bench.play();
        window.bench.pause();
        window.press('Controls');
        window.press('Change keys');
        window.wish('cops');
      });
      await wait(0.6);
      assert.equal(await ask(() => window.bench.asking), false);
      await ask(() => window.press('Back'));
      await until('the question', () => ask(() => window.bench.asking), 3);
      await ask(() => window.press('Not now'));
      await wait(0.4);
    });
    await check('nobody sends the extra police home from the menu', async () => {
      const offered = await ask(async () => {
        const { bench } = window;
        bench.play();
        bench.police.help(3, 0.01);
        await window.pause(0.5);
        bench.pause();
        const offered = document.querySelector('.screen').textContent.includes('Give up');
        bench.police.sendHome();
        return offered;
      });
      assert.equal(offered, false);
    });
    await check('water stops when the fire goes out behind a menu', async () => {
      const seen = await ask(async () => {
        const { bench } = window;
        bench.play();
        bench.startJob('fire');
        for (let i = 0; i < 12 && bench.job; i++) {
          const { x, z } = bench.job.stop.spot;
          bench.place(x, z, 0);
          bench.run(1, undefined, false);
          if (bench.hoseOn) bench.pause();
          bench.run(3, undefined, false);
          if (bench.job) bench.play();
        }
        return [!!bench.job, bench.hoseOn];
      });
      assert.deepEqual(seen, [false, false]);
    });
    await check('the sound stops with the world, whatever stops it', async () => {
      const states = await ask(async () => {
        const { bench } = window,
          states = {},
          // Quiet, and not switched off: that only comes after some minutes.
          heard = () => (bench.game.sound.out.gain.value > 0 ? 'heard' : 'quiet');
        bench.play();
        await window.pause(0.3);
        bench.pause();
        await window.pause(0.3);
        states.menu = heard();
        window.friend.leave();
        window.friend = undefined;
        await window.pause(0.8);
        states.alone = heard();
        return states;
      });
      assert.deepEqual(states, { menu: 'heard', alone: 'quiet' });
    });
    await check('the world of somebody who waits in the menu goes on when a friend comes', async () => {
      const awake = await ask(async () => {
        const { bench } = window;
        // The real clock: `run` would hide that nobody has woken it.
        window.stuck = true;
        bench.unfreeze();
        await window.pause(0.6);
        const before = bench.loopAwake;
        window.friend = bench.friend();
        window.friend.show({ x: 200, z: 200 });
        await window.pause(0.6);
        return [before, bench.loopAwake, bench.game.sound.out.gain.value > 0];
      });
      assert.deepEqual(awake, [false, true, true]);
    });
  },

  async moments() {
    const { ask } = await computer('bean');
    await ask(() => {
      const { bench } = window;
      bench.play();
      window.friend = bench.friend();
      window.hit = () => window.friend.say({ kind: 'hit', to: 0, vx: 8, vz: 0, nx: 1, nz: 0, speed: 12 });
      window.car = () => ({ damage: bench.damage, vx: bench.car.vx, vz: bench.car.vz });
    });
    await check('a hit counts behind every menu, but not on a computer that is stuck', async () => {
      const ways = ['pause', 'openMap', 'openGarage', 'blur'];
      const results = await ask(async (ways) => {
        const { bench } = window,
          results = [];
        for (const way of ways) {
          // Of two bumps at the same moment only one counts.
          await new Promise((done) => setTimeout(done, 400));
          bench.play();
          bench.place(-219.4, 0, 0);
          bench.fix();
          bench.run(2, undefined, false);
          if (way === 'blur') window.dispatchEvent(new Event('blur'));
          else bench[way]();
          const before = window.car();
          // No frame and no beat in between
          window.hit();
          results.push([way, JSON.stringify(before) === JSON.stringify(window.car())]);
        }
        return results;
      }, ways);
      assert.deepEqual(
        results,
        ways.map((way) => [way, false]),
      );
      const ignored = await ask(async () => {
        window.bench.play();
        window.bench.run(1, undefined, false);
        window.stuck = true;
        await new Promise((done) => setTimeout(done, 1200));
        const before = JSON.stringify(window.car());
        window.hit();
        const same = before === JSON.stringify(window.car());
        window.stuck = false;
        return same;
      });
      assert.ok(ignored, 'a stuck computer was hit');
      // The same hit while driving counts, also the first one after the break: the ignored one has started no pause.
      const after = await ask(() => {
        window.bench.play();
        window.bench.run(0.1, undefined, false);
        window.hit();
        return window.car();
      });
      assert.ok(after.damage > 0 && Math.abs(after.vx) > 1, JSON.stringify(after));
    });
    await check('a test drive waits behind a menu while friends are there, and nobody keeps a part', async () => {
      let longest = 0;
      /** In small parts, and the friend speaks after each: whoever is silent for 8 real seconds is gone, also for the checks after this one. */
      const pass = async (seconds) => {
        for (let t = 0; t < seconds; t += 10) {
          const begin = Date.now();
          await ask(
            (dt) => {
              window.friend.show({ x: 40, z: 0 });
              window.bench.run(dt, undefined, false);
            },
            Math.min(10, seconds - t),
          );
          longest = Math.max(longest, Date.now() - begin);
        }
      };
      const usual = await ask(() => {
        const { bench } = window,
          { power } = bench.game.player.spec;
        bench.play();
        bench.endJob();
        bench.game.testDrive({ engine: 'big' });
        return power;
      });
      const now = () => ask(() => [window.bench.game.player.trial !== undefined, window.bench.game.player.spec.power]);
      await pass(2);
      await ask(() => window.bench.pause());
      await pass(60);
      assert.equal((await now())[0], true);
      await ask(() => window.bench.play());
      await pass(46);
      assert.deepEqual(await now(), [false, usual]);
      await ask(() => window.bench.play());
      return `10 s of the game in at most ${longest / 1000} s`;
    });
    await check(
      'the selected tile stays selected when somebody comes in, so nobody closes the room by mistake',
      async () => {
        const wrong = await ask(async () => {
          const { bench } = window,
            pause = () => new Promise((done) => setTimeout(done, 250)),
            selected = () => document.querySelector('.screen .focus')?.textContent ?? 'nothing',
            tileOf = (name) => [...document.querySelectorAll('.tile')].find((t) => t.textContent.includes(name)),
            wrong = [];
          window.friend.show({ x: 40, z: 0 });
          bench.play();
          bench.pause();
          tileOf('Play together').click();
          for (const name of ['Drive around', 'Play a game', 'Close the room']) {
            tileOf(name).focus();
            tileOf(name).scrollIntoView({ block: 'nearest' });
            const look = (when) => {
              if (!selected().includes(name)) wrong.push(`${name} ${when}: ${selected()}`);
              // On a small screen the last tiles are further down. What one can press has to be in sight.
              const it = tileOf(name).getBoundingClientRect(),
                panel = document.querySelector('.screen .panel').getBoundingClientRect();
              if (it.top < panel.top - 1 || it.bottom > panel.bottom + 1)
                wrong.push(`${name} ${when}: out of sight, ${Math.round(it.top)} to ${Math.round(it.bottom)}`);
            };
            look('at first');
            const next = bench.friend();
            await pause();
            look('while somebody comes in');
            // It waits, so pressing it does nothing.
            if (name === 'Play a game') tileOf(name).click();
            look('after a press');
            next.show({ x: 50, z: 0 });
            await pause();
            look('when they are there');
            next.leave();
            await pause();
            look('when they have left');
          }
          bench.play();
          return wrong;
        });
        assert.deepEqual(wrong, []);
      },
    );
    await check('police with a broken message in between stay whole, and more of them can come', async () => {
      const seen = await ask(async () => {
        const { bench } = window,
          { x, z } = bench.car,
          row = (i) => [x + 5 * i, 0, z + 12, 0, 6, 0],
          say = (cars) => {
            const more = { howls: true, spikes: [], flyer: [] };
            window.friend.say({ kind: 'police', t: performance.now() / 1000, cars, ...more });
            bench.run(0.05, undefined, false);
          },
          squad = () =>
            [...bench.together.squads.cars].map((c) => [c.speed, c.mesh.root.position.x, c.mesh.root.rotation.y]);
        window.friend.show({ x, z: z + 60 });
        const pause = () => new Promise((done) => setTimeout(done, 20));
        say([row(0)]);
        await pause();
        say([[x]]);
        const broken = squad();
        await pause();
        say([row(0), row(1), row(2)]);
        return [broken, squad()];
      });
      const [broken, whole] = seen;
      assert.deepEqual([broken.length, whole.length], [1, 3]);
      assert.ok(seen.flat(2).every(Number.isFinite), JSON.stringify(seen));
    });
    await check('the train waits when the computer of its driver is stuck, and goes on with it', async () => {
      const [rolls, stuck, later, again] = await ask(async () => {
        const { bench } = window,
          pose = bench.train.pose,
          drive = (s) => window.friend.show({ x: 0, z: 0, ride: 'train', train: [s, 20, 1, 9] }),
          pause = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000)),
          at = () => [pose.s, pose.speed];
        bench.play();
        drive(300);
        bench.run(0.5, undefined, false);
        const rolls = [...at(), bench.freight.code];
        // Real time: nobody hears anything for longer than a second.
        await pause(1.3);
        bench.run(0.1, undefined, false);
        const stuck = at();
        bench.run(1, undefined, false);
        const later = at();
        drive(later[0]);
        bench.run(0.5, undefined, false);
        const again = at();
        window.friend.show({ x: 0, z: 60 });
        return [rolls, stuck, later, again];
      });
      assert.ok(rolls[0] > 305 && rolls[1] === 20, `${rolls}`);
      // Eggs and cactuses ride along on both computers.
      assert.equal(rolls[2], 9);
      assert.equal(stuck[1], 0);
      assert.deepEqual(later, stuck);
      assert.ok(again[0] > later[0] + 5, `${again}`);
    });
    await check('leaving a room changes nothing in the save but the time of day', async () => {
      const changed = await ask(() => {
        const { bench } = window,
          before = JSON.parse(JSON.stringify(bench.save));
        bench.together.leave();
        return Object.keys(before).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(bench.save[k]));
      });
      assert.ok(
        changed.every((k) => k === 'hour'),
        changed.join(' '),
      );
    });
    await check('friends who come and go leave no shapes behind on the graphics card', async () => {
      const counts = await ask(() => {
        const { bench } = window,
          counts = [];
        bench.play();
        // The city itself is shown and put away as one drives. Here nothing moves but the friends.
        bench.place(-219.4, 0, 0);
        // Somebody who walks or drives by has a face or a car that was not seen before.
        const { people, traffic, countryTraffic } = bench.game;
        for (const { group } of [people, traffic, countryTraffic]) group.visible = false;
        for (let i = 0; i < 26; i++) {
          const friend = bench.friend(),
            at = { x: bench.car.x, y: bench.car.y, z: bench.car.z + 14 };
          friend.show({ ...at, car: 'bean', damage: 1, vz: 9 });
          friend.say({
            kind: 'police',
            t: performance.now() / 1000,
            howls: true,
            cars: [[at.x + 4, at.y, at.z, 0, 0, 0]],
          });
          bench.run(0.1, undefined, true, 30);
          friend.show({ ...at, car: 'pickup' });
          bench.run(0.1, undefined, true, 30);
          friend.show({ ...at, y: at.y + 6, ride: 'plane' });
          bench.run(0.1, undefined, true, 30);
          bench.changeCar(i % 2 ? 'rocket' : 'bean');
          // In the middle of the flight
          bench.together.leave();
          bench.run(0.1, undefined, true, 30);
          if (i % 2) counts.push(bench.render.geometries);
        }
        for (const { group } of [people, traffic, countryTraffic]) group.visible = true;
        return counts;
      });
      // What friends leave behind adds up with each of them. Something of the city that comes into sight for the first time does so once.
      const late = counts.slice(-9),
        grown = late.filter((n, i) => i && n > late[i - 1]).length;
      assert.ok(grown <= 2, counts.join(' '));
      return `${late.at(-1)} shapes`;
    });
  },

  /** Frames while three friends drive around the car, compared with driving alone. One browser, the friends only pretend. */
  async speed() {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(server.url);
    await page.waitForFunction(() => window.bench && !document.querySelector('#loading'));
    await page.evaluate(() => window.bench.play());
    const measure = async (name) => {
      await wait(2);
      const frames = await page.evaluate(
        () =>
          new Promise((done) => {
            const t = [];
            let last = performance.now();
            const f = (now) => {
              t.push(now - last);
              last = now;
              if (t.length < 420) requestAnimationFrame(f);
              else done(t.slice(30).sort((a, b) => a - b));
            };
            requestAnimationFrame(f);
          }),
      );
      const at = (q) => frames[Math.floor(frames.length * q)];
      console.log(`        ${name}: middle ${at(0.5).toFixed(1)} ms, slowest 1% ${at(0.99).toFixed(1)} ms`);
      return at(0.5);
    };
    const alone = await measure('alone');
    await page.evaluate(() => {
      const { bench } = window,
        friends = ['pickup', 'rocket', 'monster'].map((car) => [car, bench.friend()]),
        start = performance.now();
      setInterval(() => {
        const t = (performance.now() - start) / 1000,
          { x, y, z } = bench.car;
        for (const [i, [car, friend]] of friends.entries()) {
          const a = t * 0.6 + i * 2.1,
            r = 14;
          friend.show({
            car,
            x: x + Math.cos(a) * r,
            y,
            z: z + Math.sin(a) * r,
            vx: -Math.sin(a) * r * 0.6,
            vz: Math.cos(a) * r * 0.6,
            yaw: Math.atan2(-Math.sin(a), Math.cos(a)),
            turn: -0.6,
            damage: 0.7,
          });
        }
      }, 16);
    });
    await check('three others in sight do not make the pictures come later', async () => {
      const together = await measure('with three others');
      assert.equal(await page.evaluate(() => window.bench.together.inspect().others.length), 3);
      assert.ok(together < alone * 1.15 + 0.5, `${together.toFixed(1)} ms instead of ${alone.toFixed(1)} ms`);
    });
  },

  async four() {
    const all = await Promise.all(['pickup', 'bean', 'bus', 'goat'].map(computer));
    for (const c of all) await c.ask(() => window.bench.play());
    const [referee, ...guests] = all;
    const code = await openRoom(referee);
    for (const g of guests) await joinRoom(g, code);
    await check('four see each other in the right places', async () => {
      await until('three others everywhere', async () =>
        (await Promise.all(all.map((c) => c.see()))).every(
          (s) => s.others.filter((o) => o.ride !== undefined).length === 3,
        ),
      );
      for (const [i, c] of all.entries()) await stand(c, 'Cabbage Road', 40 + i * 30);
      await wait(1);
      const real = await Promise.all(all.map((c) => c.me())),
        seen = await Promise.all(all.map((c) => c.see()));
      for (const s of seen)
        for (const o of s.others) assert.ok(apart(o, real[o.id]) < 0.5, `${o.name} is ${apart(o, real[o.id])} m off`);
    });
    await check('nobody else gets in', async () => {
      const fifth = await computer('taxi');
      await fifth.ask((code) => window.bench.together.join(code), code);
      await until('the message', async () => (await fifth.view()).trouble === 'full');
      assert.equal((await fifth.view()).phase, 'alone');
      await fifth.page.close();
    });
    await check(
      'three police cars against one robber: a short round, and everybody has a place of their own',
      async () => {
        await guests[2].ask(() => window.bench.together.start('cops'));
        for (const c of all) if (c !== guests[2]) await answer(c);
        await until('all know', async () => (await Promise.all(all.map((c) => c.match()))).every(Boolean));
        await wait(1.5);
        assert.equal((await referee.match()).total, 90);
        const real = await Promise.all(all.map((c) => c.me()));
        for (const [i, p] of real.entries())
          for (const q of real.slice(i + 1)) assert.ok(apart(p, q) > 3, `two are ${apart(p, q).toFixed(1)} m apart`);
      },
    );
    await check('a computer that is switched off is gone after a while, and the game goes on', async () => {
      await all[1].page.context().close();
      await until('three are left', async () => (await referee.see()).others.length === 2, 14);
      await until('the others know', async () => (await all[2].see()).others.length === 2);
      await until('it is out of the game', async () => (await referee.match()).players.length === 3, 2);
    });
  },
};
assert.ok(tests[part], `there is no part "${part}"`);
await tests[part]();
await check('no errors in the browsers', () => assert.deepEqual(errors, []));
await browser.close();
await server.close();
cutOff();
process.exit(failed.length ? 1 : 0);
