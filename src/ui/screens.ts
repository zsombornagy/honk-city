import type { HornId } from '../audio/sound';
import { clamp } from '../core/math';
import { clockText, distanceText } from '../core/text';
import type { MenuKey } from '../input/input';
import { unpack } from '../rules/backup';
import type { GameKind } from '../rules/games';
import { GOALS, isDone } from '../rules/goals';
import { HUNT_MINUTES, huntReward } from '../rules/hunt';
import { RELEASES, type Release, releasesSince, VERSION } from '../rules/releases';
import type { Save } from '../rules/save';
import { HORNS, PAINTS } from '../rules/shop';
import { CAR_SPECS, type CarSpec } from '../vehicles/catalog';
import { PLANES, type PlaneId } from '../vehicles/planes';
import { topSpeed } from '../vehicles/topSpeed';
import type { Setup } from '../vehicles/tuning';
import { fit, ownsPart, tunedCar, withPart } from '../vehicles/tuningShop';
import { HONK_CITY, MAP_CREDITS, MAP_NAME } from '../world/plan';
import { button, coins, h, tile } from './dom';
import { type GamesView, gameScreen, gamesScreen } from './gameScreens';
import { loadingTimes } from './loadingTimes';
import { fromPicture, ICON_REACH, type MapView, mapPicture, toPicture } from './mapScreen';
import { otherRow } from './rows';
import { controlsScreen, settingsScreen } from './settingsScreens';
import { codeScreen, type TogetherView, togetherScreen } from './togetherScreens';
import { partScreen, tuningScreen } from './tuningScreens';

export interface Task {
  icon: string;
  name: string;
  about: string;
  metres: number;
  /** This is the job that the player is doing. */
  going: boolean;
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
  /** Only to places that were found, and not away from the police. */
  jump?(): void;
}
export interface PickedPlace extends PlaceRow {
  x: number;
  z: number;
}

/** A map that can be played. */
export interface MapRow {
  /** Empty for Honk City. */
  id: string;
  name: string;
  about: string;
  /** This one is played now. */
  here: boolean;
  play(): void;
  remove?(): Promise<void>;
}

export interface ScreenHost {
  maps(): Promise<MapRow[]>;
  /** Keeps the map of a file. Throws an error with a text for the player. */
  addMap(file: File): Promise<{ id: string; name: string }>;
  /** Nobody can change gears, because there are only the buttons on the screen. */
  onlyFingers(): boolean;
  tasks(): Task[];
  places(): PlaceRow[];
  /** What is at a point of the map: an icon less than `reach` metres away, or else the nearest road. */
  pick(x: number, z: number, reach: number): PickedPlace;
  /** Where the arrow leads, if somebody has chosen that. */
  target(): { icon: string; name: string; forget(): void } | undefined;
  /** Why one cannot jump to a place at the moment. */
  noJump(): string | undefined;
  map(): MapView;
  save: Save;
  changed(): void;
  /** Shows the world behind the menu as it is now. */
  redraw(): void;
  changeCar(): void;
  /** Paints a small picture of a car in its colour, and hands over its address. */
  picture(car: CarSpec, place: HTMLImageElement): void;
  /** The same for a car with exactly these parts. */
  pictureOf(car: CarSpec, place: HTMLImageElement, first?: boolean): void;
  /** Drives around with these parts for a moment, for free, and then comes back into the shop. */
  testDrive(setup: Setup): void;
  honk(id: HornId): void;
  coin(): void;
  play(): void;
  /** Opens the screen where a wheel, a controller or the keyboard is learnt. `back` is where it leads afterwards. */
  setUp(what: 'wheel' | 'controller' | 'keyboard', back: () => void): void;
  /** Whether there is a wheel that was set up, and the name of a game controller that is plugged in. */
  devices(): { wheel: boolean; controller?: string };
  /** A police chase that takes so many minutes, or as long as the player can get away. */
  startHunt(minutes?: number): void;
  /** Undefined when there is no such chase. */
  giveUp(): (() => void) | undefined;
  /** Why one cannot change the car or start a chase now, if there is a reason. */
  garageClosed(): string | undefined;
  garage(): void;
  /** Undefined without a job. */
  cancelJob(): (() => void) | undefined;
  jobName(): string | undefined;
  /** Out of a plane it leads back into the car. */
  backToRoad(): void;
  /** In something else than the car. */
  riding(): boolean;
  setVolume(v: number): void;
  /** Saves a file with all the progress, and returns its name. */
  backUp(): string;
  /** Starts again with the progress of a file. False when this browser keeps nothing. */
  startWith(save: Save): boolean;
  /** What was found out there. Undefined as long as that is nothing: then the menu does not speak of it. */
  surprises(): { found: { icon: string; name: string; text: string }[]; all: boolean } | undefined;
  /** Lets it shake once, to try it. */
  rumble(): void;
  games: GamesView;
  /** Ends the game that this player plays. Undefined without one. */
  stopGame(): (() => void) | undefined;
  /** Undefined on maps of real places: those never leave this computer. */
  together?: TogetherView;
}

