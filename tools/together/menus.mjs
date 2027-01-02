import assert from 'node:assert/strict';
import { check, computer, until, wait } from './computers.mjs';

/** The menus for playing together. */
export default async function menus() {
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
}
