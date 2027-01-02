/**
 * The short film at the top of the README: npm run film
 * `npm run film -- crash` makes only that scene, and `OUT=file` writes it somewhere else, to have a look.
 *
 * A moving WebP, because GitHub shows one like any other picture, and because a browser can already make all of its parts: no program for
 * videos has to be installed.
 */
import { writeFile } from 'node:fs/promises';
import { newGame, open } from './browser.mjs';

const FRAMES_A_SECOND = 10,
  SECONDS = 2.4,
  QUALITY = 0.62;
/** `set` brings the game to the beginning of a scene, `drive` holds the wheel in it. Both run in the page. */
const SCENES = {
  pizza: {
    set: (bench) => {
      bench.setHour(17.2);
      bench.changeCar('bean');
      bench.startJob('pizza');
      bench.run(6, bench.autopilot, false);
    },
    drive: 'autopilot',
  },
  mountain: {
    set: (bench) => {
      bench.endJob();
      bench.setHour(16.5);
      bench.changeCar('rocket');
      bench.stand(bench.island.onWay('Yodel Climb', 0.7), 14);
    },
    drive: 'road',
  },
  inside: {
    set: (bench) => {
      bench.setHour(15);
      bench.save.view = 'inside';
      bench.changeCar('bean');
      bench.car.place(-130, 75.4, Math.PI / 2);
      bench.run(2, () => ({ gas: 0.8 }), false);
    },
    drive: () => ({ gas: 0.6 }),
  },
  crash: {
    set: (bench) => {
      bench.save.view = 'behind';
      bench.setHour(13);
      bench.changeCar('wagon');
      const b = bench.layout.buildings.find((b) => b.kind === 'pizzeria');
      bench.place(b.x - 5, b.z + b.d / 2 + 24, Math.PI, 24);
    },
    drive: () => ({ gas: 1 }),
  },
  plane: {
    set: (bench) => {
      bench.fix();
      bench.changeCar('bean');
      bench.setHour(18.6);
      bench.boardPlane();
      bench.fly({ x: 330, y: 75, z: 120, yaw: -Math.PI / 2, speed: 44 });
      bench.run(0.5, () => ({ gas: 0.6 }), false);
    },
    drive: () => ({ gas: 0.6, steer: -0.25 }),
  },
};

const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SCENES);
const { page, errors, close } = await open({ width: 1280, height: 720, sharp: 0.5, paints: true, init: newGame });
await page.evaluate(() => {
  window.bench.save.stats.pizzas = 1;
  window.bench.play();
  // Somebody who keeps to the right lane of a mountain road: always to a place a little ahead.
  window.part = 0.7;
  window.road = () => {
    const { bench } = window,
      { car } = bench;
    let at;
    do {
      window.part += 0.0005;
      at = bench.island.onWay('Yodel Climb', window.part);
    } while (Math.hypot(at.x - car.x, at.z - car.z) < 9);
    window.part -= 0.0005;
    const turn = Math.atan2(at.x - car.x, at.z - car.z) - car.yaw,
      bend = Math.atan2(Math.sin(turn), Math.cos(turn));
    return { gas: car.speed < 15 ? 0.8 : 0.1, steer: Math.max(-1, Math.min(1, -bend * 2.2)) };
  };
});

// Every beginning once without a picture: a mistake in the last scene shows at once, and not after minutes of painting.
for (const name of names) await page.evaluate(`(${SCENES[name].set})(window.bench)`);
await page.evaluate(() => {
  window.bench.again();
  window.bench.save.stats.pizzas = 1;
  window.bench.play();
});

const frames = [];
for (const name of names) {
  const { set, drive } = SCENES[name];
  await page.evaluate(`(${set})(window.bench)`);
  // What is near is built one thing at a time.
  for (let i = 0; i < 40; i++) await page.evaluate(() => window.bench.run(0.001, undefined, false));
  for (let i = 0; i < SECONDS * FRAMES_A_SECOND; i++) {
    await page.evaluate(
      `window.bench.run(${1 / FRAMES_A_SECOND - 0.001}, ${drive === 'autopilot' ? 'window.bench.autopilot' : drive === 'road' ? 'window.road' : drive})`,
    );
    await page.evaluate(() => window.bench.clearToasts());
    const png = await page.screenshot({ type: 'png' });
    const webp = await page.evaluate(
      async ([data, quality]) => {
        const picture = new Image();
        picture.src = `data:image/png;base64,${data}`;
        await picture.decode();
        const canvas = Object.assign(document.createElement('canvas'), {
          width: picture.width,
          height: picture.height,
        });
        // Without transparency, or every picture would bring a second one for it.
        canvas.getContext('2d', { alpha: false }).drawImage(picture, 0, 0);
        return [picture.width, picture.height, canvas.toDataURL('image/webp', quality).split(',')[1]];
      },
      [png.toString('base64'), QUALITY],
    );
    frames.push(webp);
  }
  console.log(`${name}: ${frames.length} pictures`);
}
await close();
if (errors.length) throw new Error(errors.join('\n'));

const u24 = (n) => Buffer.from([n & 255, (n >> 8) & 255, (n >> 16) & 255]);
/** A WebP is a row of boxes: four letters, a length, and the contents, filled up to an even number. */
const box = (kind, ...parts) => {
  const inside = Buffer.concat(parts),
    length = Buffer.alloc(4);
  length.writeUInt32LE(inside.length);
  return Buffer.concat([Buffer.from(kind), length, inside, Buffer.alloc(inside.length % 2)]);
};
/** Only the picture itself out of a WebP with one picture. */
function pictureOf(file) {
  for (let at = 12; at < file.length; ) {
    const kind = file.toString('latin1', at, at + 4),
      length = file.readUInt32LE(at + 4);
    if (kind === 'VP8 ' || kind === 'VP8L') return box(kind, file.subarray(at + 8, at + 8 + length));
    at += 8 + length + (length % 2);
  }
  throw new Error('no picture in this WebP');
}
const [[width, height]] = frames,
  size = [u24(width - 1), u24(height - 1)],
  film = Buffer.concat([
    Buffer.from('WEBP'),
    // 2: it moves
    box('VP8X', Buffer.from([2, 0, 0, 0]), ...size),
    // Background, and 0: again and again
    box('ANIM', Buffer.alloc(6)),
    ...frames.map(([, , data]) =>
      // 2: each picture replaces the one before, nothing shines through
      box(
        'ANMF',
        u24(0),
        u24(0),
        ...size,
        u24(1000 / FRAMES_A_SECOND),
        Buffer.from([2]),
        pictureOf(Buffer.from(data, 'base64')),
      ),
    ),
  ]),
  length = Buffer.alloc(4);
length.writeUInt32LE(film.length);
const out = process.env.OUT ?? 'docs/images/film.webp';
await writeFile(out, Buffer.concat([Buffer.from('RIFF'), length, film]));
console.log(`${out}: ${frames.length} pictures, ${Math.round(film.length / 1024)} KB`);
