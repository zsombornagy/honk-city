import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

it('shows the licence of everything that is in the published game', () => {
  const shown = read('public/licences.txt'),
    { dependencies } = JSON.parse(read('package.json'));
  // What a package needs itself is published with it.
  const all = new Set(Object.keys(dependencies));
  for (const name of all) {
    for (const inside of Object.keys(JSON.parse(read(`node_modules/${name}/package.json`)).dependencies ?? {}))
      all.add(inside);
    const [file] = readdirSync(new URL(`../node_modules/${name}/`, import.meta.url)).filter((f) =>
      /^licen[cs]e/i.test(f),
    );
    expect(shown, name).toContain(read(`node_modules/${name}/${file}`).trim());
  }
  expect(all.size).toBeGreaterThan(5);
});
