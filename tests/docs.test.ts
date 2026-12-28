import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Documents that name things which are gone are worse than none. */
const ROOT = resolve(import.meta.dirname, '..');
const DOCS = [
  'README.md',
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
