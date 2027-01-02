import { clamp } from '../core/math';
import { unpack } from '../rules/backup';
import type { GameKind } from '../rules/games';
import { HUNT_MINUTES } from '../rules/hunt';
import { RELEASES, type Release, releasesSince, VERSION } from '../rules/releases';
import type { Save } from '../rules/save';
import { PLANES, type PlaneId } from '../vehicles/planes';
import { fit, ownsPart, tunedCar, withPart } from '../vehicles/tuningShop';
import { button, h } from './dom';
import { gameScreen, gamesScreen } from './gameScreens';
import { garageScreen } from './garageScreen';
import type { MapRow, PickedPlace, ScreenHost } from './host';
import { goalsScreen, huntScreen, planesScreen, surprisesScreen, tasksScreen } from './listScreens';
import { newsScreen, pauseScreen, titleScreen } from './mainScreens';
import { fromPicture, ICON_REACH, toPicture } from './mapScreen';
import { Menu, PIN_STEP } from './menu';
import { question } from './page';
import { controlsScreen, settingsScreen } from './settingsScreens';
import { codeScreen, togetherScreen } from './togetherScreens';
import { mapScreen, mapsScreen } from './travelScreens';
import { partScreen, tuningScreen } from './tuningScreens';

/** Milliseconds in which a question that comes up while driving hears nothing. */
const QUIET = 900;

/** All menus, and what leads where. How they look is in the files of the screens, and how one moves through them in `Menu`. */
export class Screens extends Menu {
  constructor(
    ui: HTMLElement,
    private readonly host: ScreenHost,
  ) {
    super(ui);
  }

  // ---- The first screen, and the one in the middle of a game -------------------------------------

