import type { Learner } from '../ui/buttonSetup';
import type { Screens } from '../ui/screens';
import type { PlaneId } from '../vehicles/planes';
import type { Setup } from '../vehicles/tuning';
import { HONK_CITY, MAP_NAME } from '../world/plan';
import type { GameContext } from './context';
import type { Dashboard } from './dashboard';
import { inputSetup, type Learnt } from './inputSetup';
import type { JobDirector } from './jobDirector';
import type { Moving } from './moving';
import type { PlayerCar } from './playerCar';
import type { PoliceSystem } from './policeSystem';
import type { TestDrive } from './testDrive';
import type { Question } from './together/matchPlay';
import type { Together } from './together/together';

/** The flight over the city behind the first screen stops after so many seconds without anybody there. */
const TITLE_SECONDS = 45;

interface Parts {
  readonly player: PlayerCar;
  readonly jobs: JobDirector;
  readonly police: PoliceSystem;
  readonly moving: Moving;
  readonly trial: TestDrive;
  readonly together: Together;
  readonly dashboard: Dashboard;
  applySettings(): void;
  flyOff(id: PlaneId): void;
}
/** Is somebody driving, or is a menu open? This decides it, and with it whether the world moves and whether one hears it. */
export class Menus {
  /** False in every menu. */
  playing = false;
  /** Open while keys or buttons are being learnt. */
  private setup?: Learner;
  /** The car stands in a ring with a door, which opens when this frame is done. */
  door?: 'garage' | 'planes' | 'stadium';
  private titleUntil = TITLE_SECONDS;
  /** Somebody drives on. */
  onPlay?: () => void;

  constructor(
    private readonly game: GameContext,
    readonly screens: Screens,
    private readonly parts: Parts,
    /** Lets the loop run again. */
    private readonly wake: () => void,
  ) {}

  get learning() {
    return !!this.setup;
  }
  /** The flight behind the first screen goes on for a while. */
  somebodyIsThere() {
    this.titleUntil = this.game.time + TITLE_SECONDS;
  }
  /** The garage, the planes or the games, if the car stands there. */
  openDoor() {
    const { door } = this;
    this.door = undefined;
    if (!door || !this.playing) return;
    if (door === 'garage') this.openGarage();
    else if (door === 'planes') this.choosePlane();
    else this.chooseGame();
  }

  /** In a menu nothing moves, so nothing is calculated or drawn. Only the title and the wheel set-up go on. */
  get mayRest() {
    return (
      !this.running &&
      !this.setup &&
      !this.parts.moving.dark &&
      (this.game.hud.visible || this.game.time > this.titleUntil)
    );
  }

  /**
   * Cars move. With others in the room that is so behind a menu as well: they drive on, and a car that suddenly stands like a rock in the middle of the road is
   * strange. A plane or a train cannot roll to a stop without its driver, so there everything waits as it does alone.
   */
  get running() {
    return (
      this.playing || (this.parts.together.inCompany && !this.setup && !this.parts.player.ride && this.game.hud.visible)
    );
  }
  /**
   * Another player asks something. It is shown at once, also over a menu or the title, and afterwards one is back where one was. Only the screens for
   * the wheel need all keys for themselves, so there it waits until they are closed.
   */
  private question?: Question;
  private askedIn: 'road' | 'menu' | 'title' = 'road';
  ask(question?: Question) {
    this.question = question;
    if (question) this.showQuestion();
    // It is too late for an answer.
    else if (this.screens.asking) this.afterQuestion();
  }
  private showQuestion() {
    const { question } = this,
      { hud, input } = this.game;
    if (!question || this.screens.asking) return;
    if (this.setup) {
      hud.toast(question.title, 'You can answer when you have closed this.', true, 6);
      return;
    }
    this.askedIn = !hud.visible ? 'title' : this.playing ? 'road' : 'menu';
    this.playing = this.mapOpen = this.garageOpen = false;
    input.forgetMenuKeys();
    this.screens.question({
      ...question,
      answer: (plays) => {
        this.question = undefined;
        question.answer(plays);
        if (plays) this.play();
        else this.afterQuestion();
      },
    });
    this.hear();
    this.wake();
  }
  private afterQuestion() {
    const { askedIn, screens } = this;
    if (askedIn === 'title') screens.title();
    // Another window may have come in front while the question was there.
    else if (askedIn === 'menu' || document.hidden || !document.hasFocus()) screens.pause();
    else this.play();
    this.hear();
  }
  /** The sound stops with the world, whatever has stopped it. On the title and in the garage nothing moves, but one hears what one presses. */
  hear() {
    const { running, garageOpen } = this,
      { hud, sound } = this.game;
    sound.pause(document.hidden || (hud.visible && !running && !garageOpen));
  }
  garageOpen = false;
  /** Whether a new driver has heard where to begin. Once is enough, also after a pause. */
  private greeted = false;

