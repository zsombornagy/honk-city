import type { HornId } from '../audio/sound';
import { DAY_MODES, type DayMode } from '../core/clock';
import type { MenuKey } from '../input/input';
import { GOALS, isDone } from '../rules/goals';
import { RELEASES, type Release, releasesSince, VERSION } from '../rules/releases';
import { type Save, VIEWS, type View } from '../rules/save';
import { HORNS, PAINTS } from '../rules/shop';
import { CAR_SPECS } from '../vehicles/catalog';
import { GEAR_MODES, type GearMode } from '../vehicles/gearbox';
import { HONK_CITY, MAP_CREDITS, MAP_NAME } from '../world/plan';
import { button, coins, h } from './dom';
import { type MapView, mapPicture } from './mapScreen';

export interface Task {
  icon: string;
  name: string;
  about: string;
  metres: number;
  /** Shows the way there. Not in the middle of a job. */
  go(): void;
}

/** A place on the big map. */
export interface PlaceRow {
  icon: string;
  name: string;
  about: string;
  metres: number;
  /** The arrow leads there. */
  show?(): void;
  /** Only to places that were found, and not in the middle of a job. */
  jump?(): void;
}

/** A map that can be played. */
export interface MapRow {
  name: string;
  about: string;
  /** This one is played now. */
  here: boolean;
  play(): void;
  remove?(): Promise<void>;
}

export interface ScreenHost {
  maps(): Promise<MapRow[]>;
  /** Keeps the map of a file, and returns its name. Throws an error with a text for the player. */
  addMap(file: File): Promise<string>;
  tasks(): Task[];
  places(): PlaceRow[];
  /** Why one cannot jump to a place at the moment. */
  noJump(): string | undefined;
  map(): MapView;
  save: Save;
  changed(): void;
  /** Shows the world behind the menu as it is now. */
  redraw(): void;
  changeCar(): void;
  honk(id: HornId): void;
  coin(): void;
  play(): void;
  wheelSetup(): void;
  /** Why one cannot change the car now, if there is a reason. */
  garageClosed(): string | undefined;
  garage(): void;
  /** Undefined without a job. */
  cancelJob(): (() => void) | undefined;
  jobName(): string | undefined;
  backToRoad(): void;
  setVolume(v: number): void;
  /** What the buttons of the connected game controller do. */
  controllerHelp(): string | undefined;
  /** What was found out there. Undefined as long as that is nothing: then the menu does not speak of it. */
  surprises(): { found: { icon: string; name: string; text: string }[]; all: boolean } | undefined;
  /** Lets it shake once, to try it. */
  rumble(): void;
}

