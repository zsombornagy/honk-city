import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GOALS } from '../src/rules/goals';
import { JOBS, RACES } from '../src/rules/jobs';
import { CAR_SPECS } from '../src/vehicles/catalog';
import { PLANES } from '../src/vehicles/planes';

/** Documents that name things which are gone are worse than none. */
const ROOT = resolve(import.meta.dirname, '..');
const DOCS = [
  'README.md',
  'CLAUDE.md',
  ...readdirSync(join(ROOT, 'docs'))
    .filter((f) => f.endsWith('.md'))
    .map((f) => `docs/${f}`),
];
const FOLDERS = ['src', 'tools'].flatMap((folder) =>
  readdirSync(join(ROOT, folder), { recursive: true, encoding: 'utf8' }).map((f) => `${folder}/${f}`),
);
const { scripts } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
/** Every word in the code, also in the tools and tests that documents speak of. */
const CODE = new Set(
  ['src', 'tests', 'tools']
    .flatMap((folder) =>
      readdirSync(join(ROOT, folder), { recursive: true, encoding: 'utf8' })
        .filter((f) => /\.(ts|mjs)$/.test(f) && f !== 'docs.test.ts')
        .map((f) => readFileSync(join(ROOT, folder, f), 'utf8')),
    )
    .join('\n')
    .match(/[A-Za-z_$][\w$]*/g),
);
/** Documents about what is there. The lists of ideas and the albums speak of other things as well. */
const TODAY = DOCS.filter((d) => !/todo|plans|photos|screens/.test(d));
/** Examples of names in a text about names. */
const EXAMPLES = ['onSomething', 'solidManager'];
/** What GitHub makes of a heading. */
const anchor = (heading: string) =>
  heading
    .toLowerCase()
    .replace(/[^\p{L}\p{N} -]/gu, '')
    .trim()
    .replaceAll(' ', '-');

