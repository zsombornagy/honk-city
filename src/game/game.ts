import * as THREE from 'three';
import { Sound } from '../audio/sound';
import { DAY_MODES, later } from '../core/clock';
import type { CarInput } from '../core/controls';
import { clamp, loudnessAt, pick } from '../core/math';
import { shortName } from '../core/text';
import { timings } from '../core/timings';
import { Effects, Nature } from '../effects';
import { moveAir } from '../graphics/air';
import type { Bindings } from '../input/bindings';
import { Input } from '../input/input';
import { claim } from '../rules/goals';
import { mapTrouble } from '../rules/maps';
import { exchange, load, onSavedElsewhere, progressOn, type Save, store, VIEWS, type View } from '../rules/save';
import { controllerSetup, keyboardSetup, type Learner } from '../ui/buttonSetup';
import { FrameRate } from '../ui/frameRate';
import { Hud } from '../ui/hud';
import { Screens } from '../ui/screens';
import { addTouchControls } from '../ui/touchControls';
import { WheelSetup } from '../ui/wheelSetup';
import { type CarId, type CarSpec, carSpec } from '../vehicles/catalog';
import { extraSamples } from '../vehicles/extras';
import { type PlaneId, planeSpec } from '../vehicles/planes';
import type { Setup } from '../vehicles/tuning';
import { trialText, tunedCar } from '../vehicles/tuningShop';
import { wreckSamples } from '../vehicles/wreck';
import { wreckParts } from '../vehicles/wreckParts';
import type { City } from '../world/city';
import { type Colliders, makeColliders } from '../world/colliders';
import { CountryTraffic } from '../world/countryTraffic';
import { ON_THE_ROAD } from '../world/driver';
import { addIslandColliders } from '../world/island';
import { LooseThings } from '../world/looseThings';
import { type MovingBody, wholeOf } from '../world/motion';
import { People } from '../world/people';
import {
  atHonkCity,
  BLOCKS,
  CITY_HALF,
  HONK_CITY,
  inBigTown,
  LANE,
  type Layout,
  land,
  MAP_ID,
  MAP_NAME,
  makeGround,
  NETWORK,
  onField,
  PITCH,
  type PropKind,
  planCountry,
  roadAt,
  type Stand,
  seaside,
} from '../world/plan';
import { PROPS } from '../world/propKinds';
import { Props } from '../world/props';
import { Traffic } from '../world/traffic';
import { Bowling } from './bowling';
import { CameraRig } from './cameraRig';
import type { GameContext } from './context';
import { Explorer } from './explorer';
import { JobDirector } from './jobDirector';
import { GameLoop } from './loop';
import { Navigator } from './navigator';
import { NearMissSystem } from './nearMissSystem';
import { NightLights } from './nightLights';
import { type Paintable, PaintGun } from './paintGun';
import { PlayerCar } from './playerCar';
import { PoliceSystem } from './policeSystem';
import { Portraits } from './portraits';
import { Rides } from './rides';
import { makeScreenHost } from './screenHost';
import { StadiumBall } from './stadiumBall';
import type { Stage } from './stage';
import { StarHunt } from './starHunt';
import { SHARED_DEPTH, Stunts } from './stunts';
import { Surprises } from './surprises';
import { ThiefSystem } from './thiefSystem';
import type { Question } from './together/matchPlay';
import { Together } from './together/together';

/** Seconds for a test drive with parts that are not paid. */
const TEST_DRIVE = 45;
/** Seconds without a picture after which nobody can have been driving. */
const ASLEEP = 3;
/** The flight over the city behind the first screen stops after so many seconds without anybody there. */
const TITLE_SECONDS = 45;
const OUCH = ['Whoa!', 'Hey!', 'Wheee!', 'My ice cream!', 'Boing!', 'Watch out!', 'Again! Again!'];

/**
 * Puts the parts together and decides in which order they work. What the parts do is in the parts: this file
 * only knows when the game is played, paused or shown for the first time, and what happens in a frame.
 */
export class Game implements GameContext {
  readonly save = load();
  readonly progress = progressOn(this.save, MAP_ID);
  readonly layout: Layout;
  readonly ground: ReturnType<typeof makeGround>;
  readonly obstacles: Colliders;
  readonly loose: LooseThings;
  readonly sound = new Sound(tunedCar(this.save).engine);
  readonly input = new Input();
  readonly hud: Hud;
  readonly effects: Effects;
  time = 0;

  readonly player: PlayerCar;
  readonly traffic = new Traffic(HONK_CITY ? 16 : 0);
  readonly countryTraffic = new CountryTraffic(18);
  readonly people: People;
  readonly props: Props;
  readonly camera: CameraRig;
  readonly jobs: JobDirector;
  readonly police: PoliceSystem;
  readonly thief: ThiefSystem;
  private readonly nearMisses: NearMissSystem;
  readonly navigator: Navigator;
  readonly loop: GameLoop;
  readonly nightLights: NightLights;
  private readonly stunts: Stunts;
  private readonly bowling: Bowling;
  private readonly stars: StarHunt;
  readonly explorer: Explorer;
  readonly surprises: Surprises;
  /** Only where there are an airport and a railway. */
  readonly rides?: Rides;
  /** The ball in the stadium. Not on maps of real places. */
  readonly ball: StadiumBall;
  /** What the planes shoot. */
  readonly paint: PaintGun;
  /** Other computers that play in the same world. Does nothing until somebody opens a room. */
  readonly together: Together;
  /** Leaves in the wind, butterflies and birds. */
  readonly nature: Nature;
  readonly screens: Screens;
  private readonly frameRate: FrameRate;

