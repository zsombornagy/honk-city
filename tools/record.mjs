// Proves that a change to the code did not change the game. It plays the same long test drives and writes down
// everything that happens: positions, money, jobs, messages, bubbles, sounds, menus, shapes and pictures.
//   npm run record              before the change
//   npm run record -- compare   after it: lists every difference, and there should be none
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { open, runParts } from './browser.mjs';

const FOLDER = process.env.RECORDS ?? 'node_modules/.cache/honk-city-records';
const PARTS = ['jobs3', 'jobs2', 'jobs1', 'chaos', 'wheel', 'menus', 'shapes', 'views', 'town'];
const [mode = 'record', part] = process.argv.slice(2);

if (!part) {
  await mkdir(`${FOLDER}/before`, { recursive: true });
  await mkdir(`${FOLDER}/after`, { recursive: true });
  // Four at a time keeps the computer responsive.
  const good = await runParts(process.argv[1], PARTS, { args: (p) => [mode, p] });
  process.exit(good ? 0 : 1);
}

const { page, errors, close } = await open({
  width: 1000,
  height: 600,
  init: () => {
    // Chance is replaced by a number that depends only on the time in the game, so that the order in which
    // the code asks for it does not matter.
    Math.random = () => {
      const v = Math.sin(Math.round((window.bench?.time ?? 0) * 60 + 7) * 12.9898) * 43758.5453;
      return v - Math.floor(v);
    };
    // Messages that disappear after a while follow the time in the game as well.
    const real = window.setTimeout,
      timers = [];
    window.setTimeout = (f, ms = 0, ...a) =>
      window.gameTimers ? timers.push({ f, at: window.bench.time + ms / 1000 }) : real(f, ms, ...a);
    window.runTimers = () => {
      for (const t of timers.filter((t) => t.at <= window.bench.time)) {
        timers.splice(timers.indexOf(t), 1);
        t.f();
      }
    };
    window.pads = [];
    navigator.getGamepads = () => window.pads;
    window.log = [];
    const note = (...a) => window.log.push(a.join(' '));
    window.note = note;
    // The browser rounds a volume that is read back, so remember exactly what the game asked for.
    const param = Object.getOwnPropertyDescriptor(AudioParam.prototype, 'value'),
      asked = new WeakMap();
    Object.defineProperty(AudioParam.prototype, 'value', {
      get() {
        return asked.get(this) ?? param.get.call(this);
      },
      set(v) {
        asked.set(this, v);
        param.set.call(this, v);
      },
    });
    const start = AudioBufferSourceNode.prototype.start,
      tone = OscillatorNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) {
      note('sound', this.buffer?.length, this.playbackRate.value.toFixed(3));
      return start.apply(this, a);
    };
    OscillatorNode.prototype.start = function (...a) {
      note('tone', this.type);
      return tone.apply(this, a);
    };
    addEventListener('DOMContentLoaded', () =>
      new MutationObserver((list) => {
        for (const m of list)
          for (const n of m.addedNodes)
            if (n.nodeType === 1 && /toast|bubble|screen/.test(n.className))
              note('show', n.className.replace(/ (out|focus)/g, ''), '|', n.textContent);
      }).observe(document.body, { childList: true, subtree: true }),
    );
  },
});
await page.evaluate(async () => {
  const { bench } = window,
    round = (v) => Math.round(v * 1000) / 1000,
    tick = bench.tick.bind(bench);
  window.gameTimers = true;
  bench.tick = (dt) => {
    tick(dt);
    window.runTimers();
  };
  document.head.append(
    Object.assign(document.createElement('style'), {
      textContent: '* { animation: none !important; transition: none !important; }',
    }),
  );
  window.state = () => {
    const c = bench.car,
      j = bench.job,
      near = bench.police.nearest;
    return JSON.stringify({
      t: round(bench.time),
      car: [c.x, c.y, c.z, c.yaw, c.speed, c.pitch, c.roll].map(round),
      gear: c.gearbox.gear,
      money: bench.save.money,
      stats: bench.save.stats,
      stars: bench.save.stars.length,
      goals: bench.save.goals.length,
      sound: bench.levels.map(round),
      damage: round(bench.damage),
      dented: bench.dented,
      job: j && [
        bench.jobKind,
        j.index,
        round(j.time),
        round(j.care),
        j.limit,
        j.riders,
        j.earned,
        j.done ? '' : j.definition.title(j),
      ],
      path: bench.path.length,
      police: [
        bench.police.active,
        round(bench.police.escaped),
        round(bench.police.caught),
        round(Math.min(near, 999)),
      ],
      traffic: bench.traffic.map((d) => [round(d.x), round(d.z)]).slice(0, 5),
      hud: [...document.querySelectorAll('.job b, .job span, .purse, .clock, .chase, .limit, .fix')]
        .map((e) => `${e.closest('.hidden') ? '-' : ''}${e.textContent}`)
        .join('/'),
    });
  };
  // What a player finds again tomorrow, without the number of the save format.
  window.saved = () => {
    const { version, ...rest } = JSON.parse(localStorage.getItem('honk-city'));
    return JSON.stringify(rest);
  };
  // MutationObserver reports later, so give it a turn after each step.
  window.steps = async (seconds, control, each = 0.5) => {
    for (let t = 0; t < seconds; t += each) {
      bench.run(each, control, false);
      await Promise.resolve();
      window.note(window.state());
    }
  };
});
// Real recordings have to be there, or the sounds made in code are heard instead.
await page.mouse.click(700, 500);
await page.waitForFunction(() => window.bench.sounds.length >= 28);
await page.evaluate(() => {
  window.log.length = 0;
});

