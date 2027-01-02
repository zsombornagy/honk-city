import assert from 'node:assert/strict';
import { apart, check, computer, joinRoom, stand, until, wait } from './computers.mjs';

/** Into a room and out of it, and seeing each other. */
export default async function meet() {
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
    const [p, q, one, two] = await Promise.all([a.me(), b.me(), a.ask(() => bench.damage), b.ask(() => bench.damage)]);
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
}
