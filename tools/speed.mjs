// Frames per second and loading time of the built game, driving through the middle of town.
import { chromium } from 'playwright';
import { preview } from 'vite';
const server = await preview({ preview: { port: 0 }, logLevel: 'error' });
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const start = Date.now();
await page.goto(server.resolvedUrls.local[0]);
await page.getByText('Drive!').waitFor();
const load = Date.now() - start;
await page.getByText('Drive!').click();
await page.keyboard.down('ArrowUp');
const frames = await page.evaluate(() => new Promise((done) => {
  const t = []; let last = performance.now();
  const f = (now) => { t.push(now - last); last = now; if (t.length < 600 && now < 60000) requestAnimationFrame(f); else done(t.slice(30).sort((a, b) => a - b)); };
  requestAnimationFrame(f);
}));
const at = (q) => frames[Math.floor(frames.length * q)].toFixed(1);
console.log(`load ${load} ms, frame: middle ${at(0.5)} ms, slowest 1% ${at(0.99)} ms, pixels ${await page.evaluate(() => { const c = document.querySelector('canvas'); return `${c.width}x${c.height}`; })}, errors ${errors.length}`);
await browser.close();
await server.close();
