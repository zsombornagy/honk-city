// Watches the loading screen of the built game over a slow connection: node tools/loading.mjs [folder]
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { preview } from 'vite';

const out = process.argv[2];
const server = await preview({ preview: { port: 0 }, logLevel: 'error' }),
  url = server.resolvedUrls.local[0];
const watch = () => {
  window.seen = [];
  const look = () => {
    const e = document.querySelector('#loading');
    if (e) {
      const v = Number(e.getAttribute('aria-valuenow'));
      if (window.seen.at(-1)?.[0] !== v)
        window.seen.push([v, Math.round(performance.now()), e.querySelector('p')?.textContent]);
    }
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
};
const run = async (name, { noWebgl = false, slow = false } = {}) => {
  const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.addInitScript(watch);
  if (noWebgl)
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...a) {
        return kind.startsWith('webgl') ? null : get.call(this, kind, ...a);
      };
    });
  if (slow) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 150,
      downloadThroughput: 90_000,
      uploadThroughput: 90_000,
    });
  }
  await page.goto(url, { waitUntil: 'commit' });
  if (slow) {
    await page.locator('#loading h1').waitFor();
    await page.waitForTimeout(300);
    if (out) await page.screenshot({ path: `${out}/load-early.png` });
  }
  if (noWebgl) {
    await page.getByText('cannot draw 3D').waitFor({ timeout: 30000 });
    if (out) await page.screenshot({ path: `${out}/load-failed.png` });
  } else {
    if (slow && out) {
      await page.waitForFunction(
        () => Number(document.querySelector('#loading')?.getAttribute('aria-valuenow')) >= 60,
        null,
        { polling: 'raf' },
      );
      await page.screenshot({ path: `${out}/load-middle.png` });
    }
    await page.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 40000 });
    await page.getByText('Drive!').click();
    const seen = await page.evaluate(() => window.seen),
      gaps = seen.slice(1).map((s, i) => s[1] - seen[i][1]);
    assert(seen.length >= 8, 'the car moves in many steps');
    assert(
      seen.every((s, i) => i === 0 || s[0] > seen[i - 1][0]),
      'and never backwards',
    );
    console.log(
      name,
      `first seen ${seen[0][1]} ms, done ${seen.at(-1)[1]} ms, ${seen.length} steps, longest pause ${Math.max(...gaps)} ms at ${seen[gaps.indexOf(Math.max(...gaps))][2]}`,
    );
  }
  await browser.close();
};
// The timing run goes alone, the other two may share the computer.
await run('fast');
await Promise.all([run('slow connection', { slow: true }), run('no 3D', { noWebgl: true })]);
console.log('Loading screen good');
await server.close();
