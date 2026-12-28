// Puts pictures side by side: node tools/sheet.mjs <out.jpg> <columns> <pictures...>
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const [out, columns, ...files] = process.argv.slice(2);
const browser = await chromium.launch(),
  page = await browser.newPage({ viewport: { width: 1800, height: 100 } });
const imgs = await Promise.all(
  files.map(async (f) => `<img src="data:image/png;base64,${(await readFile(f)).toString('base64')}">`),
);
await page.setContent(
  `<style>body{margin:0;display:grid;grid-template-columns:repeat(${columns},1fr);gap:4px}img{width:100%;display:block}</style>${imgs.join('')}`,
);
await page.screenshot({ path: out, fullPage: true, type: 'jpeg', quality: 90 });
await browser.close();