  /** False in every menu. */
  playing = false;
  /** Open while keys or buttons are being learnt. */
  private setup?: Learner;
  /** The car stands at the garage: the door opens when this frame is done. */
  private atGarage = false;
  /** It stands at the planes. */
  private atPlanes = false;
  /** It stands in front of the stadium. */
  private atStadium = false;
  /** The game was played in another tab since, so this one must not save any more. */
  private outdated = false;
  /** The pictures of the cars in the garage. */
  readonly portraits: Portraits;
  /** While the picture is blue and the car is put back on the road. */
  rescuing = false;
  private titleUntil = TITLE_SECONDS;
  private hintPause = 0;

  constructor(
    readonly stage: Stage,
    private readonly ui: HTMLElement,
    readonly city: City,
  ) {
    this.layout = city.layout;
    this.portraits = new Portraits(this.stage);
    this.ground = makeGround(this.layout);
    this.effects = new Effects(this.ground);
    this.obstacles = makeColliders(this.layout);
    addIslandColliders(this.obstacles);
    this.nature = new Nature(this.ground, (x, z, r, y) => this.obstacles.hit(x, z, r, y));
    this.loose = new LooseThings(this.obstacles, city.loose, this.ground);
    this.hud = new Hud(ui, this.layout);
    this.frameRate = new FrameRate(this.stage.card);
    this.hud.root.append(this.frameRate.root);
    this.people = new People(this.layout, HONK_CITY ? 60 : 0, this.ground, (x, z, r, y) =>
      this.obstacles.hit(x, z, r, y),
    );
    this.props = new Props([...this.layout.props, ...planCountry().props], (x, z, y) =>
      Math.max(this.ground.height(x, z, y), this.ground.waterLevel(x, z)),
    );
    this.stage.scene.add(
      city.group,
      this.nature.group,
      this.people.group,
      this.props.group,
      this.traffic.group,
      this.countryTraffic.group,
      this.effects.group,
      this.loose.group,
    );

    this.player = new PlayerCar(this);
    this.camera = new CameraRig(this, this.player);
    this.jobs = new JobDirector(this, this.player);
    // Everybody on the roads who drives calmly
    const traffic = () => [...this.traffic.cars, ...this.countryTraffic.cars.filter((d) => d.mesh.root.visible)];
    this.police = new PoliceSystem(this, this.player, traffic);
    this.thief = new ThiefSystem(this, this.player, this.jobs, traffic);
    this.nearMisses = new NearMissSystem(this, this.player, traffic);
    this.navigator = new Navigator(this, this.player, this.jobs, this.police.police);
    this.nightLights = new NightLights(this, this);
    this.stunts = new Stunts(this, this.player);
    this.bowling = new Bowling(this);
    this.stars = new StarHunt(this, this.player);
    this.explorer = new Explorer(this, this.player, this.jobs);
    this.surprises = new Surprises(this, this.player);
    if (city.island.crossings)
      this.rides = new Rides(this, this.player, {
        crossings: city.island.crossings,
        cars: () =>
          [...this.countryTraffic.cars, ...[...this.police.police.cars, this.thief.thief.car].filter((c) => c.visible)]
            .map(({ x, y, z, yaw, mesh: { spec } }) => ({ x, y, z, yaw, length: spec.length, width: spec.width }))
            .concat(this.together.onRails),
      });
    this.paint = new PaintGun(this, this.player, {
      plane: () => (this.rides?.plane.aboard ? this.rides.plane.plane : undefined),
      around: () => this.paintable,
      balloons: () => this.rides?.plane.balloons.targets ?? [],
      tell: (message) => this.together.tell(message),
      counts: (who) => this.together.match.paintCounts(who),
    });
    this.ball = new StadiumBall(
      this,
      this.player,
      {
        cars: () => this.together.kickers,
        leads: () => this.together.leads,
        match: () => {
          const { state } = this.together.match;
          if (state?.game !== 'ball') return undefined;
          const { phase, id } = state;
          return {
            id,
            counts: phase === 'ready' || phase === 'run',
            plays: phase === 'ask' || this.together.match.playing,
          };
        },
        waits: () => this.together.match.state?.game === 'ball' && this.together.match.state.phase === 'ready',
        away: () => this.together.match.arena,
        tell: (message) => this.together.tell(message),
      },
      city.island.audience,
    );
    this.player.paintwork = { spots: () => this.paint.spots, clean: () => this.paint.clean() };
    this.together = new Together(this, this.togetherParts());
    this.screens = new Screens(ui, makeScreenHost(this));
    this.together.onChange = () => {
      this.screens.togetherChanged?.();
      // Somebody has come: the world goes on behind this menu now. Or the last one has gone.
      if (!this.mayRest) this.loop.wake();
      this.hear();
    };
    this.loop = new GameLoop({
      mayRest: () => this.mayRest,
      // Behind the wheel set-up nothing is drawn, and a change of the size would wipe the picture away.
      simplify: () => !!this.setup || this.stage.simplify(),
      frame: (seconds) => this.frame(seconds),
      rest: () => this.hear(),
      drawStill: () => {
        this.player.atThisMoment(() => this.showWorld(0));
        this.camera.draw();
      },
      listen: () => {
        this.input.poll(0.1);
        this.useMenuKeys(undefined, 0.1);
        return this.input.pads.length > 0;
      },
    });

    const { x, y, z, yaw } = this.layout.start;
    this.player.physics.place(x, z, yaw, y);
    this.camera.snap();
    this.applySettings();
    this.connectParts();
    this.listenToBrowser();
    this.screens.welcome();
    const trouble = mapTrouble();
    if (trouble) this.hud.toast('🗺️ The map could not be opened', trouble, false, 8);
    this.stage.resize();
  }