/** How far the pin goes over the map with each press of a key, and in a second with the wheel turned all the way. */
const PIN_STEP = 0.02,
  PIN_SPEED = 0.5;

/** Milliseconds in which a question that comes up while driving hears nothing. */
const QUIET = 900;

/** What a button is called, without what it is waiting for. */
const nameOf = (item?: HTMLElement) => item?.dataset.name ?? item?.textContent;

/** One screen at a time over the game. Works with a mouse, the arrow keys and the buttons of the wheel. */
export class Screens {
  private el?: HTMLElement;
  private focus = 0;
  /** Where on the screen the last step to the side ended: up and down keep to that column. */
  private column?: number;
  /** The paddles move the selected slider. */
  private holding = false;
  /** Until then keys do nothing: somebody who honks while a question comes up has not answered it. */
  private deafUntil = 0;
  /** The question of another player is on the screen. */
  asking = false;
  private onBack?: () => void;
  /** While a pin is moved over the map, everything else has to wait. */
  private aiming?: { key(k: MenuKey): void; move(right: number, down: number): void; middle?: number };
  /** On the map: takes the pin into the hand, if it is not there yet. */
  private takePin?: () => void;
  constructor(
    private ui: HTMLElement,
    private host: ScreenHost,
  ) {}

  get open() {
    return !!this.el;
  }

