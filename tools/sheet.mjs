// Puts pictures with their names onto one sheet, because mistakes are seen best beside each other:
// node tools/sheet.mjs <out.png> <columns> <width of one picture> <pictures...>
import { readFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';
import { chromium } from 'playwright';
import { DRAWS_WITH } from './browser.mjs';

const [out, columns, width, ...files] = process.argv.slice(2);
if (!files.length || !(Number(columns) * Number(width) <= 8000)) {
  console.error(
    'node tools/sheet.mjs <out.png> <columns> <width of one picture> <pictures...>, and not wider than 8000',
  );
  process.exit(1);
}
const browser = await chromium.launch({ args: DRAWS_WITH }),
  page = await browser.newPage({ viewport: { width: columns * width, height: 400 } });
const pictures = await Promise.all(
  files.map(async (file) => {
    const kind = extname(file).slice(1).replace('jpg', 'jpeg'),
      data = (await readFile(file)).toString('base64');
    return `<figure><img src="data:image/${kind};base64,${data}"><b>${basename(file, extname(file))}</b></figure>`;
  }),
);
await page.setContent(
  `<style>
    body { margin: 0; display: grid; grid-template-columns: repeat(${columns}, ${width}px); font: 14px sans-serif }
    figure { margin: 0; position: relative }
    img { width: 100%; display: block }
    b { position: absolute; left: 4px; top: 4px; background: #fff }
  </style>${pictures.join('')}`,
);
await page.waitForFunction(() => [...document.images].every((image) => image.complete));
await page.screenshot({ path: out, fullPage: true });
await browser.close();
