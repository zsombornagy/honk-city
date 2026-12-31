// Whether anything on the screen lies on something else, on many sizes of phones and windows: npm run overlaps
// The album of screens shows only three sizes, and looks at moments one by one. The worst ones come together: a crash in a police chase.
import { newGame, open } from './browser.mjs';

const PHONES = [
  [667, 375],
  [740, 360],
  [844, 390],
  [932, 430],
  [360, 740],
  [414, 896],
];
const WINDOWS = [
  [1024, 768],
  [1100, 700],
  [1180, 820],
  [1280, 720],
];
/** What may stand there at once. The longest texts of the game. */
const MOMENTS = {
  job: (hud) => {
    hud.showJob('🍕 Pizza 1 of 2', 'Hop! Bring it to the red house with the garden · 1.2 km', {
      time: 0.7,
      care: 0.9,
      icon: '🍕',
    });
    hud.toast('🍕 Mamma mia!', 'Drive gently, or the pizza will be a mess.', true, 60);
  },
  train: (hud) => {
    hud.showJob('🚂 Next stop: Cabbage Corner', 'Brake now! The passengers are waiting for you · 240 m');
    hud.toast('🚂 You drive the Kettle Express!', 'Gas: go. Brake: stop. The rails do the steering.', true, 60);
  },
  police: (hud) => {
    hud.showJob('Free driving', '🍕 Deliver your first pizza  (0/1)');
    hud.showChase({ escaped: 0.4, caught: 0 });
    hud.toast('🚨 Too fast! The police!', 'Get out of their sight, or stop and say sorry.', true, 60);
  },
  // The city's police on somebody without a task: the box of the task is away.
  police_only: (hud) => {
    hud.hideJob();
    hud.showChase({ escaped: 0.4, caught: 0 });
    hud.showFix('🔧 Tap to fix the car', true);
  },
  crash: (hud) => {
    hud.showJob('Free driving', '🍕 Deliver your first pizza  (0/1)');
    hud.showFix('🔧 Tap to fix the car', true);
    hud.toast('💥 CRASH! The car is broken', 'One button and it is as good as new.', true, 60);
  },
  crash_in_chase: (hud) => {
    hud.showJob('🚨 Get away! 4:57', 'They can see you …', { time: 0.7, care: 0.9, icon: '👮' });
    hud.showChase({ escaped: 0, caught: 0.5 });
    hud.showFix('🔧 Tap to fix the car', true);
    hud.toast('💥 CRASH! The car is broken', 'One button and it is as good as new.', true, 60);
  },
};

/** In the page: every pair of boxes that share more than a few pixels, and boxes that stick out of the screen. */
function look(selectors) {
  const boxes = selectors.flatMap((s) =>
    [...document.querySelectorAll(s)].map((e, i) => ({ name: `${s}${i || ''}`, r: e.getBoundingClientRect() })),
  );
  const seen = boxes.filter(({ r }) => r.width && r.height),
    wrong = [];
  for (const [i, { name, r }] of seen.entries()) {
    if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)
      wrong.push(`${name} sticks out`);
    for (const { name: other, r: q } of seen.slice(i + 1)) {
      const wide = Math.min(r.right, q.right) - Math.max(r.left, q.left),
        high = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top);
      if (wide > 3 && high > 3) wrong.push(`${name} and ${other} share ${Math.round(wide)} x ${Math.round(high)}`);
    }
  }
  return wrong;
}

let bad = 0;
const tell = (what, wrong) => {
  if (wrong.length) bad++;
  console.log(`${wrong.length ? 'BAD ' : 'good'}  ${what}${wrong.map((w) => `\n        ${w}`).join('')}`);
};
const onWindows = async () => {
  const { page, close } = await open({ init: newGame });
  for (const [width, height] of WINDOWS) {
    await page.setViewportSize({ width, height });
    tell(
      `first screen in ${width} x ${height}`,
      await page.evaluate(look, ['.title .btn', '.title .credit', '.title .timings']),
    );
  }
  await close();
};
const onPhones = async () => {
  const { page, close } = await open({ phone: true, width: 740, height: 360, init: newGame });
  await page.evaluate(() => {
    // Messages come flying: only where they end counts.
    const still = new CSSStyleSheet();
    still.replaceSync('* { animation: none !important; transition: none !important; }');
    document.adoptedStyleSheets = [still];
    window.bench.play();
    window.bench.run(0.5);
  });
  const boxes = [
    '.purse',
    '.clock',
    '.menu-button',
    '.job',
    '.chase',
    '.fix',
    '.toast',
    '.map',
    '.dash',
    '.touch button',
  ];
  for (const [name, show] of Object.entries(MOMENTS))
    for (const [width, height] of PHONES) {
      await page.setViewportSize({ width, height });
      await page.evaluate((text) => {
        const { hud } = window.bench.game;
        window.bench.clearToasts();
        hud.showChase();
        hud.showFix('', false);
        const s = document.createElement('script');
        s.textContent = `(${text})(window.bench.game.hud)`;
        document.head.append(s);
        s.remove();
        // The messages move when the column above them has changed.
        return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      }, String(show));
      tell(`${name} on ${width} x ${height}`, await page.evaluate(look, boxes));
      if (process.env.PICTURES) await page.screenshot({ path: `${process.env.PICTURES}/${name}_${width}.png` });
    }
  await close();
};
await onWindows();
await onPhones();
process.exit(bad ? 1 : 0);
