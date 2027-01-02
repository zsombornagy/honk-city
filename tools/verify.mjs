/**
 * Every browser test that asks what happens, several side by side, and one short table: npm run verify [-- events train]
 * They run on the processor and paint nothing, so this is quick and cannot freeze the graphics of a virtual machine. Photos, `calm` and `speed` are not among them,
 * because those look at the picture.
 */
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { serve } from './browser.mjs';

/** The longest ones first, so that none of them is left over at the end. */
const TOOLS = [
    'controls',
    'place',
    'playtest',
    'events',
    'island',
    'loading',
    'train',
    'plane',
    'surprises',
    'overlaps',
  ],
  /** Computers that talk to each other as fast as the clock goes: they need the processor for themselves. */
  ALONE = ['together'],
  /** At least one, or nothing would run and everything would look good. */
  AT_ONCE = Math.max(1, Math.floor(Number(process.env.AT_ONCE ?? 4)) || 1);
const wanted = process.argv.slice(2),
  unknown = wanted.filter((name) => ![...TOOLS, ...ALONE].includes(name));
if (unknown.length) {
  console.error(`There is no test called ${unknown.join(' or ')}. There are: ${[...TOOLS, ...ALONE].join(', ')}`);
  process.exit(1);
}
const chosen = (all) => all.filter((name) => !wanted.length || wanted.includes(name)),
  logs = `${tmpdir()}/honk-city-verify`,
  start = Date.now(),
  seconds = (from) => `${Math.round((Date.now() - from) / 1000)} s`,
  failed = [];
await mkdir(logs, { recursive: true });

async function run(name) {
  const begin = Date.now(),
    child = spawn(process.execPath, [`tools/${name}.mjs`], {
      env: { ...process.env, GRAPHICS: 'processor', GAME_URL: server.url },
    });
  let text = '';
  for (const s of [child.stdout, child.stderr])
    s.on('data', (d) => {
      text += d;
    });
  // Somebody who was stopped from outside has no code, and is not good either.
  const code = await new Promise((done) => child.on('close', (code, signal) => done(signal ?? code)));
  await writeFile(`${logs}/${name}.log`, text);
  console.log(
    `${code === 0 ? 'good ' : 'WRONG'}  ${name.padEnd(10)} ${seconds(begin)}${typeof code === 'string' ? ` (${code})` : ''}`,
  );
  if (code === 0) return;
  failed.push(name);
  // What one wants to know first, without opening the whole log
  const lines = text.split('\n').filter((l) => /WRONG|BAD|Error|went wrong/.test(l));
  for (const line of lines.slice(0, 8)) console.log(`       ${line.slice(0, 200)}`);
}
if (chosen(TOOLS).includes('loading')) {
  // It looks at the finished build, and that should be the one of today. In a process of its own: after a build Vite believes that everything is finished, and the server
  // below would hide the test bench.
  const code = await new Promise((done) =>
    spawn('npx', ['vite', 'build', '--logLevel', 'error'], { stdio: 'inherit' }).on('close', done),
  );
  if (code !== 0) process.exit(1);
}
// One server for all: several that start together would rebuild the same cache at the same time.
const server = await serve(),
  waiting = chosen(TOOLS);
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    while (waiting.length) await run(waiting.shift());
  }),
);
for (const name of chosen(ALONE)) await run(name);
await server.close();
console.log(
  `\n${failed.length ? `${failed.join(', ')} went wrong` : 'All good'} after ${seconds(start)}. Logs: ${logs}`,
);
process.exit(failed.length ? 1 : 0);