  /** The first screen. After an update the news comes before it, once. */
  welcome() {
    if (releasesSince(this.host.save.seenVersion).length) this.news(() => this.title());
    else this.title();
  }
  /** What changed in a version. Whoever has seen it is not shown it again. */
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
      newsScreen(release, unseen, back, (r, at) => this.news(back, r, unseen, at)),
      back,
      focus,
    );
    // The button of this version is selected, but the text above it is what somebody asked for.
    this.el?.querySelector('.panel')?.scrollTo(0, 0);
  }
  title() {
    const { save, together } = this.host,
      again = () => this.title();
    this.show(
      titleScreen(save.stats.pizzas + save.stats.taxi > 0, {
        play: () => this.host.play(),
        controls: () => this.controls(again),
        together: together && (() => this.together(again)),
        maps: () => this.maps(again),
        goals: () => this.goals(again),
        news: () => this.news(again),
      }),
    );
  }
  pause() {
    const back = () => this.host.play(),
      again = () => this.pause();
    this.show(
      pauseScreen(this.host, {
        back,
        map: () => this.map(again),
        tasks: () => this.tasks(again),
        games: () => this.games(again),
        together: () => this.together(again),
        goals: () => this.goals(again),
        surprises: () => this.surprises(again),
        settings: () => this.settings(again),
        controls: () => this.controls(again),
      }),
      back,
    );
  }

  // ---- Questions ---------------------------------------------------------------------------------

  /** Another player would like to play something. */
  question({ title, text, answer }: { title: string; text: string; answer(plays: boolean): void }) {
    const say = (plays: boolean) => () => answer(plays);
    this.show(
      question(
        title,
        [text, 'Your job ends when the game begins. With “Not now” you just drive on.'],
        button('👍 Yes, I play', say(true), 'main'),
        button('👎 Not now', say(false)),
      ),
      say(false),
    );
    this.asking = true;
    this.deafUntil = performance.now() + QUIET;
  }
  /** Somebody who only looks around, or presses the horn once too often, does not lose a job. */
  private askToStop(yes: string, go: () => void, back: () => void) {
    this.show(
      question(
        `Stop “${this.host.jobName() ?? 'your job'}”?`,
        ['You are in the middle of it. You keep the coins you have, but the rest of the job is gone.'],
        button('Keep driving', () => this.host.play(), 'main'),
        button(yes, go),
      ),
      back,
    );
  }
  /** Ends the job for something else and drives on, but only after asking. Without a job it goes on at once. */
  private leaveJob(yes: string, leave: () => void, back: () => void) {
    const cancelJob = this.host.cancelJob(),
      go = () => {
        cancelJob?.();
        leave();
        this.host.play();
      };
    if (cancelJob) this.askToStop(yes, go, back);
    else go();
  }
  /** Before something is replaced, one sees both side by side. */
  private takeProgress({ save, when }: { save: Save; when: string }, again: (said?: string) => void) {
    const sum = (s: Save) =>
      `${s.money.toLocaleString('en')} coins · ${s.cars.length} ${s.cars.length === 1 ? 'car' : 'cars'} · ${s.stars.length} stars · ${s.goals.length} goals`;
    this.show(
      question(
        'Load this progress?',
        [
          h('span', {}, h('b', {}, `In the file${when && ` of ${when}`}: `), sum(save)),
          h('span', {}, h('b', {}, 'Here now: '), sum(this.host.save)),
          'What is here now is replaced by the file, and the game starts again.',
        ],
        button('No, keep mine', () => again(), 'main'),
        button('Yes, load the file', () => {
          if (!this.host.startWith(save)) again('😕 This browser has no room for it. Nothing was changed.');
        }),
      ),
      () => again(),
    );
  }
  private askToRemove(m: MapRow, back: (said?: string) => void) {
    const keep = () => back(),
      remove = () => {
        const mine = this.el,
          then = (said: string) => {
            if (this.el === mine) back(said);
          };
        void m.remove?.().then(
          (gone) =>
            then(gone ? `${m.name} is gone.` : `There is a newer file of ${m.name} by now, so it is still here.`),
          () => then(`😕 ${m.name} could not be removed. Try again.`),
        );
      };
    this.show(
      question(
        `Remove “${m.name}”?`,
        ['To play it again you need its file. The stars and medals from there are kept.'],
        button('Keep it', keep, 'main'),
        button('Remove it', remove),
      ),
      keep,
    );
  }

  // ---- Playing -----------------------------------------------------------------------------------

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

  // ---- Settings ----------------------------------------------------------------------------------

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
  controls(back: () => void) {
    this.show(
      controlsScreen(this.host, back, () => this.controls(back)),
      back,
      // Past "Back": who comes here wants to change something.
      1,
    );
    this.devicesChanged = () => this.controls(back);
  }

  // ---- Where to go -------------------------------------------------------------------------------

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
    };
    const { screen, toAdded } = mapsScreen(
      rows,
      { said, added, busy: !!this.host.jobName() },
      {
        back,
        remove: (m) => this.askToRemove(m, (text) => this.maps(back, text)),
        open: (file) =>
          this.host.addMap(file).then(
            ({ id, name }) => again(`✅ ${name} is here. Off you go!`, id),
            (error: Error) => again(`😕 ${error.message}`),
          ),
      },
    );
    this.show(screen, back);
    mine = this.el;
    // Whoever has just opened a map wants to go there.
    if (toAdded) this.focus = this.items().indexOf(toAdded);
    this.mark(false);
  }
  /** `picked` is what somebody has pointed at. With `aiming` the pin follows the arrow keys, the little cross, or the wheel and the pedals. */
  map(back: () => void, picked?: PickedPlace, aiming = false) {
    const spot = toPicture(picked ?? this.host.map()),
      at = (u: number, v: number) => {
        const { x, z } = fromPicture(u, v);
        return this.host.pick(x, z, ICON_REACH);
      },
      again = (place?: PickedPlace, aim = false) => this.map(back, place, aim),
      // Whatever leads somewhere else ends a job, but nobody loses one by pointing at the map.
      go =
        (yes: string, leave: () => void, keep = picked) =>
        () =>
          this.leaveJob(yes, leave, () => again(keep)),
      aim = () => again(picked, true);
    const { screen, pin, place } = mapScreen(
      this.host,
      { picked, aiming },
      {
        back,
        aim,
        point: (u, v) => again(at(u, v)),
        otherMaps: () => this.maps(() => again(picked)),
        forget: () => again(),
        go,
      },
    );
    place(spot);
    this.show(
      screen,
      aiming ? () => again(picked) : back,
      // Whoever has pointed at something wants to go there.
      picked && !aiming && (picked.show || picked.jump) ? '.chosen' : 0,
    );
    if (!aiming) {
      this.takePin = aim;
      return;
    }
    // Whoever has put the pin there wants to go there. With nothing to go to, the map says what is at this place.
    const choose = () => {
      const there = at(spot.u, spot.v);
      if (there.show) go(`Stop it, show me ${there.name}`, there.show, there)();
      else again(there);
    };
    const move = (u: number, v: number) => {
      spot.u = clamp(spot.u + u, 0, 1);
      spot.v = clamp(spot.v + v, 0, 1);
      place(spot);
    };
    this.aiming = {
      key: (k) => {
        if (k === 'back') again(picked);
        else if (k === 'ok') choose();
        else {
          const [u, v] = { prev: [0, -1], up: [0, -1], next: [0, 1], down: [0, 1], left: [-1, 0], right: [1, 0] }[k];
          move(u * PIN_STEP, v * PIN_STEP);
        }
      },
      move,
    };
    pin.scrollIntoView({ block: 'nearest' });
  }
  tasks(back: () => void) {
    this.show(
      tasksScreen(this.host.tasks(), !!this.host.giveUp(), back, (t) => {
        if (t.going) this.host.play();
        else this.leaveJob(`Stop it, show me ${t.name}`, t.go, () => this.tasks(back));
      }),
      back,
    );
  }

  // ---- What there is, and what was reached -------------------------------------------------------

  goals(back: () => void) {
    this.show(goalsScreen(this.host.save, back), back);
  }
  surprises(back: () => void) {
    this.show(surprisesScreen(this.host.surprises(), back), back);
  }
  /** Chosen last, so that it is the first one next time. */
  private huntMinutes?: number = 5;
  hunt(back: () => void) {
    this.show(
      huntScreen(this.host.save.stats, back, (minutes) => () => {
        this.huntMinutes = minutes;
        this.host.startHunt(minutes);
      }),
      back,
      1 + (this.huntMinutes ? HUNT_MINUTES.indexOf(this.huntMinutes) : HUNT_MINUTES.length),
    );
  }

  // ---- What to drive -----------------------------------------------------------------------------

  planes(take: (id: PlaneId) => void) {
    const back = () => this.host.play(),
      last = Math.max(
        0,
        PLANES.findIndex((p) => p.id === this.host.save.plane),
      );
    this.show(planesScreen(back, take), back, 1 + last);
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
  garage() {
    const out = () => this.host.play(),
      panel = () => this.el!.querySelector('.panel')!,
      buttons = () => [...panel().querySelectorAll('button')];
    this.show(
      garageScreen(this.host, {
        out,
        tuning: () => this.tuning(),
        // The garage is drawn again after every choice, but it must not look like that: same place, same button. Counted with
        // those that cannot be pressed, because with less money there are more of them.
        again: (f) => (e) => {
          const at = buttons().indexOf(e.currentTarget as HTMLButtonElement),
            { scrollTop } = panel();
          f();
          this.host.changed();
          this.garage();
          panel().scrollTop = scrollTop;
          this.focus = this.items().indexOf(buttons()[at]);
          this.mark();
        },
      }),
      out,
    );
  }
}