  play() {
    this.screens.close();
    this.setup = undefined;
    this.game.input.learning = false;
    this.playing = true;
    this.mapOpen = this.garageOpen = false;
    this.wake();
    this.game.hud.show();
    this.game.sound.start();
    this.hear();
    // Somebody asked while the screens for the wheel were open.
    this.showQuestion();
    if (!this.playing) return;
    this.onPlay?.();
    if (this.game.save.stats.pizzas === 0 && !this.parts.jobs.current && !this.greeted) {
      this.greeted = true;
      this.game.hud.toast(
        HONK_CITY ? '🍕 Pizza Boing needs a driver!' : `🍕 Somebody in ${MAP_NAME} is hungry!`,
        'Follow the red line on the round map and stop in the glowing ring.',
        false,
        6,
      );
    }
  }
  pause() {
    if (!this.playing) return;
    this.playing = false;
    this.hear();
    this.game.store();
    this.screens.pause();
  }
  /** The map is open because of a button for it, and the same button closes it. */
  private mapOpen = false;
  openMap() {
    if (!this.playing) return;
    this.playing = false;
    this.mapOpen = true;
    this.hear();
    this.game.store();
    this.screens.map(() => this.play());
  }
  /** In the ring of the airport: which one shall it be? */
  private choosePlane() {
    this.playing = false;
    this.hear();
    this.parts.player.stop();
    this.screens.planes((id) => {
      this.game.save.plane = id;
      this.game.store();
      this.play();
      this.parts.flyOff(id);
    });
  }
  /** In front of the stadium: the game with the ball, unless one is going on already. */
  private chooseGame() {
    if (this.parts.together.match.playing) return;
    this.playing = false;
    this.hear();
    this.parts.player.stop();
    this.screens.game('ball', () => this.play());
  }
  /** With parts that are not paid. */
  testDrive(setup: Setup) {
    this.play();
    this.parts.trial.start(setup);
  }
  openGarage() {
    this.parts.trial.stop();
    this.playing = false;
    // Horns can be tried here, so the sound stays on without the engine.
    this.garageOpen = true;
    this.hear();
    this.game.sound.hush();
    this.game.store();
    this.parts.player.stop();
    this.parts.police.leave();
    this.parts.player.repairAtOnce();
    // The display stays behind the garage, and nothing draws it again until the car drives out.
    this.parts.dashboard.purse();
    this.parts.dashboard.gears();
    this.screens.garage();
  }
  /** `back` opens the screen before this one. */
  openSetup(what: Learnt, back: () => void) {
    const { input } = this.game,
      setup = inputSetup(
        this.game,
        what,
        () => {
          this.setup = undefined;
          input.learning = false;
          back();
          this.hear();
          this.showQuestion();
        },
        () => {
          this.parts.applySettings();
          this.game.store();
        },
      );
    if (!setup) {
      back();
      return;
    }
    this.setup = setup;
    this.hear();
    this.wake();
    this.screens.show(setup.root, () => setup.back(), 1);
  }
  /** Keys, buttons and the wheel lead through the menu. False when there is none, and they are for the car. */
  update(dt: number): boolean {
    if (this.setup) this.learn(this.setup, dt);
    else if (this.screens.open) this.useKeys(undefined, dt);
    else return false;
    return true;
  }
  private learn(setup: Learner, dt: number) {
    const { input } = this.game,
      // Before the answer: the key that was chosen must not move through the list that comes after it.
      { movedBy } = setup;
    setup.update(input, dt);
    input.learning = setup.movedBy === 'escape';
    this.screens.refresh();
    if (movedBy === 'all') this.useKeys();
    else {
      // What is still held after an answer has to be let go first.
      input.forgetMenuKeys();
      this.useKeys(input.typedMenuKeys.filter((k) => movedBy === 'keys' || k === 'back'));
    }
  }
  /** From the menu: nobody has to find the garage first. Returns why it is closed at the moment. */
  get garageClosed(): string | undefined {
    if (this.parts.jobs.current) return 'after this job';
    if (this.parts.together.match.playing) return 'after this game';
    if (this.parts.player.ride) return `not in a ${this.parts.player.ride.name}`;
    if (this.parts.police.police.active) return 'not in a police chase';
    return this.parts.moving.dark ? 'in a moment' : undefined;
  }
  /** A chase against the clock, or without an end. */
  startHunt(minutes?: number) {
    if (this.garageClosed) return;
    this.parts.trial.stop();
    this.play();
    this.parts.police.startHunt(minutes);
  }
  useKeys(keys = this.game.input.menuKeys, dt = 0) {
    const { input } = this.game;
    // On a controller the button for the map is a direction of the cross as well, and there it has to move.
    if (this.mapOpen && input.pressed.has('map') && !keys.length) {
      this.play();
      return;
    }
    this.screens.point(input.aim, dt);
    this.screens.pointWithStick(input.pinStick, dt);
    for (const key of keys) {
      this.screens.key(key);
      if (!this.screens.open) break;
    }
  }
}
