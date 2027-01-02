/**
 * A look at the game in a second and not in a minute: the game stays open, and whoever wants to see something only asks for a picture.
 *   node tools/studio.mjs look script.js out.png    runs the script in the game (`bench` is there), and takes a picture
 *   node tools/studio.mjs stop
 * The first look opens the studio. It loads the game again when the code has changed, or with `fresh` at the end for a new game. After half an hour without a visitor it closes by
 * itself. Only for looking while one works: the albums and the tests begin with a new game every time.
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const [what, script, out, ...more] = process.argv.slice(2),
  /** Each folder with a copy of the game has a studio of its own. */
  DOOR = join(tmpdir(), `honk-city-studio-${createHash('sha256').update(process.cwd()).digest('hex').slice(0, 16)}`),
  CLOSES = 30 * 60_000;

if (what === 'open') await openStudio();
else if (what === 'stop') console.log((await ask({ stop: true })) ?? 'It was closed.');
else if (what === 'look' && script && out) {
  const order = { script: readFileSync(script, 'utf8'), out: resolve(out), fresh: more.includes('fresh') };
  let answer = await ask(order);
  if (!answer) {
    spawn(process.execPath, [process.argv[1], 'open'], {
      detached: true,
      stdio: 'ignore',
      env: { ...process.env, GRAPHICS: 'processor' },
    }).unref();
    for (let i = 0; i < 300 && !answer; i++) {
      await new Promise((done) => setTimeout(done, 200));
      answer = await ask(order);
    }
  }
  console.log(answer ?? 'The studio does not open.');
  if (!answer || /^WRONG/.test(answer)) process.exit(1);
} else console.error('node tools/studio.mjs look script.js out.png [fresh]   or   stop');

/** Nothing when nobody is there. */
async function ask(order) {
  try {
    const answer = await fetch(readFileSync(DOOR, 'utf8'), { method: 'POST', body: JSON.stringify(order) });
    return await answer.text();
  } catch {
    return undefined;
  }
}

async function openStudio() {
  const { newGame, open } = await import('./browser.mjs'),
    newest = () =>
      Math.max(
        ...readdirSync('src', { recursive: true, withFileTypes: true })
          .filter((f) => f.isFile())
          .map((f) => statSync(join(f.parentPath, f.name)).mtimeMs),
      );
  let loaded = newest();
  const enter = async () => {
    const game = await open({ width: 1000, height: 560, sharp: 0.8, paints: false, init: newGame });
    // Far trees and the shops are photographed while loading, and then nothing was painted.
    await game.page.evaluate(() => {
      window.paints = true;
      window.bench.paintOnce();
      window.paints = false;
    });
    return game;
  };
  let game = await enter();
  const look = async ({ script, out, fresh }) => {
    const begin = Date.now(),
      now = newest(),
      again = fresh || now > loaded;
    if (again || !game) {
      // The server does not watch the files, so with new code there has to be a new one.
      await game?.close();
      game = undefined;
      game = await enter();
      loaded = now;
    }
    const { page, errors } = game;
    const loading = Date.now() - begin;
    const seconds = (ms) => (ms / 1000).toFixed(1);
    let said;
    try {
      said = await page.evaluate(async (script) => {
        window.paints = true;
        try {
          return JSON.stringify(await new (async () => {}).constructor(script)());
        } finally {
          window.bench.draw();
        }
      }, script);
      await page.screenshot({ path: out });
    } catch (e) {
      errors.push(e.message.split('\n')[0]);
    } finally {
      await page.evaluate(() => {
        window.paints = false;
      });
    }
    // Also those from loading, and each belongs to one look only
    const wrong = errors.splice(0),
      time = `${seconds(Date.now() - begin)} s${again ? `, ${seconds(loading)} s of it to load the new code` : ''}`;
    return wrong.length ? `WRONG ${wrong.join('\nWRONG ')}\n${time}` : `${said ?? ''}\n${time}`;
  };
  let waiting = Promise.resolve(),
    clock;
  const leave = async () => {
    rmSync(DOOR, { force: true });
    await game?.close();
    process.exit(0);
  };
  const server = createServer((request, response) => {
    clearTimeout(clock);
    clock = setTimeout(leave, CLOSES);
    let text = '';
    request.on('data', (d) => {
      text += d;
    });
    request.on('end', () => {
      const order = JSON.parse(text);
      if (order.stop) {
        response.end('Closed.');
        setTimeout(leave, 100);
        return;
      }
      // One after the other: there is only one game.
      waiting = waiting
        .then(() => look(order))
        .catch((e) => `WRONG ${e.message.split('\n')[0]}`)
        .then((answer) => response.end(answer));
    });
  });
  server.listen(0, '127.0.0.1', () => writeFileSync(DOOR, `http://127.0.0.1:${server.address().port}`));
  clock = setTimeout(leave, CLOSES);
}
