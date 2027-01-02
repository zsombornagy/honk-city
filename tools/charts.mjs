// Draws every chart of the documents, as GitHub will: npm run charts [-- folder]
// One wrong letter in a chart, and GitHub shows an error instead of it. With a folder one can look at them as well.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { DRAWS_WITH } from './browser.mjs';

/** Only this tool needs it, and it is large. So it is fetched when it is needed for the first time, and not with everything else. */
const MERMAID = '11.17.2',
  HOME = `node_modules/.cache/mermaid-${MERMAID}`,
  SCRIPT = `${HOME}/package/dist/mermaid.min.js`;
if (!existsSync(SCRIPT)) {
  mkdirSync(HOME, { recursive: true });
  execFileSync('npm', ['pack', '--silent', `mermaid@${MERMAID}`, '--pack-destination', HOME]);
  execFileSync('tar', ['-xzf', `${HOME}/mermaid-${MERMAID}.tgz`, '-C', HOME]);
}
const [out] = process.argv.slice(2);
if (out) mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: DRAWS_WITH }),
  page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
await page.setContent('<body style="margin:8px;font-family:sans-serif"></body>');
await page.addScriptTag({ path: SCRIPT });
await page.evaluate(() => window.mermaid.initialize({ startOnLoad: false }));
let all = 0,
  wrong = 0;
const documents = readdirSync('docs').filter((file) => file.endsWith('.md'));
for (const file of ['README.md', ...documents.map((name) => `docs/${name}`)])
  for (const [, chart] of readFileSync(file, 'utf8').matchAll(/```mermaid\n([\s\S]*?)```/g)) {
    all++;
    const error = await page.evaluate(
      async ([chart, id]) => {
        try {
          document.body.innerHTML = (await window.mermaid.render(id, chart)).svg;
        } catch (e) {
          return e.message;
        }
      },
      [chart, `chart${all}`],
    );
    if (error) {
      wrong++;
      console.log(`WRONG  ${file}: ${chart.split('\n').slice(0, 2).join(' ')}: ${error.slice(0, 300)}`);
    } else if (out)
      await page
        .locator('svg')
        .first()
        .screenshot({ path: `${out}/${all}.png` });
  }
await browser.close();
console.log(`${all - wrong} of ${all} charts are good`);
process.exit(wrong ? 1 : 0);
