import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/** From the bottom to the top: a folder may only use the folders before it. docs/architecture.md says why. */
const LAYERS = [
  'core',
  'link',
  'graphics',
  'audio',
  'input',
  'vehicles',
  'world',
  'effects',
  'rules',
  'ui',
  'game',
  'dev',
];
/** These must also work without a screen, so that the rules can be tested in a moment. */
const WITHOUT_GRAPHICS = ['core', 'link', 'input', 'rules', 'world/plan'];

const SRC = resolve(import.meta.dirname, '../src');
const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'));
const imports = files.flatMap((file) => {
  const text = readFileSync(join(SRC, file), 'utf8');
  return [...text.matchAll(/(import|export)\s+(type\s+)?[^;]*?from\s+'([^']+)'/g)].map((m) => ({
    file,
    typeOnly: !!m[2],
    from: m[3],
  }));
});
const inside = (i: { file: string; from: string }) => relative(SRC, resolve(SRC, dirname(i.file), i.from));

describe('the layers of the code', () => {
  it('knows every folder', () => {
    const folders = new Set(files.filter((f) => f.includes('/')).map((f) => f.split('/')[0]));
    expect([...folders].filter((f) => !LAYERS.includes(f))).toEqual([]);
  });
  it('only uses what is below', () => {
    const wrong = imports
      .filter((i) => i.from.startsWith('.') && i.file.includes('/'))
      .filter((i) => LAYERS.indexOf(inside(i).split('/')[0]) > LAYERS.indexOf(i.file.split('/')[0]));
    expect(wrong.map((i) => `${i.file} uses ${inside(i)}`)).toEqual([]);
  });
  it('has no circles between files', () => {
    const graph = new Map<string, string[]>();
    for (const i of imports.filter((i) => i.from.startsWith('.') && !i.typeOnly)) {
      const to = inside(i),
        file = files.includes(`${to}.ts`) ? `${to}.ts` : `${to}/index.ts`;
      graph.set(i.file, [...(graph.get(i.file) ?? []), file]);
    }
    const done = new Set<string>(),
      circles: string[] = [];
    const visit = (file: string, way: string[]) => {
      if (way.includes(file)) {
        circles.push([...way.slice(way.indexOf(file)), file].join(' > '));
        return;
      }
      if (done.has(file)) return;
      for (const next of graph.get(file) ?? []) visit(next, [...way, file]);
      done.add(file);
    };
    for (const file of files) visit(file, []);
    expect(circles).toEqual([]);
  });
  it('keeps plans and rules free of graphics', () => {
    const wrong = imports
      .filter((i) => WITHOUT_GRAPHICS.some((f) => i.file.startsWith(`${f}/`)) && !i.typeOnly)
      .filter((i) => i.from.startsWith('three') || /^(graphics|effects|vehicles|ui)\b/.test(inside(i)));
    expect(wrong.map((i) => `${i.file} uses ${i.from}`)).toEqual([]);
  });
  it('uses no pattern that an older iPad cannot read, because then nothing of the game starts', () => {
    const wrong = files.filter((f) => /\(\?<[=!]/.test(readFileSync(join(SRC, f), 'utf8')));
    expect(wrong).toEqual([]);
  });
});
