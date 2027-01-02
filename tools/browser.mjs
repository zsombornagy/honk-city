// Shared by the tools: a dev server, a headless browser and the game under manual control.
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { createServer } from 'vite';

/** Starts a dev server. It does not watch the files, so an edit during a test cannot reload the game. */
export async function serve() {
  const server = await createServer({
    server: { port: 0, hmr: false, watch: null, forwardConsole: false },
    logLevel: 'error',
  });
  await server.listen();
  return { url: server.resolvedUrls.local[0], close: () => server.close() };
}
/**
 * `GRAPHICS=processor` draws without the graphics card. Nothing can freeze then, but loading takes 40 seconds and a picture up to three, so it is for tools
 * that hardly draw, and not for photos or for measuring.
 */
export const CAREFUL = process.env.GRAPHICS === 'processor';
/**
 * Only one browser draws at a time, and only one tool runs at a time. Each browser draws the whole city, and in a virtual machine on a Mac the graphics
 * driver sometimes stops for good under that load: the screen freezes while everything else goes on. It happened with eight browsers, with two, and after
 * many minutes with one.
 */
const MOST_BROWSERS = CAREFUL ? 2 : 1;
/** Starts all of them, side by side only where the graphics card has nothing to do with it. */
export async function takeTurns(tasks) {
  const waiting = [...tasks];
  const worker = async () => {
    while (waiting.length) await waiting.shift()();
  };
  await Promise.all(Array.from({ length: MOST_BROWSERS }, worker));
}

/**
 * Runs parts of a tool in processes of their own, with one server for all of them: several servers that
 * start together would rebuild the same cache at the same time. Returns true when every part went well.
 */
export async function runParts(
  script,
  parts,
  { atOnce = MOST_BROWSERS, most = MOST_BROWSERS, args = (part) => [part] } = {},
) {
  // Whoever has started a server already shares it.
  const server = process.env.GAME_URL ? { url: process.env.GAME_URL, close: async () => {} } : await serve(),
    waiting = [...parts],
    codes = [];
  const worker = async () => {
    while (waiting.length) {
      const part = waiting.shift();
      const run = spawn(process.execPath, [script, ...args(part)], { env: { ...process.env, GAME_URL: server.url } });
      let text = '';
      for (const s of [run.stdout, run.stderr])
        s.on('data', (d) => {
          text += d;
        });
      codes.push(await new Promise((done) => run.on('close', done)));
      process.stdout.write(text);
    }
  };
  await Promise.all(Array.from({ length: Math.min(atOnce, most) }, worker));
  await server.close();
  return codes.length === parts.length && codes.every((code) => code === 0);
}

/** For `init`: nothing is saved, and chance is the same every time, a number that depends only on the time in the game. */
export function newGame() {
  localStorage.clear();
  Math.random = () => {
    const v = Math.sin(Math.round((window.bench?.time ?? 0) * 60 + 7) * 12.9898) * 43758.5453;
    return v - Math.floor(v);
  };
}

/**
 * For `init`: the dice fall the same way in every run, so a test that fails does so again. `DICE=7 npm run events` takes other ones: a good way to look for rare faults
 * when there is time, and not in the middle of a release.
 */
export const sameDice = `{
  let dice = ${Number(process.env.DICE ?? 1)} * 7919;
  Math.random = () => {
    dice = (dice + 0x6d2b79f5) | 0;
    let t = Math.imul(dice ^ (dice >>> 15), 1 | dice);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}`;
/**
 * In the page: everything happens as always, but nothing is painted. Painting is nine tenths of the time of a test on the processor, and most tests only ask what
 * has happened. Shaders, textures and the order of everything stay as they are, so a mistake in them is still noticed.
 */
export function paintNothing() {
  for (const name of [
    'drawElements',
    'drawElementsInstanced',
    'drawArrays',
    'drawArraysInstanced',
    'drawRangeElements',
  ]) {
    const paint = WebGL2RenderingContext.prototype[name];
    // A single check that looks at a picture sets `paints` for a while.
    WebGL2RenderingContext.prototype[name] = function (...a) {
      if (window.paints) paint.apply(this, a);
    };
  }
}
/** For tools that open pages themselves and do not look at the picture. */
export const unpainted = async (page) => CAREFUL && page.addInitScript(paintNothing);
/** So many times longer may loading take. */
export const PATIENCE = CAREFUL ? 4 : 1;
/** A page for a tool that only looks at words and buttons. The processor should not draw a large city behind them. */
export const PAGE = { viewport: { width: 1280, height: 720 }, deviceScaleFactor: CAREFUL ? 0.25 : 1 };
/** For every browser that a tool starts. Without the last two every one of them leaves a connection open in the graphics driver of a virtual Mac, for good. */
export const DRAWS_WITH = [
  ...(CAREFUL
    ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu']
    : ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader']),
  '--disable-accelerated-video-decode',
  '--disable-accelerated-video-encode',
];

/**
 * `sharp` is how many pixels of the picture are one of the page: 2 on most phones. The processor draws fewer of them, because most tools only look at what happens.
 * Whoever looks at the picture says so with `paints`, and how sharp it has to be.
 */
export async function open({
  width = 1280,
  height = 720,
  init,
  phone = false,
  sharp = CAREFUL ? 0.5 : 1,
  paints = !CAREFUL,
} = {}) {
  const server = process.env.GAME_URL ? { url: process.env.GAME_URL, close: async () => {} } : await serve();
  const browser = await chromium.launch({ args: DRAWS_WITH });
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: phone,
    isMobile: phone,
    deviceScaleFactor: sharp,
  });
  const page = await context.newPage();
  if (CAREFUL) page.setDefaultTimeout(240_000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript(() => {
    window.holdTime = true;
  });
  if (!paints) await page.addInitScript(paintNothing);
  // As a function, or as text that is already finished
  if (init) await page.addInitScript(typeof init === 'string' ? { content: init } : init);
  const close = async () => {
    await browser.close();
    await server.close();
  };
  try {
    await page.goto(server.url);
    await page.waitForFunction(() => window.bench && !document.querySelector('#loading'));
  } catch (e) {
    // Nobody else could close them any more.
    await close();
    throw new Error(`The game does not load: ${[e.message.split('\n')[0], ...errors].join(' | ')}`);
  }
  return {
    page,
    errors,
    close,
  };
}
