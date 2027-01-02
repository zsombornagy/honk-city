// Publishes the version that is on this branch: npm run release [-- events train]
// Everything is checked once more, then it goes into `main`, and what is online is looked at before the version gets its tag. The names are the browser tests that fit the
// last changes; without any, all of them run. `npm run release -- dry` stops before anything leaves this computer.
// What no script can do comes before: a code review of the whole change. docs/working.md tells the rest.
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { RELEASES } from '../src/rules/releases.ts';

const SITE = 'https://zsombornagy.github.io/honk-city',
  /** They may be newer in the folder of `main` than in the new version: somebody follows them there while the work goes on. */
  LIVE = ['docs/todo.md', 'docs/plans.md'];
const wanted = process.argv.slice(2),
  dry = wanted.includes('dry'),
  tests = wanted.filter((name) => name !== 'dry');
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 2 ** 30 }).trim(),
  stop = (why) => {
    console.error(`STOP: ${why}`);
    process.exit(1);
  },
  run = (command, ...args) => {
    if (spawnSync(command, args, { stdio: 'inherit' }).status !== 0) stop(`${command} ${args.join(' ')}`);
  };
const [{ version, title }] = RELEASES,
  tag = `v${version}`;

if (git('status', '--porcelain')) stop('something here is not committed');
git('fetch', '-q', '--tags', 'origin');
if (git('tag', '-l', tag)) stop(`${tag} is online already`);
if (spawnSync('git', ['merge-base', '--is-ancestor', 'origin/main', 'HEAD']).status !== 0)
  stop('main has something that is not in here: merge it first');
lookForPrivateWords();
// What is tested now is what goes online, whatever somebody does here meanwhile.
const commit = git('rev-parse', 'HEAD');
run('npm', 'run', '-s', 'check');
run('npm', 'test');
run('npm', 'run', '-s', 'build');
run('npm', 'run', '-s', 'verify', '--', ...tests);
if (dry) {
  console.log(`${tag} "${title}" is ready.`);
  process.exit(0);
}
if (git('rev-parse', 'HEAD') !== commit || git('status', '--porcelain'))
  stop('something has changed here while the tests were running');
git('push', 'origin', `${commit}:refs/heads/main`);
console.log(`${tag} is on its way.`);
followMain();
await online();
git('tag', tag, commit);
git('push', 'origin', tag);
console.log(`${tag} "${title}" is online.`);

/**
 * Names and places that must not get into the repository. The list itself is private too, so it lies inside of `.git`, where nothing can ever be committed: one regular
 * expression in each line. Without the list nobody would notice that nothing was looked for.
 */
function lookForPrivateWords() {
  const list = resolve(git('rev-parse', '--git-common-dir'), 'private-words.txt');
  if (!existsSync(list)) stop(`there is no ${list}. Write one private word in each line, or leave it empty`);
  const words = readFileSync(list, 'utf8').split('\n').filter(Boolean);
  if (!words.length) return;
  const any = new RegExp(words.join('|'), 'iu'),
    found = git('log', '-p', 'origin/main..HEAD', '--', '.', ':!package-lock.json')
      .split('\n')
      .filter((line) => any.test(line));
  if (found.length) stop(`${found.length} lines with private words, the first one: ${found[0].slice(0, 120)}`);
}

/** The folder in which `main` is open, if there is one, gets the new version as well. */
function followMain() {
  if (spawnSync('git', ['merge-base', '--is-ancestor', 'main', commit]).status !== 0)
    return console.log('The branch main here has something of its own: bring it up to date by hand.');
  const folder = git('worktree', 'list', '--porcelain')
    .split('\n\n')
    .find((w) => w.includes('\nbranch refs/heads/main'))
    ?.match(/^worktree (.+)/)[1];
  if (!folder) return void git('branch', '-f', 'main', commit);
  const there = (...args) => git('-C', folder, ...args),
    changed = there('diff', '--name-only', 'HEAD').split('\n').filter(Boolean),
    live = changed.filter((file) => LIVE.includes(file));
  if (live.length < changed.length)
    return console.log(`In ${folder} something else has changed: merge main there by hand.`);
  const safe = mkdtempSync(join(tmpdir(), 'honk-city-live-'));
  for (const [i, file] of live.entries()) copyFileSync(join(folder, file), join(safe, String(i)));
  if (live.length) there('checkout', '-q', '--', ...live);
  // For example because of a new file with the same name that nobody has committed there. The version is online all the same, and the notes have to come back in any case.
  const merged = spawnSync('git', ['-C', folder, 'merge', '-q', '--ff-only', commit], { stdio: 'inherit' });
  for (const [i, file] of live.entries()) copyFileSync(join(safe, String(i)), join(folder, file));
  if (merged.status !== 0) console.log(`${folder} could not follow: merge main there by hand.`);
}

/** Waits until the news of this version can be read in what players get: twenty minutes at most. */
async function online() {
  const read = (path) =>
    fetch(`${SITE}/${path}`).then(
      (answer) => (answer.ok ? answer.text() : ''),
      () => '',
    );
  for (let i = 0; i < 120; i++) {
    const page = await read(`?t=${Date.now()}`),
      [main] = page.match(/assets\/index-[\w-]+\.js/) ?? [],
      [start] = (main && (await read(main)).match(/start-[\w-]+\.js/)) || [];
    if (start && (await read(`assets/${start}`)).includes(title)) return;
    await new Promise((done) => setTimeout(done, 10_000));
  }
  stop(
    `${tag} is pushed, but not online after 20 minutes. Look at GitHub Actions; the old version is still there. Tag it by hand later`,
  );
}
