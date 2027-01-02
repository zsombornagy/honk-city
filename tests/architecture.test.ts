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
interface Import {
  file: string;
  from: string;
  /** Gone when the game runs. */
  typeOnly: boolean;
  /** Loaded later, when somebody asks for it: `import('…')`. */
  later: boolean;
}
/** Every way to use another file: with names, only for what it does, or later. */
function importsOf(file: string, text: string): Import[] {
  const all = [...text.matchAll(/^(?:import|export)\s+(type\s)?(?:[^;']*?\sfrom\s+)?'([^']+)'/gm)],
    later = [...text.matchAll(/\bimport\(\s*'([^']+)'\s*\)/g)];
  return [
    ...all.map((m) => ({ file, from: m[2], typeOnly: !!m[1], later: false })),
    ...later.map((m) => ({ file, from: m[1], typeOnly: false, later: true })),
  ];
}
const imports = files.flatMap((file) => importsOf(file, readFileSync(join(SRC, file), 'utf8')));
const inside = (i: { file: string; from: string }) => relative(SRC, resolve(SRC, dirname(i.file), i.from));
/** What is loaded together with each file. A package keeps its name. */
function graphOf(imports: Import[], files: string[]) {
  const graph = new Map<string, string[]>();
  for (const i of imports.filter((i) => !i.typeOnly && !i.later)) {
    const to = inside(i),
      file = !i.from.startsWith('.') ? i.from : ([`${to}.ts`, `${to}/index.ts`].find((f) => files.includes(f)) ?? to);
    graph.set(i.file, [...(graph.get(i.file) ?? []), file]);
  }
  return graph;
}
/** The way from a file to graphics, over as many others as it takes. */
function wayToGraphics(file: string, graph: Map<string, string[]>): string[] | undefined {
  const ways = [[file]],
    seen = new Set([file]);
  for (const way of ways)
    for (const next of graph.get(way.at(-1)!) ?? []) {
      if (/^three\b|^(graphics|effects|vehicles|ui)\//.test(next)) return [...way, next];
      if (!seen.has(next)) ways.push([...way, next]);
      seen.add(next);
    }
  return undefined;
}

describe('the layers of the code', () => {
  it('knows every folder', () => {
    const folders = new Set(files.filter((f) => f.includes('/')).map((f) => f.split('/')[0]));
    expect([...folders].filter((f) => !LAYERS.includes(f))).toEqual([]);
  });
  it('only uses what is below', () => {
    const wrong = imports
      .filter((i) => i.from.startsWith('.') && i.file.includes('/'))
      .filter((i) => {
        const [to, from] = [inside(i), i.file].map((file) => LAYERS.indexOf(file.split('/')[0]));
        // `main.ts` and `start.ts` are in no folder, and stand above all of them.
        return to < 0 || to > from;
      });
    expect(wrong.map((i) => `${i.file} uses ${inside(i)}`)).toEqual([]);
  });
  it('has no circles between files', () => {
    const graph = graphOf(imports, files);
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
  it('keeps plans and rules free of graphics, also over other files', () => {
    const graph = graphOf(imports, files),
      wrong = files
        .filter((file) => WITHOUT_GRAPHICS.some((f) => file.startsWith(`${f}/`)))
        .flatMap((file) => wayToGraphics(file, graph)?.join(' > ') ?? []);
    expect(wrong).toEqual([]);
  });
  it('sees every kind of import', () => {
    const made = {
        'rules/a.ts': "import { b } from '../world/b';\nimport type { T } from 'three';",
        'world/b.ts': "import {\n  c,\n  d,\n} from './c';",
        'world/c/index.ts': "import 'three/addons/x.js';",
        'rules/later.ts': "const load = () => import('../world/b');",
        'rules/again.ts': "export { b } from '../world/b';",
        'rules/good.ts': "import type { b } from '../world/b';\nexport const from = 'three';",
      },
      found = Object.entries(made).flatMap(([file, text]) => importsOf(file, text)),
      graph = graphOf(found, Object.keys(made)),
      way = (file: string) => wayToGraphics(file, graph)?.join(' > ');
    expect(way('rules/a.ts')).toBe('rules/a.ts > world/b.ts > world/c/index.ts > three/addons/x.js');
    expect(way('rules/again.ts')).toContain('three');
    expect([way('rules/good.ts'), way('rules/later.ts')]).toEqual([undefined, undefined]);
    // Later is still a use: the order of the layers counts for it too.
    expect(found.filter((i) => i.later).map(inside)).toEqual(['world/b']);
  });
  it('uses no pattern that an older iPad cannot read, because then nothing of the game starts', () => {
    const wrong = files.filter((f) => /\(\?<[=!]/.test(readFileSync(join(SRC, f), 'utf8')));
    expect(wrong).toEqual([]);
  });
});
