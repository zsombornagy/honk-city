import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

it('shows the licence of everything that is in the published game', () => {
  const shown = read('public/licences.txt'),
    { dependencies } = JSON.parse(read('package.json'));
  for (const name of Object.keys(dependencies)) expect(shown).toContain(read(`node_modules/${name}/LICENSE`).trim());
});