  /** `focus` is what is selected at first: the number of a button, or the first one that is found inside of something. */
  show(el: HTMLElement, onBack?: () => void, focus: number | string = 0) {
    this.close();
    this.el = el;
    this.onBack = onBack;
    this.column = undefined;
    this.ui.append(el);
    this.focus =
      typeof focus === 'number' ? focus : this.items().findIndex((item) => item.matches(`${focus}, ${focus} *`));
    // Enter and the horn choose it, so it has to be in sight. The first one is, and the top of the screen should stay.
    this.mark(this.focus > 0);
    // A click chooses as well.
    el.addEventListener('focusin', (e) => {
      const at = this.items().indexOf(e.target as HTMLElement);
      if (at < 0 || at === this.focus) return;
      this.focus = at;
      this.column = undefined;
      this.holding = false;
      this.mark(false);
    });
  }
  /** A controller was plugged in or is gone, and the screen speaks of it. */
  devicesChanged?: () => void;
  /** Somebody has come or left, or there is something to say about it. */
  togetherChanged?: () => void;
  close() {
    this.asking = false;
    this.devicesChanged = this.togetherChanged = undefined;
    this.el?.remove();
    this.el = undefined;
    this.aiming = this.takePin = undefined;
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
  /** The wheel and the pedals move the pin: see `Input.aim`. */
  point({ x, y }: { x: number; y: number }, dt: number) {
    const { aiming } = this;
    if (!aiming || !dt) return;
    // A wheel does not come back to the middle by itself, so it counts from where it stood when this began.
    aiming.middle ??= x;
    const [right, down] = [x - aiming.middle, y].map((v) => (Math.abs(v) < 0.08 ? 0 : clamp(v, -1, 1)));
    if (right || down) aiming.move(right * PIN_SPEED * dt, down * PIN_SPEED * dt);
  }
  /** The stick of a controller moves the pin at once, without pressing anything first. A small push moves it slowly, for a small place. */
  pointWithStick({ x, y }: { x: number; y: number }, dt: number) {
    const far = Math.hypot(x, y);
    if (far < 0.2 || !dt) return;
    this.takePin?.();
    const fast = PIN_SPEED * 0.8 * far * dt;
    this.aiming?.move(x * fast, y * fast);
  }
  key(k: MenuKey) {
    if (performance.now() < this.deafUntil) return;
    if (this.aiming) {
      this.aiming.key(k);
      return;
    }
    const items = this.items(),
      item = items[this.focus],
      back = k === 'prev' || k === 'left' || k === 'up';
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
    else if (item && (k === 'up' || k === 'down')) {
      const boxes = this.placesOf(items),
        { left, right } = boxes[this.focus];
      this.column ??= (left + right) / 2;
      this.focus = otherRow(boxes, this.focus, back ? -1 : 1, this.column);
      this.moved();
    } else if (items.length) {
      this.focus = (this.focus + (back ? items.length - 1 : 1)) % items.length;
      this.column = undefined;
      this.moved();
    }
  }
  /** Keys have selected something else. */
  private moved() {
    this.mark();
    // The heading is always in sight, so going to its button would not move the rest. Without a mouse nothing else leads to the top.
    const head = this.items()[this.focus]?.closest('.row:first-child'),
      list = head?.parentElement;
    if (list?.matches('.panel, .places')) list.scrollTop = 0;
  }
  /** Where everything is when nothing is scrolled. The heading stays in sight while the rest moves below it, but it belongs above the first row and not in between. */
  private placesOf(items: readonly HTMLElement[]) {
    return items.map((e) => {
      const { left, right, top, bottom } = e.getBoundingClientRect(),
        list = e.closest('.row:first-child')?.parentElement,
        up = list?.matches('.panel, .places') ? list.scrollTop : 0;
      return { left, right, top: top - up, bottom: bottom - up };
    });
  }
  private slide(slider: HTMLInputElement, steps: number) {
    slider.value = String(Number(slider.value) + (steps * (Number(slider.max) - Number(slider.min))) / 10);
    slider.dispatchEvent(new Event('input'));
  }

  /** The first screen. After an update the news comes before it, once. */
  welcome() {
    if (releasesSince(this.host.save.seenVersion).length) this.news(() => this.title());
    else this.title();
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
    // The button of this version is selected, but the text above it is what somebody asked for.
    this.el?.querySelector('.panel')?.scrollTo(0, 0);
  }

  title() {
    const again = this.host.save.stats.pizzas + this.host.save.stats.taxi > 0;
    this.show(
      h(
        'div',
        { class: 'screen title' },
        loadingTimes(),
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
              button('🎮 Controls', () => this.controls(() => this.title())),
              !!this.host.together && button('👥 Play together', () => this.together(() => this.title())),
              button('🌍 Maps', () => this.maps(() => this.title())),
              button('🏆 Goals', () => this.goals(() => this.title())),
              button('🎁 What’s new', () => this.news(() => this.title())),
            ),
          ),
          h(
            'div',
            { class: 'credit' },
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

  /** Only what somebody wants in the middle of a game. Everything that is set once is on the screens behind the last two buttons. */
  pause() {
    const back = () => this.host.play(),
      again = () => this.pause(),
      then = (f: () => void) => () => {
        f();
        back();
      },
      cancelJob = this.host.cancelJob(),
      giveUp = this.host.giveUp(),
      stopGame = this.host.stopGame(),
      closed = this.host.garageClosed();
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
            button('Keep driving', back, 'main large'),
            button(
              this.host.riding() ? '🚗 Back into the car' : '🛟 Back to the road',
              then(() => this.host.backToRoad()),
            ),
            cancelJob && button('✋ Stop this job', then(cancelJob)),
            giveUp && button('🏳️ Give up the chase', then(giveUp)),
            stopGame && button('🏳️ Stop the game', then(stopGame)),
          ),
          h(
            'div',
            { class: 'tiles' },
            tile('🗺️', 'Map', () => this.map(again)),
            tile('📋', 'Things to do', () => this.tasks(again)),
            tile('🚗', 'Cars', () => this.host.garage(), closed),
            tile('🎲', 'Games', () => this.games(again)),
            !!this.host.together && tile('👥', 'Play together', () => this.together(again)),
            tile('🏆', 'Goals', () => this.goals(again)),
            !!this.host.surprises() && tile('🔎', 'Surprises', () => this.surprises(again)),
            tile('⚙️', 'Settings', () => this.settings(again)),
            tile('🎮', 'Controls', () => this.controls(again)),
          ),
          h('small', {}, `Honk City ${VERSION}${MAP_CREDITS ? ` · Map: ${MAP_CREDITS}` : ''}`),
        ),
      ),
      back,
    );
  }
  /** Another player would like to play something. */
  question({ title, text, answer }: { title: string; text: string; answer(plays: boolean): void }) {
    const say = (plays: boolean) => () => answer(plays);
    this.show(
      h(
        'div',
        { class: 'screen' },
        h(
          'div',
          { class: 'panel' },
          h('h2', {}, title),
          h('p', {}, text),
          h('p', {}, 'Your job ends when the game begins. With “Not now” you just drive on.'),
          h('div', { class: 'row' }, button('👍 Yes, I play', say(true), 'main'), button('👎 Not now', say(false))),
        ),
      ),
      say(false),
    );
    this.asking = true;
    this.deafUntil = performance.now() + QUIET;
  }
  /** Several computers in one city. It draws itself again when somebody comes. */
  together(back: () => void, focus = 1) {
    const { together } = this.host;
    if (!together) return;
    const again = () => this.together(back),
      play = () => this.host.play();
    this.show(
      togetherScreen(together, {
        back,
        type: () =>
          this.show(
            codeScreen(again, (code) => {
              again();
              together.join(code);
            }),
            again,
            1,
          ),
        games: () => this.games(again),
        play,
      }),
      back,
      focus,
    );
    this.keepUp(() => this.together(back));
  }
  /**
   * What one can press changes while one looks at it. The same thing has to stay selected, or somebody closes the room who wanted to race.
   */
  private keepUp(drawAgain: () => void) {
    this.togetherChanged = () => {
      const panel = () => this.el?.querySelector('.panel'),
        name = nameOf(this.items()[this.focus]),
        down = panel()?.scrollTop ?? 0;
      drawAgain();
      // The new screen begins at its top, and what is selected may be further down. Nobody should press what they do not see.
      panel()?.scrollTo(0, down);
      const same = this.items().findIndex((item) => nameOf(item) === name);
      if (same >= 0) this.focus = same;
      this.mark();
    };
  }
  /** First the game, then who plays, and then it begins. */
  games(back: () => void) {
    const again = () => this.games(back);
    this.show(
      gamesScreen(
        this.host.games,
        {
          ...this.gameWays(again, back),
          game: (kind) => this.game(kind, again),
          chase: () => this.hunt(again),
        },
        this.host.garageClosed(),
      ),
      back,
      1,
    );
    this.keepUp(again);
  }
  /** The ring of a game leads here. */
  game(kind: GameKind, back: () => void, without = new Set<number>()) {
    const again = () => this.game(kind, back, without);
    this.show(gameScreen(kind, this.host.games, this.gameWays(again, back), without), back, '.start');
    this.keepUp(again);
  }
  /** `again` leads back to the screen from where somebody goes. */
  private gameWays(again: () => void, back: () => void) {
    return {
      back,
      room: () => this.together(again),
      begin: (start: () => void) => {
        const go = () => {
          start();
          this.host.play();
        };
        if (this.host.cancelJob()) this.askToStop('Stop it and play', go, again);
        else go();
      },
    };
  }
  settings(back: () => void, said = '') {
    const again = (text?: string) => this.settings(back, text);
    this.show(
      settingsScreen(this.host, back, {
        news: () => this.news(() => again()),
        said,
        // A page is not told whether the file has really arrived: somebody may have closed the question of the browser.
        saved: () =>
          again(
            `💾 Look for ${this.host.backUp()} in your downloads, and copy it to a safe place. Only when you have seen it there, it is saved.`,
          ),
        noChooser: () => again('🖱️ A mouse or the keyboard is needed to choose a file.'),
        picked: async (file) => {
          const from = this.el,
            text = await file.text().catch(() => undefined),
            found = text === undefined ? { trouble: 'This file could not be read. Try it again.' } : unpack(text);
          // Somebody has gone on to another screen in the meantime.
          if (this.el !== from) return;
          if ('trouble' in found) again(`😕 ${found.trouble}`);
          else this.takeProgress(found, again);
        },
      }),
      back,
      // Whoever has just pressed a button there wants to read the answer beside it.
      said ? '.progress' : 0,
    );
  }
  /** Before something is replaced, one sees both side by side. */
  private takeProgress({ save, when }: { save: Save; when: string }, again: (said?: string) => void) {
    const sum = (s: Save) =>
      `${s.money.toLocaleString('en')} coins · ${s.cars.length} ${s.cars.length === 1 ? 'car' : 'cars'} · ${s.stars.length} stars · ${s.goals.length} goals`;
    this.show(
      h(
        'div',
        { class: 'screen' },
        h(
          'div',
          { class: 'panel' },
          h('h2', {}, 'Load this progress?'),
          h('p', {}, h('b', {}, `In the file${when && ` of ${when}`}: `), sum(save)),
          h('p', {}, h('b', {}, 'Here now: '), sum(this.host.save)),
          h('p', {}, 'What is here now is replaced by the file, and the game starts again.'),
          h(
            'div',
            { class: 'row' },
            button('No, keep mine', () => again(), 'main'),
            button('Yes, load the file', () => {
              if (!this.host.startWith(save)) again('😕 This browser has no room for it. Nothing was changed.');
            }),
          ),
        ),
      ),
      () => again(),
    );
  }
  controls(back: () => void) {
    this.show(
      controlsScreen(this.host, back, () => this.controls(back)),
      back,
      // Past "Back": who comes here wants to change something.
      1,
    );
    this.devicesChanged = () => this.controls(back);
  }

  /** Which world to drive in. The maps are looked up first, so it opens a moment later. */
  async maps(back: () => void, said = '', added = '') {
    const from = this.el,
      rows = await this.host.maps();
    // Somebody was faster and is on another screen already.
    if (this.el !== from) return;
    // Reading a large file takes a while. Whoever has gone on to another screen by then, or drives again, is not called back.
    let mine: HTMLElement | undefined;
    const again = (text: string, id?: string) => {
        if (this.el === mine) void this.maps(back, text, id);
      },
      go = new Map(rows.map((m) => [m, button(m.here ? 'Load it again' : 'Drive there', m.play)])),
      file = h('input', {
        type: 'file',
        accept: '.json,application/json',
        class: 'hidden',
        onchange: () => {
          const [picked] = file.files ?? [];
          if (!picked) return;
          this.host.addMap(picked).then(
            ({ id, name }) => again(`✅ ${name} is here. Off you go!`, id),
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
              h('span', { class: 'icon' }, m.id ? '🏡' : '🏙️'),
              h('div', {}, h('b', {}, m.name), h('small', {}, m.about)),
              h(
                'div',
                { class: 'row' },
                m.here && h('small', {}, 'You are here'),
                // A newer file of the map that is played now only counts after loading.
                (!m.here || m.id === added) && go.get(m)!,
                m.remove && button('Remove', () => this.askToRemove(m, (text) => this.maps(back, text))),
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
    );
    mine = this.el;
    // Whoever has just opened a map wants to go there. By its id, because two villages can have the same name.
    const target = go.get(rows.find((m) => added && m.id === added)!);
    if (target) this.focus = this.items().indexOf(target);
    this.mark(false);
  }
  private askToRemove(m: MapRow, back: (said?: string) => void) {
    const keep = () => back(),
      remove = () => {
        const mine = this.el,
          then = (said: string) => {
            if (this.el === mine) back(said);
          };
        void m.remove?.().then(
          () => then(`${m.name} is gone.`),
          () => then(`😕 ${m.name} could not be removed. Try again.`),
        );
      };
    this.show(
      h(
        'div',
        { class: 'screen' },
        h(
          'div',
          { class: 'panel' },
          h('h2', {}, `Remove “${m.name}”?`),
          h('p', {}, 'To play it again you need its file. The stars and medals from there are kept.'),
          h('div', { class: 'row' }, button('Keep it', keep, 'main'), button('Remove it', remove)),
        ),
      ),
      keep,
    );
  }

  /**
   * The whole world, and ways to get to its places. `picked` is what somebody has pointed at. With `aiming` the pin
   * follows the arrow keys, the little cross, or the wheel and the pedals.
   */
  map(back: () => void, picked?: PickedPlace, aiming = false) {
    const rows = this.host.places(),
      noJump = this.host.noJump(),
      target = this.host.target(),
      view = this.host.map(),
      picture = mapPicture(view),
      pin = h('div', { class: 'pin' }, '📍'),
      spot = toPicture(picked ?? view),
      again = (place?: PickedPlace, aim = false) => this.map(back, place, aim),
      point = (u: number, v: number) => {
        const { x, z } = fromPicture(u, v);
        again(this.host.pick(x, z, ICON_REACH));
      };
    // Whatever leads somewhere else ends a job, but nobody loses one by pointing at the map.
    const go =
      (name: string, f: () => void, keep = picked) =>
      () => {
        const cancelJob = this.host.cancelJob(),
          leave = () => {
            cancelJob?.();
            f();
            this.host.play();
          };
        if (cancelJob) this.askToStop(name, leave, () => again(keep));
        else leave();
      };
    const row = (r: PlaceRow, chosen = false) =>
      h(
        'div',
        { class: `task${chosen ? ' chosen' : ''}` },
        h('span', { class: 'icon' }, r.icon),
        h('div', {}, h('b', {}, r.name), h('small', {}, r.about)),
        h(
          'div',
          { class: 'row' },
          r.show
            ? button(`Show me · ${distanceText(r.metres)}`, go(`Stop it, show me ${r.name}`, r.show))
            : h('small', {}, 'You are here'),
          r.jump && button('⚡ Jump', go(`Stop it, jump to ${r.name}`, r.jump)),
        ),
      );
    const placePin = () => {
      pin.style.left = `${spot.u * 100}%`;
      pin.style.top = `${spot.v * 100}%`;
    };
    placePin();
    pin.classList.toggle('hidden', !picked && !aiming);
    picture.addEventListener('click', (e) => {
      const { left, top, width, height } = picture.getBoundingClientRect();
      point((e.clientX - left) / width, (e.clientY - top) / height);
    });
    this.show(
      h(
        'div',
        { class: 'screen' },
        h(
          'div',
          { class: 'panel map-panel' },
          h('div', { class: 'picture' }, picture, pin),
          h(
            'div',
            { class: 'places' },
            h(
              'div',
              { class: 'row', style: 'justify-content:space-between' },
              h('h2', {}, 'Map'),
              button('Back', back, 'main'),
            ),
            aiming
              ? h(
                  'p',
                  { role: 'status' },
                  h('b', { class: 'for-touch' }, 'Tap a place on the map, then tap “Show me”. '),
                  'Move the pin with the right stick, the arrow keys or the little cross, or steer it: turn the wheel for left and right, gas is up and brake is down. Then press the button that chooses, Enter or the horn, and the round map shows you the way.',
                )
              : h(
                  'div',
                  { class: 'row' },
                  button(
                    this.host.devices().controller
                      ? '📍 Put a pin on the map (right stick)'
                      : '📍 Put a pin on the map',
                    () => again(picked, true),
                  ),
                  button('🌍 Other maps', () => this.maps(() => again(picked))),
                  !!target &&
                    button(`Forget ${target.icon} ${target.name}`, () => {
                      target.forget();
                      again();
                    }),
                ),
            noJump && h('p', { role: 'status' }, noJump),
            !!picked && !aiming && row(picked, true),
            ...rows.map((r) => row(r)),
          ),
        ),
      ),
      aiming ? () => again(picked) : back,
      // Whoever has pointed at something wants to go there.
      picked && !aiming && (picked.show || picked.jump) ? '.chosen' : 0,
    );
    if (!aiming) {
      this.takePin = () => again(picked, true);
      return;
    }
    // Whoever has put the pin there wants to go there. With nothing to go to, the map says what is at this place.
    const choose = () => {
      const { x, z } = fromPicture(spot.u, spot.v),
        place = this.host.pick(x, z, ICON_REACH);
      if (place.show) go(`Stop it, show me ${place.name}`, place.show, place)();
      else again(place);
    };
    const move = (u: number, v: number) => {
      spot.u = clamp(spot.u + u, 0, 1);
      spot.v = clamp(spot.v + v, 0, 1);
      placePin();
    };
    this.aiming = {
      key: (k) => {
        const [u, v] = {
          prev: [0, -1],
          up: [0, -1],
          next: [0, 1],
          down: [0, 1],
          left: [-1, 0],
          right: [1, 0],
          ok: [0, 0],
          back: [0, 0],
        }[k];
        if (k === 'back') again(picked);
        else if (k === 'ok') choose();
        else move(u * PIN_STEP, v * PIN_STEP);
      },
      move,
    };
    pin.scrollIntoView({ block: 'nearest' });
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
          !!this.host.giveUp() && h('p', {}, 'All of this waits until the police chase is over.'),
          ...this.host.tasks().map((t) =>
            h(
              'div',
              { class: 'task' },
              h('span', { class: 'icon' }, t.icon),
              h('div', {}, h('b', {}, t.name), h('small', {}, t.going ? 'You are doing this now.' : t.about)),
              !this.host.giveUp() &&
                button(t.going ? '▶️ Go on with it' : `Show me · ${distanceText(t.metres)}`, () => {
                  if (t.going) {
                    this.host.play();
                    return;
                  }
                  const cancelJob = this.host.cancelJob(),
                    go = () => {
                      cancelJob?.();
                      t.go();
                      this.host.play();
                    };
                  if (cancelJob) this.askToStop(`Stop it, show me ${t.name}`, go, () => this.tasks(back));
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
  private askToStop(yes: string, go: () => void, back: () => void) {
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
            button(yes, go),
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

  /** Chosen last, so that it is the first one next time. */
  private huntMinutes?: number = 5;
  hunt(back: () => void) {
    const { longestHunt, longestRun } = this.host.save.stats,
      start = (minutes?: number) => () => {
        this.huntMinutes = minutes;
        this.host.startHunt(minutes);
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
            h('h2', {}, '🚨 Police chase'),
            button('Back', back, 'main'),
          ),
          h('p', {}, 'How long can you get away? Keep moving: they catch whoever stops, and they find whoever hides.'),
          h(
            'p',
            { class: 'if-room' },
            'The longer it goes on, the more stars you have, and the more they bring: more cars, road blocks, spikes, and at five stars a helicopter.',
          ),
          h(
            'div',
            { class: 'cards' },
            ...HUNT_MINUTES.map((minutes) =>
              h(
                'button',
                {
                  class: 'btn card',
                  onclick: start(minutes),
                },
                h('b', {}, minutes === 1 ? '1 minute' : `${minutes} minutes`),
                h('em', {}, coins(huntReward(minutes))),
                longestHunt >= minutes && h('small', {}, '🏅 Done!'),
              ),
            ),
            h(
              'button',
              { class: 'btn card', onclick: start() },
              h('b', {}, 'As long as I can'),
              h('em', {}, 'They always come back'),
              longestRun > 0 && h('small', {}, `🏅 ${clockText(longestRun)}`),
            ),
          ),
        ),
      ),
      back,
      1 + (this.huntMinutes ? HUNT_MINUTES.indexOf(this.huntMinutes) : HUNT_MINUTES.length),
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

  /** Everything for the car that is driven now. */
  tuning(at: number | string = 1) {
    const s = this.host.save,
      again = (focus?: number | string) => this.tuning(focus);
    this.show(
      tuningScreen(s, {
        back: () => this.garage(),
        picture: (setup, place, first) => this.host.pictureOf(tunedCar(s, setup), place, first),
        open: (shelf, item, button) => {
          if (ownsPart(s, shelf, item)) {
            fit(s, shelf, item);
            this.host.changed();
            this.host.changeCar();
            again(`#${button}`);
            return;
          }
          this.show(
            partScreen(s, shelf, item, {
              back: () => again(`#${button}`),
              picture: (place) => this.host.pictureOf(tunedCar(s, withPart(s, shelf, item)), place),
              tryIt: () => this.host.testDrive(withPart(s, shelf, item)),
              buy: () => {
                if (!fit(s, shelf, item)) return;
                this.host.coin();
                this.host.changed();
                this.host.changeCar();
                again(`#${button}`);
              },
            }),
            () => again(`#${button}`),
            1,
          );
        },
      }),
      () => this.garage(),
      at,
    );
  }
  /** All planes are free: whoever has found the airport should fly, and not save up first. */
  planes(take: (id: PlaneId) => void) {
    const back = () => this.host.play(),
      last = Math.max(
        0,
        PLANES.findIndex((p) => p.id === this.host.save.plane),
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
            h('h2', {}, 'Which plane?'),
            button('Stay in the car', back),
          ),
          h(
            'div',
            { class: 'cards' },
            ...PLANES.map((p) =>
              h(
                'button',
                { class: 'btn card plane', onclick: () => take(p.id) },
                h('span', { class: 'picture' }, p.icon),
                h('b', {}, p.name),
                h('small', {}, p.about),
                h(
                  'small',
                  { class: 'facts' },
                  `🏁 ${Math.round((p.fast * 3.6) / 10) * 10} km/h${p.floats ? ' · 🌊 lands on water' : ''}`,
                ),
                h('em', {}, 'Fly this one'),
              ),
            ),
          ),
        ),
      ),
      back,
      1 + last,
    );
  }
  garage() {
    const s = this.host.save,
      back = () => this.host.play();
    const panel = () => this.el!.querySelector('.panel')!,
      buttons = () => [...panel().querySelectorAll('button')];
    // The garage is drawn again after every choice, but it must not look like that: same place, same button. Counted with
    // those that cannot be pressed, because with less money there are more of them.
    const again = (f: () => void) => (e: Event) => {
      const at = buttons().indexOf(e.currentTarget as HTMLButtonElement),
        { scrollTop } = panel();
      f();
      this.host.changed();
      this.garage();
      panel().scrollTop = scrollTop;
      this.focus = this.items().indexOf(buttons()[at]);
      this.mark();
    };
    const paint = s.colors[s.car] ?? CAR_SPECS.find((c) => c.id === s.car)?.defaultPaint;
    const tooDear = (own: boolean, price: number) => String(!own && s.money < price);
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
              const picture = h('img', { alt: '', width: 300, height: 196 });
              this.host.picture(c, picture);
              return h(
                'button',
                {
                  class: `btn card ${using ? 'on' : ''}`,
                  // It can still be looked at: with a wheel or a controller one would otherwise never get to it.
                  'aria-disabled': tooDear(own, c.price),
                  onclick: again(() => {
                    if (!own && s.money < c.price) return;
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
                picture,
                h('b', {}, c.name),
                h('small', {}, c.blurb),
                h(
                  'small',
                  { class: 'facts' },
                  `🏁 ${Math.floor(topSpeed(c) / 5) * 5} km/h${c.offroad ? ' · 🌱 likes grass' : ''}`,
                ),
                h(
                  'em',
                  {},
                  using ? 'You drive this one' : own ? 'Take this one' : coins(c.price),
                  !own && s.money < c.price && ` · ${(c.price - s.money).toLocaleString('en')} to go`,
                ),
              );
            }),
          ),
          h('h3', {}, 'The tuning shop'),
          h(
            'div',
            { class: 'row' },
            button('🔧 Parts, stripes and hats', () => this.tuning()),
          ),
          h('h3', {}, 'Paint (free!)'),
          !PAINTS.some((p) => p.color === paint) && h('p', {}, 'It has the paint that it came with.'),
          h(
            'div',
            { class: 'row' },
            ...PAINTS.map((p) =>
              h('button', {
                class: `btn swatch ${paint === p.color ? 'on' : ''}`,
                'aria-label': `${p.name} paint`,
                'aria-pressed': String(paint === p.color),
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
                  'aria-disabled': tooDear(own, o.price),
                  onclick: again(() => {
                    if (!own && s.money < o.price) return;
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
    );
  }
}
