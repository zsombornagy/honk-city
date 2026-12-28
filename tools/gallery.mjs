// Close-up pictures of the cars and buildings, to judge them: node tools/gallery.mjs <folder> [cars|city]
import { open } from './browser.mjs';
const [out, what = 'cars'] = process.argv.slice(2);
const { page, errors, close } = await open({ width: 1400, height: 800 });
await page.evaluate(() => { const g = window.game; g.play(); window.run(0.5); g.hud.root.style.display = 'none'; document.querySelector('.toasts').style.display = 'none'; g.arrow.visible = false; });
const shoot = async (name, cam, at, fov = 40) => {
  await page.evaluate(([c, a, f]) => { const g = window.game; g.camera.fov = f; g.camera.updateProjectionMatrix(); g.camera.position.set(...c); g.camera.lookAt(...a); g.sun.position.set(a[0] + 70, 120, a[2] + 45); g.sun.target.position.set(a[0], 0, a[2]); g.arrow.visible = false; window.draw(); }, [cam, at, fov]);
  await page.screenshot({ path: `${out}/${name}.png` });
};
if (what === 'cars') {
  for (const id of ['bean', 'pickup', 'icecream', 'rocket', 'monster']) {
    await page.evaluate((id) => { const g = window.game; g.save.car = id; g.host.changeCar(); g.car.place(24, 216, Math.PI / 2); window.run(0.05); }, id);
    const up = { icecream: 1.9, monster: 1.5 }[id] ?? 0.8, far = { icecream: 1.5, monster: 1.4, pickup: 1.15 }[id] ?? 1;
    await shoot(`car-${id}-front`, [24 + 4.4 * far, up + 1 * far, 216 + 4.4 * far], [24, up, 216]);
    await shoot(`car-${id}-back`, [24 - 5 * far, up + 1.3 * far, 216 + 3.4 * far], [24, up, 216]);
  }
} else {
  const l = await page.evaluate(() => { const at = (k) => { const b = window.game.layout.blocks.find((b) => b.kind === k); return [b.x, b.z]; }; return Object.fromEntries([...'rstPGHSF'].map((k) => [k, at(k)])); });
  for (const [k, [x, z]] of Object.entries(l)) await shoot(`city-${k === k.toUpperCase() ? k + 'x' : k}`, k === 'H' ? [x + 34, 9, z - 48] : k === 'S' ? [x - 52, 9, z + 26] : [x + 26, k === 't' ? 12 : 6, z + 48], [x, k === 't' ? 14 : 4, z], 55);
  const near = await page.evaluate(() => { const l = window.game.layout, f = (k, n) => { const b = l.buildings.filter((b) => b.kind === k && b.facing === 0)[n]; return [b.x, b.z + b.d / 2]; }; return { shopA: f('shop', 0), shopB: f('shop', 4), shopC: f('shop', 8), houseA: f('house', 0), houseB: f('house', 5), houseC: f('house', 9), towerA: f('tower', 1), pizza: f('pizzeria', 0) }; });
  for (const [k, [x, z]] of Object.entries(near)) await shoot(`near-${k}`, [x - 7, 2.6, z + (k === 'towerA' ? 16 : 13)], [x, k === 'towerA' ? 7 : 3.6, z], 58);
  await shoot('city-street', [0, 3, 110], [0, 7, 40], 60);
  await shoot('city-above', [150, 75, 150], [0, 0, 0], 50);
}
console.log('errors', errors, await page.evaluate(() => { const i = window.game.renderer.info; return { calls: i.render.calls, triangles: i.render.triangles, textures: i.memory.textures }; }));
await close();