describe.each(DOCS)('%s', (doc) => {
  const text = readFileSync(join(ROOT, doc), 'utf8');

  it('only names files that exist', () => {
    const names = [...text.matchAll(/`([\w./-]+(?:\.(?:ts|mjs|json|html|css)|\/))`/g)].map((m) => m[1]);
    const known = (name: string) =>
      existsSync(join(ROOT, name)) ||
      [...FOLDERS, ...readdirSync(join(ROOT, 'tests')), ...readdirSync(join(ROOT, 'tools'))].some(
        (f) => f === name || f.endsWith(`/${name.replace(/\/$/, '')}`),
      ) ||
      // Git ignores them, so they are not in a fresh checkout.
      ['dist/', 'maps/'].includes(name);
    expect(names.filter((name) => !known(name))).toEqual([]);
  });
  it('only draws files in its charts that exist', () => {
    const charts = [...text.matchAll(/```mermaid\n([\s\S]*?)```/g)].map((m) => m[1]).join('\n'),
      names = [...charts.matchAll(/[\w/]+\.(?:ts|mjs|html)\b/g)].map((m) => m[0]);
    expect(names.filter((name) => ![...FOLDERS, 'index.html'].some((f) => `/${f}`.endsWith(`/${name}`)))).toEqual([]);
  });
  it('only mentions folders of the code that exist', () => {
    const names = [...text.matchAll(/`(src\/[\w/]+)`/g)].map((m) => m[1]);
    expect(names.filter((name) => !existsSync(join(ROOT, name)))).toEqual([]);
  });
  it('only links to places that exist', () => {
    const wrong = [...text.matchAll(/\]\((?!https?:)([^)#]*)(?:#([^)]+))?\)/g)].filter(([, file, part]) => {
      const target = file ? join(ROOT, dirname(doc), file) : join(ROOT, doc);
      if (!existsSync(target)) return true;
      if (!part) return false;
      return ![...readFileSync(target, 'utf8').matchAll(/^#+ (.+)$/gm)].some((m) => anchor(m[1]) === part);
    });
    expect(wrong.map((m) => m[0])).toEqual([]);
  });
  it('only shows pictures that exist', () => {
    const wrong = [...text.matchAll(/(?:src|href)="(?!https?:)([^"#]+)"/g)].map((m) => m[1]);
    expect(wrong.filter((file) => !existsSync(join(ROOT, dirname(doc), file)))).toEqual([]);
  });
  it('only uses commands that exist', () => {
    const names = [...text.matchAll(/npm run (?:-s )?([\w-]+)/g)].map((m) => m[1]);
    expect(names.filter((name) => !scripts[name])).toEqual([]);
  });
});

describe.each(TODAY)('%s today', (doc) => {
  const text = readFileSync(join(ROOT, doc), 'utf8').replace(/```[\s\S]*?```/g, '');

  it('only speaks of names that are in the code', () => {
    const names = [...text.matchAll(/`([\w$.]+)(?:\([^`]*\))?`/g)]
      .filter((m) => !/\.(ts|mjs|json|md)$/.test(m[1]))
      .flatMap((m) => m[1].split('.'))
      // Only what can be nothing but a name: twoWords or LOUD_ONES.
      .filter((w) => /[a-z][A-Z]|^[A-Z][A-Z_]{3,}$/.test(w));
    expect(names.filter((w) => !CODE.has(w) && !EXAMPLES.includes(w))).toEqual([]);
  });
});

describe('numbers', () => {
  const WORDS = [
    'no',
    'one',
    'two',
    'three',
    'four',
    'five',
    'six',
    'seven',
    'eight',
    'nine',
    'ten',
    'eleven',
    'twelve',
  ];
  const races = RACES.length,
    jobs = JOBS.filter((j) => !j.course).length;
  it.each<[string, RegExp, number]>([
    ['README.md', /(\w+) jobs, from/, jobs],
    ['README.md', /(\w+) cars with a tuning shop/, CAR_SPECS.length],
    ['README.md', /(\w+) planes with/, PLANES.length],
    ['docs/playing.md', /(\w+) jobs start/, jobs],
    ['docs/playing.md', /(\w+) races with medals/, races],
    ['docs/playing.md', /(\w+) goals/, GOALS.length],
    ['docs/rules.md', /(\w+) cars cost/, CAR_SPECS.length],
    ['docs/rules.md', /to (\w+) coins, and one job/, Math.max(...CAR_SPECS.map((c) => c.price))],
  ])('in %s: %s', (doc, sentence, many) => {
    const word = readFileSync(join(ROOT, doc), 'utf8').match(sentence)?.[1].toLowerCase();
    expect([String(many), WORDS[many]]).toContain(word);
  });
});

describe('nothing is forgotten', () => {
  const read = (doc: string) => readFileSync(join(ROOT, doc), 'utf8');

  it('has a line for every source file in the map of the code', () => {
    const sections = read('docs/code-map.md').split(/^## /m).slice(1);
    const map = sections.flatMap((section) => {
      const folder = section.match(/^`(src[\w/]*)`/)?.[1];
      return [...section.matchAll(/^\| `([\w.]+)` \| \S/gm)].map((m) => `${folder}/${m[1]}`);
    });
    const files = FOLDERS.filter((f) => /^src.*\.(ts|css)$/.test(f) && !f.endsWith('.d.ts'));
    expect(map.sort()).toEqual(files.sort());
  });
  it('tells what every tool is for', () => {
    const text = read('docs/tools.md'),
      commands = Object.entries<string>(scripts).filter(([, command]) => command.includes('tools/')),
      files = readdirSync(join(ROOT, 'tools')).filter((f) => f.endsWith('.mjs')),
      hasCommand = (file: string) => commands.some(([, command]) => command.endsWith(`tools/${file}`));
    expect(commands.filter(([name]) => !new RegExp(`npm run ${name}\\b`).test(text)).map(([name]) => name)).toEqual([]);
    expect(files.filter((file) => !hasCommand(file) && !text.includes(file))).toEqual([]);
  });
  it('tells what every test watches', () => {
    const text = read('docs/testing.md');
    const tests = readdirSync(join(ROOT, 'tests')).filter((f) => /\.test\.(ts|mjs)$/.test(f));
    expect(tests.filter((f) => !text.includes(`| \`${f}\``) && !text.includes(`, \`${f}\``))).toEqual([]);
  });
  it('lists every document', () => {
    const text = read('docs/README.md');
    expect(
      DOCS.filter((d) => d.startsWith('docs/') && d !== 'docs/README.md' && !text.includes(`(${d.slice(5)})`)),
    ).toEqual([]);
  });
});