const metresText = (m: number) => (m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1)} km`);

/** One screen at a time over the game. Works with a mouse, the arrow keys and the buttons of the wheel. */
export class Screens {
  private el?: HTMLElement;
  private focus = 0;
  /** The paddles move the selected slider. */
  private holding = false;
  private onBack?: () => void;
  constructor(
    private ui: HTMLElement,
    private host: ScreenHost,
  ) {}

  get open() {
    return !!this.el;
  }

  show(el: HTMLElement, onBack?: () => void, focus = 0) {
    this.close();
    this.el = el;
    this.onBack = onBack;
    this.ui.append(el);
    this.focus = focus;
    this.mark(false);
    // A click chooses as well.
    el.addEventListener('focusin', (e) => {
      const at = this.items().indexOf(e.target as HTMLElement);
      if (at < 0 || at === this.focus) return;
      this.focus = at;
      this.holding = false;
      this.mark(false);
    });
  }
  close() {
    this.el?.remove();
    this.el = undefined;
    this.holding = false;
  }

  private items() {
    return [...(this.el?.querySelectorAll<HTMLElement>('button:not(:disabled), input[type=range], a[href]') ?? [])];
  }
  private mark(scroll = true) {
    const items = this.items();
    this.focus = Math.max(0, Math.min(items.length - 1, this.focus));
    items.forEach((e, i) => {
      e.classList.toggle('focus', i === this.focus);
      e.classList.toggle('holding', i === this.focus && this.holding);
    });
    // The browser and screen readers have to know as well.
    items[this.focus]?.focus({ preventScroll: true });
    if (scroll) items[this.focus]?.scrollIntoView({ block: 'nearest' });
  }
  /** The buttons on a screen have changed. */
  refresh() {
    this.mark(false);
  }
  key(k: MenuKey) {
    const items = this.items(),
      item = items[this.focus],
      back = k === 'prev' || k === 'left';
    if (item instanceof HTMLInputElement && k !== 'back') {
      // Paddles cannot say left and right, so the horn takes hold of a slider and lets it go again.
      if (k === 'ok') this.holding = !this.holding;
      else if (this.holding || k === 'left' || k === 'right') this.slide(item, back ? -1 : 1);
      if (k === 'ok' || this.holding || k === 'left' || k === 'right') {
        this.mark();
        return;
      }
    }
    if (k === 'back') this.onBack?.();
    else if (k === 'ok') item?.click();
    else if (items.length) {
      this.focus = (this.focus + (back ? items.length - 1 : 1)) % items.length;
      this.mark();
    }
  }
  private slide(slider: HTMLInputElement, steps: number) {
    slider.value = String(Number(slider.value) + (steps * (Number(slider.max) - Number(slider.min))) / 10);
    slider.dispatchEvent(new Event('input'));
  }

  /** The first screen. After an update the news comes before it, once. */
  welcome(wheel: boolean) {
    if (releasesSince(this.host.save.seenVersion).length) this.news(() => this.title(wheel));
    else this.title(wheel);
  }
  /** What changed in a version, and buttons to look at the older ones. */
  news(
    back: () => void,
    release: Release = RELEASES[0],
    unseen = releasesSince(this.host.save.seenVersion),
    focus = 0,
  ) {
    const s = this.host.save;
    if (s.seenVersion !== VERSION) {
      s.seenVersion = VERSION;
      this.host.changed();
    }
    this.show(
      h(
        'div',
        { class: 'screen' },
        h(
          'div',
          { class: 'panel' },
          h(
            'div',
            { class: 'row', style: 'justify-content:space-between' },
            h('h2', {}, `🎁 What’s new in ${release.version}`),
            button('Great!', back, 'main'),
          ),
          h('h3', {}, release.title),
          ...release.news.map((n) => h('div', { class: 'news' }, h('span', { class: 'icon' }, n.icon), n.text)),
          h('h3', {}, 'All versions'),
          h(
            'div',
            { class: 'row' },
            ...RELEASES.map((r, i) =>
              button(
                `${r.version}${unseen.includes(r) ? ' · new' : ''}`,
                () => this.news(back, r, unseen, i + 1),
                r === release ? 'on' : '',
              ),
            ),
          ),
        ),
      ),
      back,
      focus,
    );
  }

  title(wheel: boolean) {
    const again = this.host.save.stats.pizzas + this.host.save.stats.taxi > 0;
    this.show(
      h(
        'div',
        { class: 'screen title' },
        h(
          'div',
          {},
          h('h1', {}, 'Honk', h('span', {}, 'City')),
          h(
            'div',
            { class: 'lead' },
            HONK_CITY
              ? 'Deliver pizza, catch the thief, race up the mountain and jump off everything. Best with a steering wheel.'
              : `Now in ${MAP_NAME}! Deliver pizza, catch the thief, race around the village and find all the stars.`,
          ),
          h(
            'div',
            { class: 'stack' },
            button(again ? 'Keep driving' : 'Drive!', () => this.host.play(), 'main large'),
            h(
              'div',
              { class: 'row' },
              button(wheel ? '✅ Steering wheel ready' : '🎮 Set up steering wheel', () => this.host.wheelSetup()),
              button('🌍 Maps', () => this.maps(() => this.title(wheel))),
              button('🏆 Goals', () => this.goals(() => this.title(wheel))),
              button('🎁 What’s new', () => this.news(() => this.title(wheel))),
            ),
          ),
          h(
            'div',
            { class: 'credit' },
            'Built with AI by ',
            h('a', { href: 'https://zsombor42.dev', target: '_blank', rel: 'noopener' }, 'Zsombor Nagy'),
            ' and Claude Code · ',
            h('a', { href: './sounds/CREDITS.txt', target: '_blank', rel: 'noopener' }, 'Sound credits'),
            ' · ',
            h('a', { href: './licences.txt', target: '_blank', rel: 'noopener' }, 'Licences'),
            !!MAP_CREDITS && ` · Map: ${MAP_CREDITS}`,
            ` · Version ${VERSION}`,
          ),
        ),
      ),
    );
  }

  pause() {
    const s = this.host.save,
      back = () => this.host.play(),
      cancelJob = this.host.cancelJob(),
      closed = this.host.garageClosed(),
      surprises = this.host.surprises();
    const modes = h('div', { class: 'row' });
    const draw = () =>
      modes.replaceChildren(
        ...(Object.keys(GEAR_MODES) as GearMode[]).map((m) =>
          button(
            GEAR_MODES[m],
            () => {
              s.gearMode = m;
              this.host.changed();
              draw();
              this.mark();
            },
            s.gearMode === m ? 'on' : '',
          ),
        ),
      );
    draw();
    const views = h('div', { class: 'row' });
    const drawViews = () =>
      views.replaceChildren(
        ...(Object.keys(VIEWS) as View[]).map((v) =>
          button(
            VIEWS[v],
            () => {
              s.view = v;
              this.host.changed();
              drawViews();
              this.mark();
            },
            s.view === v ? 'on' : '',
          ),
        ),
      );
    drawViews();
    const days = h('div', { class: 'row' });
    const drawDays = () =>
      days.replaceChildren(
        ...(Object.keys(DAY_MODES) as DayMode[]).map((m) =>
          button(
            DAY_MODES[m].name,
            () => {
              s.dayMode = m;
              this.host.changed();
              this.host.redraw();
              drawDays();
              this.mark();
            },
            s.dayMode === m ? 'on' : '',
          ),
        ),
      );
    drawDays();
    const twoWays = (off: string, on: string, key: 'showFrames' | 'rumble', then?: () => void) => {
      const row = h('div', { class: 'row' });
      const drawRow = () =>
        row.replaceChildren(
          ...[false, true].map((yes) =>
            button(
              yes ? on : off,
              () => {
                s[key] = yes;
                this.host.changed();
                then?.();
                drawRow();
                this.mark();
              },
              s[key] === yes ? 'on' : '',
            ),
          ),
        );
      drawRow();
      return row;
    };
    const controller = this.host.controllerHelp();
    const range = (label: string, value: number, min: number, max: number, set: (v: number) => void) =>
      h('input', {
        type: 'range',
        'aria-label': label,
        min: String(min),
        max: String(max),
        step: '0.01',
        value: String(value),
        oninput: (e: Event) => {
          set(Number((e.target as HTMLInputElement).value));
          this.host.changed();
        },
      });
    this.show(
      h(
        'div',
        { class: 'screen' },
        h(
          'div',
          { class: 'panel' },
          h('h2', {}, 'Break time'),
          h(
            'div',
            { class: 'row' },
            button('Keep driving', back, 'main'),
            button('🗺️ Map', () => this.map(() => this.pause())),
            button('🌍 Other maps', () => this.maps(() => this.pause())),
            button('📋 Things to do', () => this.tasks(() => this.pause())),
            button('🏆 Goals', () => this.goals(() => this.pause())),
            !!surprises && button('🔎 Surprises', () => this.surprises(() => this.pause())),
            closed
              ? h('button', { class: 'btn', disabled: true }, `🚗 Cars · ${closed}`)
              : button('🚗 Cars', () => this.host.garage()),
            button('🎮 Steering wheel', () => this.host.wheelSetup()),
            button('🎁 What’s new', () => this.news(() => this.pause())),
            button('🛟 Back to the road', () => {
              this.host.backToRoad();
              back();
            }),
            cancelJob &&
              button('Stop this job', () => {
                cancelJob();
                back();
              }),
          ),
          h('div', { class: 'setting' }, 'View', views),
          h('div', { class: 'setting' }, 'Gears', modes),
          h('div', { class: 'setting' }, 'Time of day', days),
          h('div', { class: 'setting' }, 'Frame rate', twoWays('Hide', 'Show', 'showFrames')),
          !!controller &&
            h(
              'div',
              { class: 'setting' },
              'Controller shakes',
              twoWays('No', 'Yes', 'rumble', () => this.host.rumble()),
            ),
          h(
            'div',
            { class: 'setting' },
            'Wheel: less turning',
            range('Wheel: less turning', 0.8 - s.steerRange, 0, 0.65, (v) => {
              s.steerRange = 0.8 - v;
            }),
          ),
          h(
            'div',
            { class: 'setting' },
            'Sound',
            range('Sound', s.volume, 0, 1, (v) => {
              s.volume = v;
              this.host.setVolume(v);
            }),
          ),
          !!controller && h('p', {}, controller),
          h(
            'p',
            {},
            'Keyboard: arrows or WASD to drive, Space handbrake, H horn, C camera, F fix the car, R back to the road, Q and E gears, Shift clutch, J and L look around, K look back. You can also drag the world with the mouse.',
          ),
          h('small', {}, `Honk City ${VERSION}${MAP_CREDITS ? ` · Map: ${MAP_CREDITS}` : ''}`),
        ),
      ),
      back,
    );
  }

  /** Which world to drive in. The maps are looked up first, so it opens a moment later. */
  async maps(back: () => void, said = '', added = '') {
    const from = this.el,
      rows = await this.host.maps();
    // Somebody was faster and is on another screen already.
    if (this.el !== from) return;
    // Whoever has just opened a map wants to go there.
    const before = rows.slice(
        0,
        rows.findIndex((m) => m.name === added && !m.here),
      ),
      focus = added ? 1 + before.reduce((n, m) => n + Number(!m.here) + Number(!!m.remove), 0) : 0;
    const again = (text: string, name?: string) => this.maps(back, text, name),
      file = h('input', {
        type: 'file',
        accept: '.json,application/json',
        class: 'hidden',
        onchange: () => {
          const [picked] = file.files ?? [];
          if (!picked) return;
          this.host.addMap(picked).then(
            (name) => again(`✅ ${name} is here. Off you go!`, name),
            (error: Error) => again(`😕 ${error.message}`),
          );
        },
      }),
      busy = !!this.host.jobName();
    this.show(
      h(
        'div',
        { class: 'screen' },
        h(
          'div',
          { class: 'panel' },
          h(
            'div',
            { class: 'row', style: 'justify-content:space-between' },
            h('h2', {}, 'Maps'),
            button('Back', back, 'main'),
          ),
          !!said && h('p', { role: 'status' }, said),
          busy && h('p', {}, 'Your job ends when you go to another map. You keep your coins and cars.'),
          ...rows.map((m) =>
            h(
              'div',
              { class: 'task' },
              h('span', { class: 'icon' }, m.remove || m.name !== 'Honk City' ? '🏡' : '🏙️'),
              h('div', {}, h('b', {}, m.name), h('small', {}, m.about)),
              h(
                'div',
                { class: 'row' },
                m.here ? h('small', {}, 'You are here') : button('Drive there', m.play),
                m.remove && button('Remove', () => this.askToRemove(m, () => this.maps(back))),
              ),
            ),
          ),
          h(
            'div',
            { class: 'row' },
            button('📂 Open a map file…', () => file.click()),
            file,
          ),
          h(
            'small',
            {},
            'A map file is made from OpenStreetMap, with real streets and houses. It stays on this computer. A mouse or the keyboard is needed to choose it.',
          ),
        ),
      ),
      back,
      focus,
    );
  }
  private askToRemove(m: MapRow, back: () => void) {
    this.show(
      h(
        'div',
        { class: 'screen' },
        h(
          'div',
          { class: 'panel' },
          h('h2', {}, `Remove “${m.name}”?`),
          h('p', {}, 'To play it again you need its file. The stars and medals from there are kept.'),
          h(
            'div',
            { class: 'row' },
            button('Keep it', back, 'main'),
            button('Remove it', () => void m.remove?.().then(back, back)),
          ),
        ),
      ),
      back,
    );
  }

  /** The whole island, and ways to get to its places. */
  map(back: () => void) {
    const rows = this.host.places(),
      noJump = this.host.noJump(),
      go = (f: () => void) => () => {
        f();
        this.host.play();
      };
    this.show(
      h(
        'div',
        { class: 'screen' },
        h(
          'div',
          { class: 'panel map-panel' },
          mapPicture(this.host.map()),
          h(
            'div',
            { class: 'places' },
            h(
              'div',
              { class: 'row', style: 'justify-content:space-between' },
              h('h2', {}, 'Map'),
              button('Back', back, 'main'),
            ),
            noJump && h('p', {}, noJump),
            ...rows.map((r) =>
              h(
                'div',
                { class: 'task' },
                h('span', { class: 'icon' }, r.icon),
                h('div', {}, h('b', {}, r.name), h('small', {}, r.about)),
                h(
                  'div',
                  { class: 'row' },
                  r.show && button(`Show me · ${metresText(r.metres)}`, go(r.show)),
                  r.jump && button('⚡ Jump', go(r.jump)),
                ),
              ),
            ),
          ),
        ),
      ),
      back,
    );
  }

  /** Everything there is to do in town, with the way to it. */
  tasks(back: () => void) {
    this.show(
      h(
        'div',
        { class: 'screen' },
        h(
          'div',
          { class: 'panel' },
          h(
            'div',
            { class: 'row', style: 'justify-content:space-between' },
            h('h2', {}, 'Things to do'),
            button('Back', back, 'main'),
          ),
          ...this.host.tasks().map((t) =>
            h(
              'div',
              { class: 'task' },
              h('span', { class: 'icon' }, t.icon),
              h('div', {}, h('b', {}, t.name), h('small', {}, t.about)),
              button(`Show me · ${metresText(t.metres)}`, () => {
                const cancelJob = this.host.cancelJob(),
                  go = () => {
                    cancelJob?.();
                    t.go();
                    this.host.play();
                  };
                if (cancelJob) this.askToStop(t, go, () => this.tasks(back));
                else go();
              }),
            ),
          ),
        ),
      ),
      back,
    );
  }

  /** Somebody who only looks around, or presses the horn once too often, does not lose a job. */
  private askToStop(t: Task, go: () => void, back: () => void) {
    const name = this.host.jobName() ?? 'your job';
    this.show(
      h(
        'div',
        { class: 'screen' },
        h(
          'div',
          { class: 'panel' },
          h('h2', {}, `Stop “${name}”?`),
          h('p', {}, `You are in the middle of it. You keep the coins you have, but the rest of the job is gone.`),
          h(
            'div',
            { class: 'row' },
            button('Keep driving', () => this.host.play(), 'main'),
            button(`Stop it, show me ${t.name}`, go),
          ),
        ),
      ),
      back,
    );
  }

  goals(back: () => void) {
    const s = this.host.save;
    const list = [...GOALS].sort((a, b) => Number(isDone(a, s)) - Number(isDone(b, s)));
    this.show(
      h(
        'div',
        { class: 'screen' },
        h(
          'div',
          { class: 'panel' },
          h(
            'div',
            { class: 'row', style: 'justify-content:space-between' },
            h('h2', {}, `Goals ${s.goals.length}/${GOALS.length}`),
            button('Back', back, 'main'),
          ),
          ...list.map((g) => {
            const [n, max] = g.progress(s),
              done = isDone(g, s);
            return h(
              'div',
              { class: `goal ${done ? 'done' : ''}` },
              h('span', { class: 'icon' }, done ? '✅' : g.icon),
              h(
                'div',
                {},
                g.title,
                !done && !HONK_CITY && g.onlyInHonkCity && h('small', {}, ' · in Honk City'),
                !done && h('div', { class: 'bar' }, h('i', { style: `width:${(100 * n) / max}%` })),
              ),
              h('b', {}, done ? 'Done!' : `${Math.min(n, max)}/${max} · `, !done && coins(g.reward)),
            );
          }),
        ),
      ),
      back,
    );
  }

  /** What was found without being asked to. Not how much there is: that would be half of the fun. */
  surprises(back: () => void) {
    const { found = [], all = false } = this.host.surprises() ?? {},
      row = (icon: string, name: string, text: string) =>
        h(
          'div',
          { class: 'task' },
          h('span', { class: 'icon' }, icon),
          h('div', {}, h('b', {}, name), h('small', {}, text)),
        );
    this.show(
      h(
        'div',
        { class: 'screen' },
        h(
          'div',
          { class: 'panel' },
          h(
            'div',
            { class: 'row', style: 'justify-content:space-between' },
            h('h2', {}, 'Surprises'),
            button('Back', back, 'main'),
          ),
          ...found.map((s) => row(s.icon, s.name, s.text)),
          all
            ? row('🎉', 'You have found them all!', 'Now you know more than most people here.')
            : row('❓', '…', 'There is more out there.'),
        ),
      ),
      back,
    );
  }

  /** `focus` stays where it is when something was bought. */
  garage(focus = 0) {
    const s = this.host.save,
      back = () => this.host.play();
    const again = (f: () => void) => () => {
      f();
      this.host.changed();
      this.garage(this.focus);
    };
    const buy = (price: number, f: () => void) => {
      s.money -= price;
      this.host.coin();
      f();
    };
    this.show(
      h(
        'div',
        { class: 'screen' },
        h(
          'div',
          { class: 'panel' },
          h(
            'div',
            { class: 'row', style: 'justify-content:space-between' },
            h('h2', {}, 'Greasy Garage · ', coins(s.money)),
            button('Drive out', back, 'main'),
          ),
          h('h3', {}, 'Cars'),
          h(
            'div',
            { class: 'cards' },
            ...CAR_SPECS.map((c) => {
              const own = s.cars.includes(c.id),
                using = s.car === c.id;
              return h(
                'button',
                {
                  class: `btn card ${using ? 'on' : ''}`,
                  disabled: !own && s.money < c.price,
                  onclick: again(() => {
                    const take = () => {
                      s.car = c.id;
                      this.host.changeCar();
                    };
                    if (own) take();
                    else
                      buy(c.price, () => {
                        s.cars.push(c.id);
                        take();
                      });
                  }),
                },
                h('b', {}, c.name),
                h('small', {}, c.blurb),
                h('em', {}, using ? 'You drive this one' : own ? 'Take this one' : coins(c.price)),
              );
            }),
          ),
          h('h3', {}, 'Paint (free!)'),
          h(
            'div',
            { class: 'row' },
            ...PAINTS.map((p) =>
              h('button', {
                class: `btn swatch`,
                'aria-label': `${p.name} paint`,
                style: `background:#${p.color.toString(16).padStart(6, '0')}`,
                onclick: again(() => {
                  s.colors[s.car] = p.color;
                  this.host.changeCar();
                }),
              }),
            ),
          ),
          h('h3', {}, 'Horns'),
          h(
            'div',
            { class: 'row' },
            ...HORNS.map((o) => {
              const own = s.horns.includes(o.id);
              return h(
                'button',
                {
                  class: `btn ${s.horn === o.id ? 'on' : ''}`,
                  disabled: !own && s.money < o.price,
                  onclick: again(() => {
                    if (!own) buy(o.price, () => s.horns.push(o.id));
                    s.horn = o.id;
                    this.host.honk(o.id);
                  }),
                },
                own ? o.name : `${o.name} · `,
                !own && coins(o.price),
              );
            }),
          ),
        ),
      ),
      back,
      focus,
    );
  }
}
