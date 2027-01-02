// Watches the loading screen of the built game over a slow connection: node tools/loading.mjs [folder]
// `npm run loading -- times` only measures, and prints the table of docs/loading.md.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { preview } from 'vite';
import { DRAWS_WITH, PAGE, PATIENCE, takeTurns, unpainted } from './browser.mjs';

const out = process.argv[2];
const server = await preview({ preview: { port: 0 }, logLevel: 'error' }),
  url = server.resolvedUrls.local[0];
if (out === 'times') {
  const visits = [];
  // Three times from the beginning, and the middle one counts: now and then the computer does something else meanwhile.
  for (let i = 0; i < 3; i++) {
    const browser = await chromium.launch({ args: DRAWS_WITH }),
      page = await browser.newPage(PAGE);
    await unpainted(page);
    await page.goto(url);
    await page.getByText('Drive!').waitFor({ timeout: 40000 * PATIENCE });
    visits.push(
      await page
        .locator('.title .timings tr')
        .evaluateAll((rows) => rows.map((r) => [...r.children].map((c) => c.textContent))),
    );
    await browser.close();
  }
  await server.close();
  console.log('| What | Seconds |\n|---|---|');
  for (const [i, [name]] of visits[0].entries())
    console.log(
      `| ${name} | ${visits
        .map((v) => Number.parseFloat(v[i][1]))
        .sort((a, b) => a - b)[1]
        .toFixed(2)} |`,
    );
  process.exit(0);
}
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
  const browser = await chromium.launch({ args: DRAWS_WITH });
  const page = await browser.newPage(PAGE);
  if (!out) await unpainted(page);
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
    await page.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 40000 * PATIENCE });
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
await takeTurns([() => run('slow connection', { slow: true }), () => run('no 3D', { noWebgl: true })]);
/** Files that get lost on the way: the page has to say so, and one click has to help. */
const lost = async (name, pattern, says) => {
  const browser = await chromium.launch({ args: DRAWS_WITH });
  const page = await browser.newPage(PAGE);
  if (!out) await unpainted(page);
  await page.route(pattern, (route) => route.abort());
  await page.goto(url, { waitUntil: 'commit' });
  await page.getByText(says).waitFor({ timeout: 10000 });
  await page.unroute(pattern);
  await page.getByRole('button', { name: 'Try again' }).click();
  await page.getByText('Drive!').waitFor({ timeout: 40000 * PATIENCE });
  await page.locator('#loading').waitFor({ state: 'detached', timeout: 40000 * PATIENCE });
  console.log(name, 'is told, and trying again helps');
  await browser.close();
};
await takeTurns([
  () => lost('a lost first script', '**/assets/index-*.js', 'The game did not arrive'),
  () => lost('a lost second script', '**/assets/start-*.js', 'A part of the game did not arrive'),
]);
/** A file that neither comes nor fails. The clock of the page runs faster here. */
{
  const browser = await chromium.launch({ args: DRAWS_WITH });
  const page = await browser.newPage(PAGE);
  if (!out) await unpainted(page);
  await page.clock.install();
  await page.route('**/assets/index-*.js', () => {});
  await page.goto(url, { waitUntil: 'commit' });
  await page.locator('#loading button').waitFor({ state: 'attached' });
  assert(!(await page.locator('#loading button').isVisible()), 'nobody is told too early');
  await page.clock.runFor(26000);
  await page.getByText('This takes long').waitFor({ timeout: 5000 });
  assert(await page.locator('#loading button').isVisible());
  console.log('a script that never comes is told as well');
  await browser.close();
}
console.log('Loading screen good');
await server.close();