  /** Prepares the graphics card, draws the first picture and lets the game run. */
  async start() {
    this.city.island.paint(this.stage.renderer);
    this.advance(1 / 60);
    timings.done('First moment of the game');
    const samples = wreckSamples();
    samples.add(...extraSamples());
    const island = this.city.island.samples();
    this.stage.scene.add(samples, island);
    const ready = this.stage.prepare();
    timings.done('Handing out shaders');
    // Everything for the first crash, because in the middle of it there is no time. Now, because the graphics card is busy anyway.
    // The other cars in the garage follow when somebody takes them.
    for (const id of new Set<CarId>([...ON_THE_ROAD, this.save.car])) wreckParts(carSpec(id));
    wreckParts(tunedCar(this.save));
    timings.done('Sawing cars into pieces');
    await ready;
    timings.done('Waiting for shaders');
    samples.removeFromParent();
    // Somebody may switch to the view from inside: draw it once now, so that it does not stutter then.
    this.camera.drawMirror();
    this.player.mesh.sitInside(false);
    this.camera.draw();
    // Only now, because shadows are learnt while drawing.
    island.removeFromParent();
    timings.done('First picture');
    this.sound.load();
    this.loop.wake();
    // Long before somebody opens the garage
    void this.portraits.prepare(this.player.spec);
  }
  /** Starts again with the progress of a file. What this game knows must not be written over it on the way out. */
  startWith(save: Save): boolean {
    if (!exchange(save)) return false;
    this.outdated = true;
    location.reload();
    return true;
  }
  store() {
    if (this.outdated) return;
    this.notKept = !store(this.save);
    this.tellIfNotKept();
  }
  private notKept = false;
  private toldNotKept = false;
  /** Once, and when somebody can see it: not behind a menu. */
  private tellIfNotKept() {
    if (!this.notKept || this.toldNotKept || !this.playing) return;
    this.toldNotKept = true;
    this.hud.toast('💾 This browser keeps no progress', 'You can play, but next time you start again.', false, 6);
  }
  /** Somebody who has only fingers on a screen could not shift, and not even drive backwards. The choice itself is kept. */
  private chooseGears() {
    this.player.physics.gearbox.mode = this.input.fingers ? 'auto' : this.save.gearMode;
  }
  applySettings() {
    this.chooseGears();
    this.input.bindings = this.save.bindings;
    this.input.keyChoices = this.save.keys;
    this.input.buttonChoices = this.save.buttons;
    this.input.steerRange = this.save.steerRange;
    this.input.shakes = this.save.rumble;
    this.sound.setVolume(this.save.volume);
    this.frameRate.show(this.save.showFrames);
    const { save, together } = this,
      hour = DAY_MODES[save.dayMode]?.hour;
    save.hour = hour ?? save.hour;
    // Whoever has opened the room has the time of day of everybody.
    if (save.dayMode !== this.chosenDay) together.setDay(hour ?? together.hour ?? save.hour, save.dayMode === 'passes');
    this.chosenDay = save.dayMode;
  }
  private chosenDay = this.save.dayMode;
  /** What is seen in the sky: that of everybody who plays together, or the own one. */
  get hour() {
    return this.together.hour ?? this.save.hour;
  }

  // ---- Connections ------------------------------------------------------------------------------

