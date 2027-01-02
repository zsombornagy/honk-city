import assert from 'node:assert/strict';
import { browser, check, errors, server, wait } from './computers.mjs';

/** Frames while three friends drive around the car, compared with driving alone. One browser, the friends only pretend. */
export default async function speed() {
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
}