const pictures = {};
const picture = async (name) => {
  const shot = await page.screenshot();
  pictures[name] = createHash('sha1').update(shot).digest('hex');
  await writeFile(`${FOLDER}/${mode === 'compare' ? 'after' : 'before'}/${part}-${name}.png`, shot);
};

const plans = {
  jobs1: ['pizza', 'taxi', 'fire', 'race:block', 'thief'],
  jobs2: ['ambulance', 'ducks', 'race:zigzag', 'thief'],
  jobs3: ['bus', 'race:tour', 'pizza', 'taxi', 'taxi'],
};
if (plans[part]) {
  await page.evaluate(async (plan) => {
    const { bench } = window;
    bench.play();
    if (plan[0] === 'bus') bench.save.stats.taxi = 2;
    for (const step of plan) {
      const [kind] = step.split(':');
      bench.startJob(step);
      let back = 0,
        stuck = 0;
      for (let i = 0; i < 520 && bench.job; i++) {
        if (bench.damage >= 1 && !bench.fixing) bench.fix();
        await window.steps(
          0.5,
          back > 0 ? () => ({ brake: 1, steer: 0.6 }) : kind === 'thief' ? bench.hunter : bench.autopilot,
        );
        back -= 0.5;
        stuck = Math.abs(bench.car.speed) < 0.5 && bench.standing === 0 ? stuck + 0.5 : 0;
        if (stuck > 6) {
          back = 1.5;
          stuck = 0;
        }
      }
      window.note('finished', step, !bench.job);
      await window.steps(4, () => ({ brake: 0.5 }));
    }
  }, plans[part]);
} else if (part === 'chaos') {
  // A wild driver: every car, walls, water, ramps, stars, pins, police, horn, repairs and gears.
  await page.evaluate(async () => {
    const { bench } = window,
      key = (code) => dispatchEvent(new KeyboardEvent('keydown', { code })),
      up = (code) => dispatchEvent(new KeyboardEvent('keyup', { code }));
    bench.play();
    for (const [n, id] of ['bean', 'pickup', 'icecream', 'rocket', 'monster'].entries()) {
      bench.changeCar(id);
      bench.place(-40 + n * 20, 75.4, Math.PI / 2, 6);
      const wild = () => {
        const t = bench.time;
        return { gas: 1, steer: Math.sin(t * 1.7 + n) * 0.8, handbrake: Math.sin(t * 0.9) > 0.8 };
      };
      await window.steps(14, wild);
      key('KeyH');
      up('KeyH');
      await window.steps(1, wild);
      key('KeyF');
      up('KeyF');
      await window.steps(3, wild);
      key('KeyC');
      up('KeyC');
      const pizzeria = bench.layout.pizzeria;
      for (let k = 0; k < 3; k++) {
        bench.place(pizzeria.x - 5 + k * 3, pizzeria.z + pizzeria.d / 2 + 14, Math.PI, 20);
        await window.steps(1.5);
      }
      key('KeyH');
      up('KeyH');
      await window.steps(2);
      const pins = bench.layout.bowlingAlleys[n % 2],
        d = Math.sign(pins.z);
      bench.place(pins.x + 0.5, pins.z - d * 15, d > 0 ? 0 : Math.PI, 18);
      await window.steps(5);
    }
    bench.changeCar('rocket');
    bench.place(244, -110, 0);
    await window.steps(8, () => ({ gas: 1 }));
    bench.place(255, 60, Math.PI / 2, 12);
    await window.steps(3, () => ({ gas: 1 }));
    bench.place(-219.4, -200, 0);
    await window.steps(9, () => ({ gas: 1 }));
    await window.steps(30, () => ({ brake: 0.4 }));
    for (const s of bench.layout.stars.slice(0, 7)) {
      bench.place(s.x, s.z, 0);
      bench.car.y = s.y - 0.8;
      await window.steps(0.5);
    }
    bench.setGearMode('clutch');
    bench.place(-219.4, -200, 0);
    for (const code of ['KeyE', 'KeyE']) {
      key(code);
      up(code);
      await window.steps(1.5, () => ({ gas: 0.7, clutch: 1 }));
      await window.steps(1.5, () => ({ gas: 0.7 }));
    }
    key('KeyE');
    up('KeyE');
    await window.steps(1, () => ({ gas: 1 }));
    key('KeyR');
    up('KeyR');
    await window.steps(3);
  });
} else if (part === 'wheel') {
  // A Thrustmaster T248 with a separate gear stick: the whole set-up, what it saves, and driving with all three gear modes.
  await page.evaluate(async () => {
    const { bench, note } = window;
    const pad = (index, id, axes, n) => ({
      index,
      id,
      connected: true,
      mapping: '',
      axes,
      buttons: Array.from({ length: n }, () => ({ pressed: false, value: 0 })),
    });
    const w = pad(0, 'Thrustmaster T248 (Vendor: 044f Product: b696)', [0, 1, 0, 0, 1, 1], 25),
      s = pad(1, 'Gear stick (Vendor: 1a34 Product: 0c01)', [0, 0], 12);
    window.pads.push(w, s);
    const click = (text) => {
      const e = [...document.querySelectorAll('.screen button')].find((b) => b.textContent.includes(text));
      note('click', text, !!e);
      e?.click();
    };
    const tick = (n = 5) => {
      for (let i = 0; i < n; i++) bench.tick();
    };
    const slide = (i, ...values) => {
      for (const v of values) {
        const from = w.axes[i];
        for (let k = 1; k <= 12; k++) {
          w.axes[i] = from + ((v - from) * k) / 12;
          tick(1);
        }
      }
    };
    const push = (p, i) => {
      p.buttons[i] = { pressed: true, value: 1 };
      tick();
      p.buttons[i] = { pressed: false, value: 0 };
      tick();
    };
    const ask = () => note('ask', document.querySelector('.ask')?.textContent);
    bench.play();
    bench.pause();
    bench.openWheelSetup();
    tick();
    click('Start setup');
    tick();
    ask();
    slide(0, -0.4);
    ask();
    slide(0, 0.4);
    slide(0, 0);
    for (const axis of [5, 1, 4]) {
      ask();
      w.axes[axis] = 0.98;
      tick(1);
      slide(axis, -1, 1);
    }
    for (const b of [0, 1, 2, 3, 4, 5, 7]) {
      ask();
      push(s, b);
    }
    for (const b of [1, 0, 3, 4, 5, 6, 8, 9, 10, 11, 12]) {
      ask();
      push(w, b);
    }
    note(document.querySelector('.panel').textContent);
    click('save it');
    note('saved', window.saved());
    bench.play();
    const stick = (n) =>
      s.buttons.forEach((_, i) => {
        s.buttons[i] = { pressed: i === n, value: Number(i === n) };
      });
    for (const mode of ['stick', 'clutch', 'auto']) {
      bench.setGearMode(mode);
      bench.place(-219.4, -200, 0);
      w.axes[1] = 1;
      for (const [gear, seconds] of [
        [0, 2],
        [1, 2],
        [2, 2.5],
        [3, 2],
        [4, 2],
        [5, 2],
      ]) {
        w.axes[5] = 1;
        w.axes[4] = -1;
        stick(-1);
        await window.steps(0.5);
        stick(gear);
        await window.steps(0.5);
        w.axes[4] = 1;
        w.axes[5] = -1;
        w.axes[0] = 0.02 * (gear - 2);
        await window.steps(seconds);
      }
      stick(3);
      await window.steps(0.5);
      w.axes[5] = 1;
      w.axes[1] = -1;
      w.axes[0] = 0;
      await window.steps(4);
      w.axes[1] = 1;
      stick(7);
      w.axes[5] = -0.4;
      await window.steps(2);
      for (const b of [1, 0, 3, 4, 5, 6, 8]) {
        push(w, b);
        await window.steps(1);
      }
      push(w, 9);
      await window.steps(0.5);
      for (const b of [1, 1, 0, 3]) {
        push(w, b);
        note('focus', document.querySelector('.focus')?.textContent, bench.playing);
      }
      if (!bench.playing) bench.play();
    }
    // The wheel can also ask for repairs with the horn.
    const p = bench.layout.pizzeria;
    for (let i = 0; i < 9 && bench.damage < 1; i++) {
      bench.place(p.x - 5, p.z + p.d / 2 + 14, Math.PI, 21);
      await window.steps(1);
    }
    push(w, 3);
    await window.steps(2);
  });
} else if (part === 'menus') {
  // Every screen, with keys and with clicks, and what is saved in the end.
  const press = async (...codes) => {
    for (const c of codes) {
      await page.keyboard.press(c);
      await page.evaluate(() => {
        window.bench.run(0.1, undefined, false);
        window.note(
          'focus',
          document.querySelector('.focus')?.textContent,
          window.bench.playing,
          window.bench.save.view,
        );
      });
    }
  };
  const click = async (text) => {
    await page.evaluate((text) => {
      const e = [...document.querySelectorAll('.screen button')].find((b) => b.textContent.includes(text));
      window.note('click', text, !!e);
      e?.click();
      window.bench.run(0.1, undefined, false);
    }, text);
  };
  await press('ArrowDown', 'ArrowDown', 'Enter', 'Escape', 'ArrowUp');
  await click('Drive!');
  await press('KeyC', 'KeyC', 'Escape', 'ArrowDown', 'ArrowRight', 'Enter', 'Escape', 'Escape', 'Escape');
  await click('Things to do');
  await page.evaluate(() => window.note(document.querySelector('.panel').textContent));
  await click('Show me');
  await page.evaluate(() => window.steps(6, window.bench.autopilot));
  await press('Escape');
  await click('Goals');
  await picture('goals');
  await click('Back');
  await click('Stick');
  await click('Inside');
  await picture('pause');
  await click('Keep driving');
  await page.evaluate(() => {
    window.bench.save.money = 900;
    window.bench.openGarage();
    window.bench.run(0.1, undefined, false);
  });
  await picture('garage');
  for (const t of ['Muddy Buddy', 'Big Stomper', 'Cow', 'Trumpet', 'Duck']) await click(t);
  await page.evaluate(() => document.querySelectorAll('.swatch')[4].click());
  await click('Drive out');
  await page.evaluate(() => {
    window.bench.startJob('taxi');
    return window.steps(3, window.bench.autopilot);
  });
  await press('Escape');
  await click('Stop this job');
  await press('Escape');
  await click('Controls');
  await click('the wheel');
  await page.evaluate(() => window.note(document.querySelector('.panel').textContent));
  await page.evaluate(() => window.note('saved', window.saved()));
} else if (part === 'shapes') {
  // The size and place of everything that is drawn. The plan of the city is in tests/golden.test.ts.
  await page.evaluate(() => {
    const { bench } = window;
    bench.play();
    for (const id of ['bean', 'pickup', 'icecream', 'rocket', 'monster']) {
      bench.changeCar(id);
      bench.save.view = 'inside';
      bench.run(0.1);
      window.note(id, JSON.stringify(bench.shapes()));
    }
  });
} else if (part === 'views') {
  await page.evaluate(() => {
    window.bench.play();
    window.bench.save.stats.pizzas = 1;
  });
  for (const id of ['bean', 'pickup', 'icecream', 'rocket', 'monster'])
    for (const view of ['behind', 'inside', 'bonnet', 'far']) {
      await page.evaluate(
        ([id, view]) => {
          const { bench } = window;
          bench.changeCar(id);
          bench.save.view = view;
          bench.place(-40, 75.4, Math.PI / 2);
          bench.run(1.5, () => ({ gas: 0.8, steer: 0.15 }));
          bench.clearToasts();
        },
        [id, view],
      );
      await picture(`${id}-${view}`);
    }
} else {
  await page.evaluate(() => {
    const { bench } = window;
    bench.play();
    bench.run(0.5);
    bench.hideUi();
  });
  const spots = await page.evaluate(() => window.bench.layout.blocks.map((b) => [b.x, b.z]));
  for (const [i, [x, z]] of spots.entries()) {
    await page.evaluate(([x, z]) => window.bench.lookFrom([x + 38, 30, z + 46], [x, 3, z], 62), [x, z]);
    await picture(`block-${i}`);
  }
  await page.evaluate(() => window.bench.lookFrom([330, 160, 330], [0, 0, 0], 60));
  await picture('island');
}

