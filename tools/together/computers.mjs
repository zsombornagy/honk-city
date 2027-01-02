// What every part of `npm run together` needs: computers in a room, a server that introduces them, and patience.
import assert from 'node:assert/strict';
import { PeerServer } from 'peer';
import { chromium } from 'playwright';
import { DRAWS_WITH, serve, unpainted } from '../browser.mjs';

const [part] = process.argv.slice(2);
export const wait = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000));
export const failed = [];
export const check = async (name, test) => {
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
export const until = async (what, ask, seconds = 8) => {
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
export const cutOff = () => {
  introducer.close();
  for (const line of lines) line.destroy();
};
export const server = process.env.GAME_URL ? { url: process.env.GAME_URL, close: async () => {} } : await serve();
export const browser = await chromium.launch({
  args: DRAWS_WITH,
});
export const errors = [];

/** One computer. Time passes in it as on the clock, but nothing is drawn. */
export async function computer(car) {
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
export async function answer(c, plays = true) {
  await until('the question', () => c.ask(() => window.bench.asking), 5);
  await wait(1);
  if (!plays) await c.page.keyboard.press('ArrowRight');
  await wait(0.05);
  await c.page.keyboard.press('Enter');
  await until('the answer', async () => !(await c.ask(() => window.bench.asking)), 3);
}
export const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export async function openRoom(referee) {
  await referee.ask(() => window.bench.together.open());
  await until('a number for the room', async () => (await referee.view()).code);
  return (await referee.view()).code;
}
export async function joinRoom(guest, code) {
  await guest.ask((code) => window.bench.together.join(code), code);
  await until('the door opens', async () => (await guest.view()).phase === 'open');
}
/** Two computers that drive around in one room. */
export async function pair() {
  const [a, b] = await Promise.all([computer('pickup'), computer('bean')]);
  for (const c of [a, b]) await c.ask(() => window.bench.play());
  await joinRoom(b, await openRoom(a));
  await until('they see each other', async () => (await a.see()).others[0]?.name && (await b.see()).others[0]?.x);
  return [a, b];
}
/** On a road outside of the city, so many metres from its start. */
export const stand = (c, name, s, speed = 0) =>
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
/** At the end of a part. Returns whether everything went well. */
export async function closeAll() {
  await check('no errors in the browsers', () => assert.deepEqual(errors, []));
  await browser.close();
  await server.close();
  cutOff();
  return !failed.length;
}
