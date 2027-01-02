import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
const [lib, out] = process.argv.slice(2);
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1100, height: 900 }, deviceScaleFactor: 1 });
await p.setContent('<body style="margin:8px;font-family:sans-serif"></body>');
await p.addScriptTag({ path: lib });
await p.evaluate(() => mermaid.initialize({ startOnLoad: false, theme: 'default' }));
let n = 0;
for (const f of ['README.md', ...readdirSync('docs').filter((f) => f.endsWith('.md')).map((f) => 'docs/' + f)])
  for (const [, chart] of readFileSync(f, 'utf8').matchAll(/```mermaid\n([\s\S]*?)```/g)) {
    n++;
    const wrong = await p.evaluate(async ([chart, id]) => {
      try { const { svg } = await mermaid.render('c' + id, chart); document.body.innerHTML = svg; return ''; } catch (e) { return e.message; }
    }, [chart, n]);
    console.log(wrong ? 'WRONG' : 'good ', f, n, chart.split('\n')[0], wrong.slice(0, 200));
    if (!wrong) await p.locator('svg').first().screenshot({ path: `${out}/c${n}.png` });
  }
await b.close();
