// Frames per second and loading time of the built game, driving through the middle of town: once from
// behind the car and once from inside, where the mirror draws the city a second time. With the name of a map file, there.
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';

const file = process.argv[2],
  name = file && JSON.parse(readFileSync(file, 'utf8')).name;
const server = await preview({ preview: { port: 0 }, logLevel: 'error' });
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const view of ['behind', 'inside']) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.addInitScript((view) => localStorage.setItem('honk-city', JSON.stringify({ view, version: 2 })), view);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  let start = Date.now();
  await page.goto(server.resolvedUrls.local[0]);
  await page.getByText('Drive!').waitFor();
  if (file) {
    await page.getByRole('button', { name: '🌍 Maps' }).click();
    await page.locator('input[type=file]').setInputFiles(file);
    await page.getByText(`${name} is here`).waitFor();
    await page.evaluate(() => {
      window.old = true;
    });
    start = Date.now();
    await page.locator('.task', { hasText: name }).getByRole('button', { name: 'Drive there' }).click();
    await page.waitForFunction(() => !window.old);
    await page.getByText('Drive!').waitFor();
  }
  const load = Date.now() - start;
  await page.getByText('Drive!').click();
  await page.keyboard.down('ArrowUp');
  const frames = await page.evaluate(
    () =>
      new Promise((done) => {
        const t = [];
        let last = performance.now();
        const f = (now) => {
          t.push(now - last);
          last = now;
          if (t.length < 420 && now < 60000) requestAnimationFrame(f);
          else done(t.slice(30).sort((a, b) => a - b));
        };
        requestAnimationFrame(f);
      }),
  );
  const at = (q) => frames[Math.floor(frames.length * q)].toFixed(1);
  console.log(
    `${view}: load ${load} ms, frame: middle ${at(0.5)} ms, slowest 1% ${at(0.99)} ms, pixels ${await page.evaluate(
      () => {
        const c = document.querySelector('canvas');
        return `${c.width}x${c.height}`;
      },
    )}, errors ${errors.length}`,
  );
  await page.close();
}
await browser.close();
await server.close();
