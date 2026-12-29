import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Documents that name things which are gone are worse than none. */
const ROOT = resolve(import.meta.dirname, '..');
const DOCS = [
  'README.md',
  'CLAUDE.md',
  ...readdirSync(join(ROOT, 'docs'))
    .filter((f) => f.endsWith('.md'))
    .map((f) => `docs/${f}`),
];
const FOLDERS = readdirSync(join(ROOT, 'src'), { recursive: true, encoding: 'utf8' }).map((f) => `src/${f}`);
const { scripts } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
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
      name === 'dist/';
    expect(names.filter((name) => !known(name))).toEqual([]);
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
  it('only uses commands that exist', () => {
    const names = [...text.matchAll(/npm run (?:-s )?([\w-]+)/g)].map((m) => m[1]);
    expect(names.filter((name) => !scripts[name])).toEqual([]);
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
    const files = FOLDERS.filter((f) => /\.(ts|css)$/.test(f) && !f.endsWith('.d.ts'));
    expect(map.sort()).toEqual(files.sort());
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