const log = [
  ...(await page.evaluate(() => window.log)),
  ...Object.entries(pictures).map(([n, h]) => `picture ${n} ${h}`),
  `errors ${JSON.stringify(errors)}`,
];
await close();
const file = `${FOLDER}/${part}.txt`;
if (mode === 'record') {
  await writeFile(file, log.join('\n'));
  console.log(`${part}: recorded ${log.length} lines, ${errors.length} errors`);
} else {
  await writeFile(`${FOLDER}/${part}.after.txt`, log.join('\n'));
  const before = (await readFile(file, 'utf8')).split('\n'),
    at = log
      .join('\n')
      .split('\n')
      .findIndex((l, i) => l !== before[i]);
  const wrong =
    log
      .join('\n')
      .split('\n')
      .filter((l, i) => l !== before[i]).length + Math.max(0, before.length - log.length);
  if (!wrong) console.log(`${part}: the same, ${before.length} lines`);
  else {
    const a = before[at] ?? '(nothing)',
      b = log.join('\n').split('\n')[at] ?? '(nothing)',
      k = [...a].findIndex((c, i) => c !== b[i]);
    console.log(
      `${part}: ${wrong} of ${before.length} lines differ, first at line ${at + 1}\n  before …${a.slice(Math.max(0, k - 60), k + 140)}\n  after  …${b.slice(Math.max(0, k - 60), k + 140)}`,
    );
    process.exit(1);
  }
}