  private connectParts() {
    const { hud, sound, jobs, navigator } = this;
    hud.menuButton.onclick = () => this.pause();
    hud.map.onclick = () => this.openMap();
    hud.fixButton.onclick = () => this.player.repair();
    jobs.onPlane = () => {
      this.atPlanes = true;
    };
    jobs.onStadium = () => {
      this.atStadium = true;
    };
    jobs.onTrain = (station) => {
      const { trainDriver } = this.together;
      if (trainDriver) {
        hud.toast('🚂 The train has a driver already', `It is the ${trainDriver}.`);
        return;
      }
      this.changeSeat(() => {
        this.police.leave();
        this.rides?.train.board(station);
      });
    };
    this.navigator.extraPins = () => [...(this.rides?.pins ?? []), ...this.together.pins];
    jobs.onGarage = () => {
      this.atGarage = true;
    };
    jobs.onChange = (job) => {
      if (job) this.endTrial();
      this.thief.jobChanged(job);
      if (job) navigator.refresh();
      else navigator.clear();
    };
    this.stunts.onSwim = () => {
      this.together.swam();
      this.police.swim();
      this.rescue();
    };
    this.people.onOuch = (x, y, z, hit) => {
      const loud = this.loudness(x, z);
      if (loud <= 0) return;
      if (hit) sound.boing(loud);
      else sound.pop(loud);
      if (hit || Math.random() < 0.5) hud.say(pick(OUCH), new THREE.Vector3(x, y, z), 1.6);
    };
    this.props.onKnock = (kind) => this.knock(kind);
    this.props.onGone = ({ kind, x, z }) => {
      if (kind === 'bench') this.people.benchGone(x, z);
    };
    this.traffic.onHonk = this.countryTraffic.onHonk = (x, z) => {
      const loud = this.loudness(x, z);
      if (loud > 0) sound.horn('beep', 0.35 * loud);
    };
  }
  private loudness(x: number, z: number) {
    const { physics } = this.player;
    return loudnessAt(Math.hypot(x - physics.x, z - physics.z));
  }
  /** What playing together needs from the rest of the game. */
  private togetherParts() {
    const game = this;
    return {
      player: this.player,
      jobs: this.jobs,
      police: this.police,
      traffic: this.traffic,
      countryTraffic: this.countryTraffic,
      train: this.rides?.train,
      paint: this.paint,
      ball: this.ball,
      get running() {
        return game.running;
      },
      gather: (place: Stand, flying: boolean) => this.gather(place, flying),
      ask: (question?: Question) => this.ask(question),
      leaveRide: () => this.rides?.leave(),
      cheer: (x: number, z: number) => this.people.cheer(x, z),
    };
  }
  private knock(kind: PropKind) {
    const {
        sound,
        save: { stats },
      } = this,
      { sound: noise } = PROPS[kind];
    stats.knocked++;
    if (kind === 'pin') {
      stats.pins++;
      this.bowling.pinFell();
    }
    if (kind === 'hydrant') {
      stats.hydrants++;
      sound.splash();
    }
    if (noise === 'quack') sound.horn('duck', 0.6);
    else sound.knock(noise === 'metal');
  }
  private listenToBrowser() {
    const { hud, input, loop, sound } = this;
    addEventListener('resize', () => {
      this.stage.resize();
      loop.drawStill();
    });
    addEventListener('keydown', () => {
      this.titleUntil = this.time + TITLE_SECONDS;
      loop.listen();
    });
    addEventListener('pointermove', () => {
      if (hud.visible) return;
      this.titleUntil = this.time + TITLE_SECONDS;
      loop.wake();
    });
    // Browsers only allow sound after a click or a key.
    input.onFirstKey = () => sound.start();
    addEventListener('pointerdown', () => sound.start());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.pause();
        this.store();
      } else loop.listen();
      this.hear();
    });
    // Another window came in front, for example the one that says that the time at the computer is over for today.
    addEventListener('blur', () => this.pause());
    // Two tabs with one save: the one that was played last is right, and the other one starts again from there.
    const catchUp = () => {
      if (this.outdated && !document.hidden && document.hasFocus()) location.reload();
    };
    onSavedElsewhere(() => {
      this.outdated = true;
      this.pause();
      catchUp();
    });
    addEventListener('focus', catchUp);
    document.addEventListener('visibilitychange', catchUp);
    addEventListener('gamepadconnected', (e) => {
      // A controller stays unknown until somebody presses a button. That press only says hello and chooses nothing.
      if (!this.playing) {
        input.poll(0);
        input.forgetMenuKeys();
      }
      loop.listen();
      const { id, mapping } = e.gamepad,
        ready = mapping === 'standard' && this.save.bindings?.steer?.id !== id;
      this.screens.devicesChanged?.();
      hud.toast(
        '🎮 Connected',
        ready ? 'Ready to drive. Controls in the menu shows what its buttons do.' : shortName(id),
      );
    });
    addEventListener('gamepaddisconnected', (e) => {
      const { id } = e.gamepad,
        wheel = this.save.bindings?.steer?.id === id;
      this.screens.devicesChanged?.();
      // The one in the hands of the player: its battery is empty, or somebody fell over the cable.
      if (!wheel && input.controller !== id) return;
      this.pause();
      hud.toast(wheel ? '🎮 The wheel is unplugged' : '🎮 The controller is gone');
    });
    addTouchControls(this.ui, hud.root, input);
  }

  // ---- Playing and menus ------------------------------------------------------------------------

  /** In a menu nothing moves, so nothing is calculated or drawn. Only the title and the wheel set-up go on. */
  private get mayRest() {
    return !this.running && !this.setup && !this.rescuing && (this.hud.visible || this.time > this.titleUntil);
  }

  /**
   * Cars move. With others in the room that is so behind a menu as well: they drive on, and a car that suddenly stands like a rock in the middle of the road is
   * strange. A plane or a train cannot roll to a stop without its driver, so there everything waits as it does alone.
   */
  private get running() {
    return this.playing || (this.together.inCompany && !this.setup && !this.player.ride && this.hud.visible);
  }
  /**
   * Another player asks something. It is shown at once, also over a menu or the title, and afterwards one is back where one was. Only the screens for
   * the wheel need all keys for themselves, so there it waits until they are closed.
   */
  private question?: Question;
  private askedIn: 'road' | 'menu' | 'title' = 'road';
  private ask(question?: Question) {
    this.question = question;
    if (question) this.showQuestion();
    // It is too late for an answer.
    else if (this.screens.asking) this.afterQuestion();
  }
  private showQuestion() {
    const { question, hud, input } = this;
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
    this.loop.wake();
  }
  private afterQuestion() {
    const { askedIn, screens } = this;
    if (askedIn === 'title') screens.title();
    else if (askedIn === 'menu' || document.hidden) screens.pause();
    else this.play();
    this.hear();
  }
  /** The sound stops with the world, whatever has stopped it. On the title and in the garage nothing moves, but one hears what one presses. */
  private hear() {
    const { running, garageOpen, hud } = this;
    this.sound.pause(document.hidden || (hud.visible && !running && !garageOpen));
  }
  private garageOpen = false;
  /** Whether a new driver has heard where to begin. Once is enough, also after a pause. */
  private greeted = false;

  play() {
    this.screens.close();
    this.setup = undefined;
    this.input.learning = false;
    this.playing = true;
    this.mapOpen = this.garageOpen = false;
    this.loop.wake();
    this.hud.show();
    this.sound.start();
    this.hear();
    // Somebody asked while the screens for the wheel were open.
    this.showQuestion();
    if (!this.playing) return;
    this.tellIfNotKept();
    if (this.save.stats.pizzas === 0 && !this.jobs.current && !this.greeted) {
      this.greeted = true;
      this.hud.toast(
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
    this.store();
    this.screens.pause();
  }
  /** The map is open because of a button for it, and the same button closes it. */
  private mapOpen = false;
  openMap() {
    if (!this.playing) return;
    this.playing = false;
    this.mapOpen = true;
    this.hear();
    this.store();
    this.screens.map(() => this.play());
  }
  /** In the ring of the airport: which one shall it be? */
  private choosePlane() {
    this.playing = false;
    this.hear();
    this.player.stop();
    this.screens.planes((id) => {
      this.save.plane = id;
      this.store();
      this.play();
      this.flyOff(id);
    });
  }
  /** In front of the stadium: the game with the ball, unless one is going on already. */
  private chooseGame() {
    if (this.together.match.playing) return;
    this.playing = false;
    this.hear();
    this.player.stop();
    this.screens.game('ball', () => this.play());
  }
  private flyOff(id: PlaneId) {
    this.changeSeat(() => {
      this.police.leave();
      this.rides?.plane.board(id);
    });
  }
  /** Seconds that are left of a test drive. */
  private trial = 0;
  /** With parts that are not paid. Nothing of it is saved. */
  testDrive(setup: Setup) {
    this.player.trial = setup;
    this.player.change();
    this.trial = TEST_DRIVE;
    this.play();
    const { title, text } = trialText(this.save, setup);
    this.hud.toast(`🏁 Test drive: ${title}`, text, true, 5);
  }
  /** Back to the parts that are paid. Also when the player does something else: a part on trial goes into no race, no plane and no chase. */
  private endTrial() {
    if (!this.player.trial) return;
    this.trial = 0;
    this.player.trial = undefined;
    this.player.change();
  }
  private countTrial(dt: number) {
    // Behind a menu it waits, also when the world goes on for friends.
    if (!this.player.trial || !this.playing) return;
    const before = Math.ceil(this.trial);
    this.trial = Math.max(0, this.trial - dt);
    const now = Math.ceil(this.trial);
    if (now !== before && now > 0 && now <= 5) this.sound.tick();
    if (this.trial) {
      const { title, text } = trialText(this.save, this.player.trial);
      this.hud.showJob(`${title} · ${now}`, text, { time: this.trial / TEST_DRIVE });
      return;
    }
    this.endTrial();
    // In the middle of a job or a chase nobody wants to stand in a shop.
    if (this.garageClosed) return;
    this.openGarage();
    this.screens.tuning();
  }
  openGarage() {
    this.endTrial();
    this.playing = false;
    // Horns can be tried here, so the sound stays on without the engine.
    this.garageOpen = true;
    this.hear();
    this.sound.hush();
    this.store();
    this.player.stop();
    this.police.leave();
    this.player.repairAtOnce();
    // The display stays behind the garage, and nothing draws it again until the car drives out.
    this.showPurse();
    this.drawGears();
    this.screens.garage();
  }
  /** The screen for the wheel, the controller or the keys. `back` opens the one before it. */
  openSetup(what: 'wheel' | 'controller' | 'keyboard', back: () => void) {
    const { save, input } = this,
      { connectedController } = input,
      finish = () => {
        this.setup = undefined;
        input.learning = false;
        back();
        this.hear();
        this.showQuestion();
      },
      keep = () => {
        this.applySettings();
        this.store();
      };
    let setup: Learner;
    if (what === 'wheel') setup = this.wheelSetup(finish, keep);
    else if (what === 'keyboard')
      setup = keyboardSetup(
        save.keys,
        input,
        (keys) => {
          save.keys = keys;
          keep();
        },
        finish,
      );
    else if (connectedController !== undefined)
      setup = controllerSetup(
        connectedController,
        save.buttons,
        (buttons) => {
          save.buttons = buttons;
          keep();
        },
        finish,
      );
    else {
      // It was unplugged a moment ago.
      back();
      return;
    }
    this.setup = setup;
    this.hear();
    this.loop.wake();
    this.screens.show(setup.root, () => setup.back(), 1);
  }
  private wheelSetup(finish: () => void, store: () => void) {
    const { save } = this,
      hasStick = (b?: Bindings) => Object.keys(b?.gears ?? {}).length > 0;
    const keep = (bindings: Bindings) => {
      // Who has a new gear stick wants to use it. Later it is a choice in the settings.
      if (hasStick(bindings) && !hasStick(save.bindings) && save.gearMode === 'auto') save.gearMode = 'stick';
      save.bindings = bindings;
      store();
    };
    return new WheelSetup(
      save.bindings,
      () => save.steerRange,
      (bindings) => {
        if (bindings) {
          if (hasStick(bindings) && save.gearMode === 'auto') save.gearMode = 'stick';
          keep(bindings);
        }
        finish();
      },
      keep,
    );
  }
  private updateSetup(setup: Learner, dt: number) {
    const { input } = this,
      // Before the answer: the key that was chosen must not move through the list that comes after it.
      { movedBy } = setup;
    setup.update(input, dt);
    input.learning = setup.movedBy === 'escape';
    this.screens.refresh();
    if (movedBy === 'all') this.useMenuKeys();
    else {
      // What is still held after an answer has to be let go first.
      input.forgetMenuKeys();
      this.useMenuKeys(input.typedMenuKeys.filter((k) => movedBy === 'keys' || k === 'back'));
    }
  }
  /** From the menu: nobody has to find the garage first. Returns why it is closed at the moment. */
  get garageClosed(): string | undefined {
    if (this.jobs.current) return 'after this job';
    if (this.together.match.playing) return 'after this game';
    if (this.player.ride) return `not in a ${this.player.ride.name}`;
    if (this.police.police.active) return 'not in a police chase';
    return this.rescuing ? 'in a moment' : undefined;
  }
  /** A chase against the clock. It ends by itself, or in the menu. */
  startHunt(minutes: number) {
    if (this.garageClosed) return;
    this.endTrial();
    this.play();
    this.police.startHunt(minutes);
  }
  /** Puts the car back on the nearest road, because the player wants it. Not when the police have a hold of the car: that would be a way out of their hands. */
  backToRoad() {
    if (this.player.ride) this.changeSeat(() => this.rides?.leave());
    else if (this.player.fights) this.hud.toast('💥 Nobody leaves the derby!', 'You can stop the game in the menu.');
    else if (this.police.police.caught > 0 || this.together.match.held) this.hud.toast('👮 Not while they have you!');
    else this.rescue();
  }
  /** From the car into something else, or back, behind a dark screen. */
  private changeSeat(change: () => void) {
    if (this.rescuing) return;
    this.endTrial();
    this.rescuing = true;
    void this.hud.blink(() => {
      change();
      this.land();
    });
  }
  rescue() {
    if (this.rescuing) return;
    this.rescuing = true;
    void this.hud.blink(() => {
      const c = this.player.physics;
      if (!atHonkCity(c.x, c.z)) {
        const { edge, s } = NETWORK.nearest(c),
          // Not into the middle of a crossing, and never back into the water.
          place = NETWORK.along(
            edge,
            clamp(s, Math.min(14, edge.length / 2), Math.max(edge.length - 14, edge.length / 2)),
          ),
          way = !edge.road?.oneWay && Math.sin(c.yaw) * place.dx + Math.cos(c.yaw) * place.dz < 0 ? -1 : 1,
          [dx, dz] = [place.dx * way, place.dz * way];
        c.place(place.x - dz * edge.lane, place.z + dx * edge.lane, Math.atan2(dx, dz), place.y + 0.5);
        this.land();
        return;
      }
      const nearest = (v: number) => roadAt(clamp(Math.round((v + CITY_HALF) / PITCH), 0, BLOCKS));
      const roadX = nearest(c.x),
        roadZ = nearest(c.z),
        limit = CITY_HALF - 14;
      if (Math.abs(c.x - roadX) < Math.abs(c.z - roadZ)) c.place(roadX - LANE, clamp(c.z, -limit, limit), 0);
      else c.place(clamp(c.x, -limit, limit), roadZ + LANE, Math.PI / 2);
      this.land();
    });
  }
  /** A game with others begins: out of whatever this player does, and to the start. */
  private gather(place: Stand, flying = false) {
    const { player, jobs, police } = this;
    // Nobody drives while another window is in front. The car is brought there all the same.
    if (!this.playing && !document.hidden) this.play();
    this.endTrial();
    if (jobs.current) jobs.end('Job cancelled');
    jobs.destination = undefined;
    police.leave();
    if (player.ride) this.rides?.leave();
    player.repairAtOnce();
    this.rescuing = false;
    if (flying)
      this.changeSeat(() => {
        // The screen may have been dark already because this player was just getting into the train.
        if (this.player.ride) this.rides?.leave();
        this.rides?.plane.takeAt(place, planeSpec(this.save.plane).id);
      });
    else this.jumpTo(place, true);
  }
  /** From the map to a place that was found. */
  jumpTo({ x, y, z, yaw }: Stand, brought = false) {
    if (this.rescuing) return;
    this.rescuing = true;
    void this.hud.blink(() => {
      // The screen may have been dark already because this player was just getting into the train.
      if (brought && this.player.ride) this.rides?.leave();
      this.player.physics.place(x, z, yaw, y + 0.3);
      if (brought) this.explorer.brought();
      this.land();
    });
  }
  /** After the car was put somewhere. */
  private land() {
    this.player.forgetSteps();
    this.camera.snap();
    this.stunts.forgetJump();
    this.rescuing = false;
  }
  private useMenuKeys(keys = this.input.menuKeys, dt = 0) {
    // On a controller the button for the map is a direction of the cross as well, and there it has to move.
    if (this.mapOpen && this.input.pressed.has('map') && !keys.length) {
      this.play();
      return;
    }
    this.screens.point(this.input.aim, dt);
    this.screens.pointWithStick(this.input.pinStick, dt);
    for (const key of keys) {
      this.screens.key(key);
      if (!this.screens.open) break;
    }
  }
  private useButtons() {
    const { pressed } = this.input,
      { player, save } = this;
    if (pressed.has('menu')) this.pause();
    else if (pressed.has('map')) this.openMap();
    if (pressed.has('camera')) {
      const all = Object.keys(VIEWS) as View[];
      save.view = all[(all.indexOf(save.view) + 1) % all.length];
      this.hud.toast(`🎥 ${VIEWS[save.view]}`, '', false, 1.2);
      this.store();
    }
    if (pressed.has('reset')) this.backToRoad();
    // Wheels that were set up before there was a button for it: the horn mends a broken car as well.
    if (player.ride) {
      // In a plane the horn is the paint.
      if (pressed.has('fix')) player.paintwork.clean();
      if (!pressed.has('horn') || this.rides?.plane.aboard) return;
      if (this.rides?.train.aboard) this.rides.train.whistle();
      else this.sound.horn(save.horn);
    } else if (pressed.has('fix') || (player.broken && pressed.has('horn'))) player.repair();
    else if (pressed.has('horn') && this.inStadium) player.jump();
    else if (pressed.has('horn')) {
      this.sound.horn(save.horn);
      this.together.honked();
      const c = player.physics,
        over = land.roads.overAt(c.x, c.z);
      if (over?.over === 'tunnel' && Math.abs(over.y - c.y) < 4) {
        this.sound.echo(save.horn);
        save.stats.tunnelHonks++;
      }
      save.stats.honks++;
      this.people.cheer(player.physics.x, player.physics.z);
      this.surprises.honk();
    }
  }

  // ---- One frame --------------------------------------------------------------------------------

  private frame(seconds: number) {
    // Nothing was drawn for a while: the computer slept, or something stopped the browser.
    if (seconds > ASLEEP) {
      this.pause();
      return;
    }
    if (this.setup) {
      this.input.poll(seconds);
      // After a pause one frame can be long, and a pedal has to be seen standing still.
      this.updateSetup(this.setup, Math.min(seconds, 0.05));
      return;
    }
    this.advance(Math.min(seconds, 0.05));
    this.camera.draw();
    this.frameRate.update(this.loop.meter, this.stage.renderer.domElement, seconds);
  }
  /** Lets time pass, without drawing. Tests call it directly to play faster than real time. */
  advance(dt: number) {
    this.time += dt;
    const controls = this.input.poll(dt);
    this.chooseGears();
    if (this.setup) this.updateSetup(this.setup, dt);
    else if (this.screens.open) this.useMenuKeys(undefined, dt);
    else {
      if (this.playing) this.useButtons();
      this.input.forgetMenuKeys();
    }

    if (this.running && !this.rescuing) this.updateGame(this.playing ? controls : this.letGo, dt);
    this.player.atThisMoment(() => this.showWorld(dt));
    this.hud.updateBubbles(this.stage.camera, dt);
  }

  /** Nobody holds the wheel while a menu is open: the car brakes and then stands. */
  private get letGo(): CarInput {
    // Backwards the pedal for the brake is the gas of an automatic car, so there only the handbrake stops it.
    const rolls = this.player.physics.speed > 0.6;
    return {
      steer: 0,
      gas: 0,
      brake: rolls ? 0.5 : 0,
      handbrake: !rolls,
      clutch: 0,
      shiftUp: false,
      shiftDown: false,
    };
  }
  /** The order matters: the car moves first, then everything that can touch it, then jobs and texts. */
  private updateGame(controls: CarInput, dt: number) {
    const { player, jobs, police, sound, hud, save } = this;
    if (save.dayMode === 'passes') save.hour = later(save.hour, dt);
    // In a plane or a train there are neither jobs nor police, and the car waits.
    const { ride } = player;
    // Whoever is caught has nothing to steer until the police are done.
    if (police.police.arrest) controls = { ...controls, gas: 0, brake: 0, handbrake: player.velocity < 1 };
    const { together } = this;
    controls = together.control(controls);
    const plane = this.rides?.plane;
    // Before the start of a game all planes hang in the air.
    if (plane?.aboard) plane.plane.pose.waits = together.match.holds;
    together.before(dt);
    this.mindStadium();
    player.drive(controls, dt);
    const speed = player.velocity,
      job = jobs.current?.definition;

    const body = player.outline,
      reckless = this.recklessCars,
      { company } = together,
      closed = this.city.island.crossings?.closed;
    for (const contact of [
      this.traffic.update(dt, this.time, body, reckless, company),
      this.countryTraffic.update(dt, this.time, body, reckless, player.physics.yaw, closed, company),
    ])
      if (contact) {
        player.hitTraffic(contact);
        this.nearMisses.touch(contact.mesh);
      }
    const { playing: match } = together.match;
    police.update(dt);
    jobs.closed = !!(police.police.active || ride || match);
    this.thief.update(dt);
    police.soundSiren(dt, job, together.siren);
    player.updateDamage(dt);
    this.knockThingsOver(dt);
    this.bowling.update(dt);
    if (!ride) {
      this.stunts.limit = police.police.active || match ? SHARED_DEPTH : Infinity;
      this.stunts.update(dt, speed);
      this.nearMisses.update(dt);
    }
    this.stars.update();
    this.explorer.update();
    this.surprises.update(dt, speed, !jobs.current && !police.police.active && !ride);
    this.rides?.update(dt);
    if (HONK_CITY) this.ball.update(dt, performance.now() / 1000);
    this.paint.update(dt, !!controls.fire && !!plane?.aboard && !together.match.holds);
    // Behind a menu a job goes on, but none begins because the car stands in its ring.
    jobs.update(dt, speed, this.playing);
    this.navigator.update(dt);
    jobs.placeTarget();
    together.after(dt, controls.brake > 0.1 || player.repairing);
    this.claimGoals();
    this.countTrial(dt);
    if (!ride && this.playing) this.hintAtNeutral(controls.gas, speed, dt);

    const c = player.physics;
    sound.place({ sea: seaside(c.x, c.z), town: inBigTown(c.x, c.z) ? 1 : 0, night: this.stage.light.night }, dt);
    if (!this.garageOpen) player.sing(speed, dt);
    player.mesh.update(
      {
        speed: c.speed,
        wheels: c.wheels,
        steer: c.steer,
        braking: controls.brake > 0.1 || player.repairing,
        yawRate: c.yawRate,
        high: c.airborne && c.y - this.ground.height(c.x, c.z, c.y) > 0.6,
      },
      dt,
      this.time,
    );
    this.showPurse();
    hud.clock(this.hour);
    // Straight up it is as fast as on the level: not what the shadow on the ground does.
    if (ride) hud.drawPower(Math.abs(ride.pose.speed) * 3.6, ride.power, ride.dial, ride.hurry);
    else this.drawGears();
    if (this.atGarage && this.playing) this.openGarage();
    else if (this.atPlanes && this.playing) this.choosePlane();
    else if (this.atStadium && this.playing) this.chooseGame();
    this.atGarage = this.atPlanes = this.atStadium = false;
  }
  /** Also while the game waits: in the garage money is spent. */
  showPurse() {
    this.hud.purse(this.save.money, this.stars.found, this.stars.count);
  }
  private drawGears() {
    const { wheels, gearbox } = this.player.physics,
      { gear, rev, mode } = gearbox,
      // Time for the next gear
      flash = mode !== 'auto' && gear > 0 && rev > 0.92 && Math.sin(this.time * 18) > 0;
    this.hud.drawDash(Math.abs(wheels) * 3.6, rev, gear < 0 ? 'R' : gear === 0 ? 'N' : String(gear), flash);
  }
  /** Cars that do not stop for anybody. */
  /** Everything that gets paint on it: other players, and every car. */
  private get paintable(): Paintable[] {
    const car = ({ x, y, z }: { x: number; y: number; z: number }, thing: THREE.Object3D): Paintable => ({
      target: { x, y: PaintGun.middle(y) - 0.5, z, r: 2.5, plain: true },
      thing,
    });
    return [
      ...this.together.paintable,
      ...[...this.traffic.cars, ...this.countryTraffic.cars, ...this.police.police.cars, this.thief.thief.car]
        .filter((c) => c.mesh.root.visible && c.mesh.root.parent)
        .map((c) => car(c, c.mesh.root)),
    ];
  }
  private get recklessCars() {
    const { rides } = this,
      cars: { x: number; y: number; z: number }[] = [
        ...[...this.police.police.cars, this.thief.thief.car].filter((c) => c.visible),
        ...this.together.reckless,
      ];
    // In the train the player bumps them.
    return rides && !rides.train.aboard ? [...cars, rides.train.nose] : cars;
  }

  /** On the field with the ball: there the horn is a jump, and nothing breaks. */
  private get inStadium() {
    const { x, z } = this.player.physics;
    return HONK_CITY && !this.player.ride && onField(x, z);
  }
  private told = false;
  private mindStadium() {
    const { inStadium: here, player } = this;
    // Whoever jumps in there and is knocked over the line by somebody still belongs to the field until they land.
    player.tough = !player.fights && (here || (player.tough && !player.ride && player.physics.airborne));
    if (!here || this.told) return;
    this.told = true;
    this.hud.toast('⬆️ Your car can jump here!', 'With the horn. And nothing gets broken on this field.', true, 5);
  }
  /** Every car near by that stands on the ground here, from bumper to bumper: people walk around them. */
  private get carsInTheWay(): MovingBody[] {
    const { physics, spec, ride } = this.player,
      all = this.together.nearCars.map((o) => o.whole),
      add = (car: CarSpec, { x, y, z, yaw }: { x: number; y: number; z: number; yaw: number }) =>
        all.push(wholeOf(car, { x, y, z, yaw, vx: 0, vz: 0 }));
    if (!ride) add(spec, physics);
    for (const d of [...this.traffic.cars, ...this.countryTraffic.cars]) if (d.mesh.root.visible) add(d.mesh.spec, d);
    // They do not stay on the road, so their speed counts as well.
    for (const c of [...this.police.police.cars, this.thief.thief.car, ...this.together.reckless])
      if (c.visible) all.push(wholeOf(c.spec, { ...c, vx: Math.sin(c.yaw) * c.speed, vz: Math.cos(c.yaw) * c.speed }));
    return all;
  }
  private knockThingsOver(dt: number) {
    const { player } = this,
      c = player.physics,
      body = player.nose,
      { near } = this.together;
    const keep = this.props.update(dt, body, near);
    c.vx *= keep;
    c.vz *= keep;
    if (keep < 0.96) player.shake = Math.max(player.shake, 0.25);
    for (const o of near) this.obstacles.hit(o.x, o.z, o.r, o.y + 0.5, (thing) => this.loose.knock(thing, o));
    this.loose.update(dt, c);
    this.people.star = player.funny && player.velocity < 7 ? c : undefined;
    this.people.update(dt, this.time, body, near, this.carsInTheWay);
  }
  private claimGoals() {
    const goals = claim(this.save);
    if (!goals.length) return;
    for (const g of goals) {
      this.sound.fanfare();
      this.hud.toast(`${g.icon} ${g.title}!`, `Goal reached: +${g.reward} coins`, true, 4.5);
    }
    this.sound.cheer();
    this.store();
  }
  private hintAtNeutral(gas: number, speed: number, dt: number) {
    const { gearbox } = this.player.physics;
    this.hintPause -= dt;
    if (gearbox.mode === 'auto' || gearbox.gear !== 0 || gas <= 0.4 || speed >= 1 || this.hintPause >= 0) return;
    this.hintPause = 5;
    this.hud.toast(
      '🕹️ The car is in neutral',
      this.input.hasStick
        ? 'Put the stick in 1st gear.'
        : `Gear up: ${this.input.controllerButton('shiftUp') ?? `right paddle or the ${this.input.keyName('shiftUp')} key`}.`,
      false,
      3,
    );
  }

  /** Everything that moves by itself, and the camera. Also behind the title and in the still picture of a menu. */
  private showWorld(dt: number) {
    const { player, stage, time } = this,
      c = player.physics;
    if (!this.running) {
      const parked = { x: c.x, y: c.y, z: c.z, vx: 0, vz: 0, r: 1 };
      this.people.update(dt, time, parked, [], this.carsInTheWay);
      this.traffic.update(dt, time, parked);
    }
    this.city.update(time, stage.camera.position, c);
    this.props.show(stage.camera.position);
    this.surprises.hideouts.show(stage.camera.position);
    this.effects.debris.cabin = player.ride ? undefined : player.cabin;
    this.effects.update(dt, time);
    // The chase is over.
    if (!this.effects.chase.mesh.visible) this.hud.danger(0);
    const { position: eye } = stage.camera,
      floor = this.ground.height(eye.x, eye.z, eye.y),
      over = land.roads.overAt(c.x, c.z);
    moveAir(time, floor, dt);
    this.nature.update(dt, time, c, eye, stage.light.daylight, over?.over === 'tunnel' && Math.abs(over.y - c.y) < 5);
    this.stars.animate(time);
    this.jobs.animate(dt, time);
    const sitting = player.view === 'inside' && this.hud.visible && !player.ride;
    player.pose(dt, sitting);
    this.hud.sitInside(sitting);
    this.camera.update(dt);
    stage.setHour(this.hour, time);
    this.jobs.light(stage.light.lamps);
    stage.lightAround(c.x, c.y, c.z);
    this.nightLights.update();
  }
}
