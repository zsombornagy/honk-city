import assert from 'node:assert/strict';
import { check, computer } from './computers.mjs';

/** Single moments that two real browsers hardly ever meet. One browser, and a friend who only pretends. */
export default async function moments() {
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
      bench.game.menus.testDrive({ engine: 'big' });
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
}
