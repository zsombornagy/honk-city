import * as THREE from 'three';
import { Sound } from '../audio/sound';
import { DAY_MODES, passTime } from '../core/clock';
import { type CarInput, HANDS_OFF } from '../core/controls';
import { loudnessAt, pick } from '../core/math';
import { timings } from '../core/timings';
import { weatherIcon } from '../core/weather';
import { Effects, Nature } from '../effects';
import { moveAir } from '../graphics/air';
import { photographShops } from '../graphics/shops/pictures';
import { Input } from '../input/input';
import { claim } from '../rules/goals';
import { mapTrouble } from '../rules/maps';
import { load, progressOn, VIEWS, type View } from '../rules/save';
import { FrameRate } from '../ui/frameRate';
import { Hud } from '../ui/hud';
import { Screens } from '../ui/screens';
import { type CarId, carSpec } from '../vehicles/catalog';
import { extraSamples } from '../vehicles/extras';
import type { PlaneId } from '../vehicles/planes';
import { tunedCar } from '../vehicles/tuningShop';
import { wreckSamples } from '../vehicles/wreck';
import { wreckParts } from '../vehicles/wreckParts';
import type { City } from '../world/city';
import { type Colliders, makeColliders } from '../world/colliders';
import { CountryTraffic } from '../world/countryTraffic';
import { ON_THE_ROAD } from '../world/driver';
import { addIslandColliders } from '../world/island';
import { LooseThings } from '../world/looseThings';
import { People } from '../world/people';
import {
  HONK_CITY,
  inBigTown,
  type Layout,
  land,
  MAP_ID,
  makeGround,
  onField,
  type PropKind,
  planCountry,
  type Stand,
  seaside,
} from '../world/plan';
import { PROPS } from '../world/propKinds';
import { Props } from '../world/props';
import { Traffic } from '../world/traffic';
import { Zebras } from '../world/zebras';
import { Bowling } from './bowling';
import { listenToBrowser } from './browserEvents';
import { BusSystem } from './busSystem';
import { CameraRig } from './cameraRig';
import type { GameContext } from './context';
import { Dashboard } from './dashboard';
import { DriftSystem } from './driftSystem';
import { Explorer } from './explorer';
import { JobDirector } from './jobDirector';
import { Keeper } from './keeper';
import { GameLoop } from './loop';
import { Menus } from './menus';
import { Moving } from './moving';
import { Navigator } from './navigator';
import { NearMissSystem } from './nearMissSystem';
import { Neighbours } from './neighbours';
import { NightLights, underground } from './nightLights';
import { PaintGun } from './paintGun';
import { PlayerCar } from './playerCar';
import { PoliceSystem } from './policeSystem';
import { Portraits } from './portraits';
import { beamSample } from './pursuit/helicopter';
import { Rides } from './rides';
import { makeScreenHost } from './screenHost';
import { StadiumBall } from './stadiumBall';
import type { Stage } from './stage';
import { StarHunt } from './starHunt';
import { SHARED_DEPTH, Stunts } from './stunts';
import { Surprises } from './surprises';
import { TestDrive } from './testDrive';
import { ThiefSystem } from './thiefSystem';
import type { Question } from './together/matchPlay';
import { Together } from './together/together';
import { WeatherSystem } from './weatherSystem';

/** Seconds without a picture after which nobody can have been driving. */
const ASLEEP = 3;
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
  /** Who crosses the streets of Honk City, and where. */
  readonly zebras = new Zebras(HONK_CITY ? 24 : 0);
  readonly traffic: Traffic;
  readonly countryTraffic = new CountryTraffic(18);
  readonly people: People;
  readonly props: Props;
  readonly camera: CameraRig;
  readonly jobs: JobDirector;
  readonly police: PoliceSystem;
  readonly thief: ThiefSystem;
  private readonly nearMisses: NearMissSystem;
  private readonly drifting: DriftSystem;
  private readonly busDriver: BusSystem;
  readonly weather: WeatherSystem;
  readonly navigator: Navigator;
  readonly loop: GameLoop;
  readonly nightLights: NightLights;
  private readonly stunts: Stunts;
  private readonly trial: TestDrive;
  /** Puts the player somewhere else. */
  readonly moving: Moving;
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
  private readonly frameRate: FrameRate;
  readonly menus: Menus;
  readonly keeper: Keeper;
  readonly dashboard: Dashboard;
  private readonly neighbours = new Neighbours(this);

  /** The pictures of the cars in the garage. */
  readonly portraits: Portraits;

  constructor(
    readonly stage: Stage,
    ui: HTMLElement,
    readonly city: City,
  ) {
    this.layout = city.layout;
    const gates = [this.layout.garage, this.layout.fireStation, this.layout.hospital, this.layout.policeStation];
    this.traffic = new Traffic(HONK_CITY ? 16 : 0, this.zebras, [
      ...this.layout.props.filter((p) => p.kind === 'shelter'),
      ...gates.map((b) => b.stop),
    ]);
    this.portraits = new Portraits(this.stage);
    this.ground = makeGround(this.layout);
    this.effects = new Effects(this.ground);
    this.obstacles = makeColliders(this.layout);
    addIslandColliders(this.obstacles);
    this.nature = new Nature(this.ground, (x, z, r, y) => this.obstacles.hit(x, z, r, y));
    this.loose = new LooseThings(this.obstacles, city.loose, this.ground);
    this.hud = new Hud(ui, this.layout);
    this.keeper = new Keeper(this.save, this.hud, () => this.menus?.playing);
    this.frameRate = new FrameRate(this.stage.card);
    this.hud.root.append(this.frameRate.root);
    this.people = new People(
      this.layout,
      HONK_CITY ? 44 : 0,
      this.ground,
      (x, z, r, y) => this.obstacles.hit(x, z, r, y),
      this.zebras,
      this.traffic.errands,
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
    this.police = new PoliceSystem(this, this.player, traffic, ({ x, y, z, yaw }) => underground(x, y, z, yaw));
    this.thief = new ThiefSystem(this, this.player, this.jobs, traffic);
    this.nearMisses = new NearMissSystem(this, this.player, traffic);
    this.drifting = new DriftSystem(this, this.player, this.jobs);
    this.busDriver = new BusSystem(
      this,
      this.player,
      this.people.passengers,
      this.layout.props.filter((p) => p.kind === 'shelter'),
    );
    this.weather = new WeatherSystem(this, this.player, this.jobs);
    this.navigator = new Navigator(this, this.player, this.jobs, this.police.police);
    this.nightLights = new NightLights(this, this);
    this.stunts = new Stunts(this, this.player);
    this.bowling = new Bowling(this);
    this.stars = new StarHunt(this, this.player);
    this.dashboard = new Dashboard(this, this.player, this.stars);
    this.explorer = new Explorer(this, this.player, this.jobs);
    this.surprises = new Surprises(this, this.player);
    this.trial = new TestDrive(this, this.player);
    this.trial.onEnd = () => {
      // In the middle of a job or a chase nobody wants to stand in a shop.
      if (this.menus.garageClosed) return;
      this.menus.openGarage();
      this.menus.screens.tuning();
    };
    const { camera, stunts, explorer, trial } = this;
    this.moving = new Moving(this, this.player, {
      camera,
      stunts,
      explorer,
      trial,
      drifting: this.drifting,
      rides: () => this.rides,
    });
    if (city.island.crossings)
      this.rides = new Rides(this, this.player, {
        crossings: city.island.crossings,
        cars: () =>
          [...this.countryTraffic.cars, ...[...this.police.police.cars, this.thief.thief.car].filter((c) => c.visible)]
            .map(({ x, y, z, yaw, mesh: { spec } }) => ({ x, y, z, yaw, length: spec.length, width: spec.width }))
            .concat(this.together.onRails),
        brought: () => this.explorer.brought(),
      });
    this.paint = new PaintGun(this, this.player, {
      plane: () => (this.rides?.plane.aboard ? this.rides.plane.plane : undefined),
      around: () => this.neighbours.paintable,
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
    this.menus = new Menus(
      this,
      new Screens(ui, makeScreenHost(this)),
      {
        player: this.player,
        jobs: this.jobs,
        police: this.police,
        moving: this.moving,
        trial,
        together: this.together,
        dashboard: this.dashboard,
        applySettings: () => this.applySettings(),
        flyOff: (id) => this.flyOff(id),
      },
      () => this.loop.wake(),
    );
    const { menus } = this;
    menus.onPlay = () => this.keeper.tell();
    this.together.onChange = () => {
      menus.screens.togetherChanged?.();
      // Somebody has come: the world goes on behind this menu now. Or the last one has gone.
      if (!menus.mayRest) this.loop.wake();
      menus.hear();
    };
    this.loop = new GameLoop({
      mayRest: () => menus.mayRest,
      // Behind the wheel set-up nothing is drawn, and a change of the size would wipe the picture away.
      simplify: () => menus.learning || this.changeLook(stage.quality.simplify()),
      enrich: () => !menus.learning && this.changeLook(stage.quality.enrich()),
      frame: (seconds) => this.frame(seconds),
      rest: () => menus.hear(),
      drawStill: () => {
        this.player.atThisMoment(() => this.showWorld(0));
        this.camera.draw();
      },
      listen: () => {
        this.input.poll(0.1);
        menus.useKeys(undefined, 0.1);
        return this.input.pads.length > 0;
      },
    });

    const { x, y, z, yaw } = this.layout.start;
    this.player.physics.place(x, z, yaw, y);
    this.camera.snap();
    this.applySettings();
    this.connectParts();
    listenToBrowser(this, ui);
    menus.screens.welcome();
    const trouble = mapTrouble();
    if (trouble) this.hud.toast('🗺️ The map could not be opened', trouble, false, 8);
    this.stage.resize();
  }

  /** All pictures that the game takes of its own things while it loads. For tools, which paint nothing at that time. */
  paintOnce() {
    this.city.island.paint(this.stage.renderer);
    photographShops(this.stage.renderer);
  }
  /** Prepares the graphics card, draws the first picture and lets the game run. */
  async start() {
    this.city.island.paint(this.stage.renderer);
    this.advance(1 / 60);
    timings.done('First moment of the game');
    const samples = wreckSamples();
    samples.add(...extraSamples(), beamSample());
    const island = this.city.island.samples();
    this.stage.scene.add(samples, island);
    const ready = this.stage.prepare();
    timings.done('Handing out shaders');
    // It takes a moment, and the graphics card is busy now anyway.
    photographShops(this.stage.renderer);
    timings.done('Photos for the shop windows');
    // Everything for the first crash, because in the middle of it there is no time. Now, for the same reason.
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
  /** Somebody who has only fingers on a screen could not shift, and not even drive backwards. The choice itself is kept. */
  private chooseGears() {
    this.player.physics.gearbox.mode = this.input.fingers ? 'auto' : this.save.gearMode;
  }
  /** Next time the game begins with the look that it has found for this computer. */
  private changeLook(changed: boolean) {
    if (this.save.picture === 'auto') this.save.pictureStep = this.stage.quality.step;
    return changed;
  }
  store() {
    this.keeper.store();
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
    if (this.stage.quality.choose(this.save.picture, this.save.pictureStep)) this.loop.judgeAgain();
    const { save, together } = this,
      hour = DAY_MODES[save.dayMode]?.hour;
    save.hour = hour ?? save.hour;
    // Whoever has opened the room has the time of day of everybody.
    if (save.dayMode !== this.chosenDay) together.setDay(hour ?? together.hour ?? save.hour, save.dayMode === 'passes');
    this.chosenDay = save.dayMode;
  }
  private chosenDay = this.save.dayMode;
  /** In a tunnel. */
  private get underground() {
    const { x, y, z } = this.player.physics,
      over = land.roads.overAt(x, z);
    return over?.over === 'tunnel' && Math.abs(over.y - y) < 5;
  }
  /** What is seen in the sky: that of everybody who plays together, or the own one. */
  get hour() {
    return this.together.hour ?? this.save.hour;
  }

  // ---- Connections ------------------------------------------------------------------------------

  private connectParts() {
    const { hud, sound, jobs, navigator } = this;
    hud.menuButton.onclick = () => this.menus.pause();
    hud.map.onclick = () => this.menus.openMap();
    hud.fixButton.onclick = () => this.player.repair();
    jobs.onPlane = () => {
      this.menus.door = 'planes';
    };
    jobs.onStadium = () => {
      this.menus.door = 'stadium';
    };
    jobs.onTrain = (station) => {
      const { trainDriver } = this.together;
      if (trainDriver) {
        hud.toast('🚂 The train has a driver already', `It is the ${trainDriver}.`);
        return;
      }
      this.moving.changeSeat(() => {
        this.police.leave();
        this.rides?.train.board(station);
      });
    };
    this.navigator.extraPins = () => [...(this.rides?.pins ?? []), ...this.busDriver.pins, ...this.together.pins];
    jobs.onGarage = () => {
      this.menus.door = 'garage';
    };
    jobs.onChange = (job) => {
      if (job) this.trial.stop();
      this.thief.jobChanged(job);
      if (job) navigator.refresh();
      else navigator.clear();
    };
    this.stunts.onSwim = () => {
      this.together.swam();
      this.police.swim();
      this.moving.rescue();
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
      if (kind === 'bench' || kind === 'shelter') this.people.benchGone(x, z);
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
        return game.menus.running;
      },
      gather: (place: Stand, flying: boolean) => this.gather(place, flying),
      ask: (question?: Question) => this.menus.ask(question),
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
  // ---- What the player wants ---------------------------------------------------------------------

  private flyOff(id: PlaneId) {
    this.moving.changeSeat(() => {
      this.police.leave();
      this.rides?.plane.board(id);
    });
  }
  /** Puts the car back on the nearest road, because the player wants it. Not when the police have a hold of the car: that would be a way out of their hands. */
  backToRoad() {
    // The ring of the airport is closed meanwhile, so there would be no way back.
    if (this.together.match.inTheSky)
      this.hud.toast('🎨 Nobody leaves the sky now!', 'You can stop the game in the menu.');
    else if (this.player.ride) this.moving.changeSeat(() => this.rides?.leave());
    else if (this.player.fights) this.hud.toast('💥 Nobody leaves the derby!', 'You can stop the game in the menu.');
    else if (this.police.police.caught > 0 || this.together.match.held) this.hud.toast('👮 Not while they have you!');
    else this.moving.rescue();
  }
  /** A game with others begins: out of whatever this player does, and to the start. */
  private gather(place: Stand, flying = false) {
    const { player, jobs, police } = this;
    // Nobody drives while another window is in front. The car is brought there all the same.
    if (!this.menus.playing && !document.hidden && document.hasFocus()) this.menus.play();
    this.trial.stop();
    if (jobs.current) jobs.end('Job cancelled');
    jobs.destination = undefined;
    police.leave();
    if (player.ride) this.rides?.leave();
    player.repairAtOnce();
    this.moving.toTheStart(place, flying);
  }
  private useButtons() {
    const { pressed } = this.input,
      { player, save } = this;
    if (pressed.has('menu')) this.menus.pause();
    else if (pressed.has('map')) this.menus.openMap();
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
      this.menus.pause();
      return;
    }
    if (this.menus.learning) {
      this.input.poll(seconds);
      // After a pause one frame can be long, and a pedal has to be seen standing still.
      this.menus.update(Math.min(seconds, 0.05));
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
    const { menus } = this;
    if (!menus.update(dt)) {
      if (menus.playing) this.useButtons();
      this.input.forgetMenuKeys();
    }

    if (menus.running && !this.moving.dark) this.updateGame(menus.playing ? controls : this.letGo, dt);
    this.player.atThisMoment(() => this.showWorld(dt));
    this.hud.updateBubbles(this.stage.camera, dt);
  }

  /** Nobody holds the wheel while a menu is open: the car brakes and then stands. */
  private get letGo(): CarInput {
    // Backwards the pedal for the brake is the gas of an automatic car, so there only the handbrake stops it.
    const rolls = this.player.physics.speed > 0.6;
    return { ...HANDS_OFF, brake: rolls ? 0.5 : 0, handbrake: !rolls };
  }
  /** The order matters: the car moves first, then everything that can touch it, then jobs and texts. */
  private updateGame(controls: CarInput, dt: number) {
    const { player, jobs, police, sound, hud, save } = this;
    if (save.dayMode === 'passes') passTime(save, dt);
    // In a plane or a train there are neither jobs nor police, and the car waits.
    const { ride } = player;
    // Whoever is caught has nothing to steer until the police are done.
    if (police.police.arrest) controls = { ...controls, gas: 0, brake: 0, handbrake: player.groundSpeed < 1 };
    const { together } = this;
    this.weather.read(together.sky ?? { ...save, passes: save.dayMode === 'passes' });
    controls = together.control(controls);
    const plane = this.rides?.plane;
    // Before the start of a game all planes hang in the air.
    if (plane?.aboard) plane.plane.pose.waits = together.match.holds;
    together.before(dt);
    this.mindStadium();
    player.drive(controls, dt);
    const speed = player.groundSpeed,
      job = jobs.current?.definition;

    const body = player.outline,
      { reckless } = this.neighbours,
      { company } = together,
      closed = this.city.island.crossings?.closed;
    this.zebras.update(together.seconds ?? this.time);
    this.traffic.goal = jobs.current?.stop.spot;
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
    police.soundSiren(dt, job, together.siren, together.flyers);
    player.updateDamage(dt);
    this.knockThingsOver(dt);
    this.bowling.update(dt);
    if (!ride) {
      this.stunts.limit = police.police.active || match ? SHARED_DEPTH : Infinity;
      this.stunts.update(dt, speed);
      this.nearMisses.update(dt);
    }
    this.drifting.update(dt);
    this.busDriver.update(dt, !jobs.current && !police.police.active && !match && this.menus.playing);
    this.weather.update(dt);
    this.stars.update();
    this.explorer.update();
    this.surprises.update(dt, speed, !jobs.current && !police.police.active && !ride);
    this.rides?.update(dt);
    if (HONK_CITY) this.ball.update(dt, performance.now() / 1000);
    this.paint.update(dt, !!controls.fire && !!plane?.aboard && !together.match.holds);
    // Behind a menu a job goes on, but none begins because the car stands in its ring.
    jobs.update(dt, speed, this.menus.playing);
    this.navigator.update(dt);
    jobs.placeTarget();
    together.after(dt, controls.brake > 0.1 || player.repairing);
    this.claimGoals();
    if (this.menus.playing) this.trial.update(dt);
    if (!ride && this.menus.playing) this.dashboard.hintAtNeutral(controls.gas, speed, dt);

    const c = player.physics;
    sound.place(
      {
        sea: seaside(c.x, c.z),
        town: inBigTown(c.x, c.z) ? 1 : 0,
        night: this.stage.light.night,
        // In a tunnel one hears nothing of it, and with a roof over the ears less.
        rain: this.weather.rains * (player.view === 'inside' ? 0.6 : 1),
      },
      dt,
    );
    if (!this.menus.garageOpen) player.sing(speed, dt);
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
    this.dashboard.purse();
    hud.clock(this.hour, weatherIcon(this.weather.now));
    this.dashboard.draw();
    this.menus.openDoor();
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
    // In a derby the opposite is true.
    if (!here || this.told || this.together.match.arena) return;
    this.told = true;
    this.hud.toast('⬆️ Your car can jump here!', 'With the horn. And nothing gets broken on this field.', true, 5);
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
    this.people.wild = this.drifting.slides && !player.ride ? c : undefined;
    this.people.star = player.funny && player.groundSpeed < 7 ? c : undefined;
    this.people.update(dt, this.time, body, near, this.neighbours.inTheWay);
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
  /** Everything that moves by itself, and the camera. Also behind the title and in the still picture of a menu. */
  private showWorld(dt: number) {
    const { player, stage, time } = this,
      c = player.physics;
    if (!this.menus.running) {
      const parked = { x: c.x, y: c.y, z: c.z, vx: 0, vz: 0, r: 1 };
      this.zebras.update(this.together.seconds ?? time);
      this.people.update(dt, time, parked, [], this.neighbours.inTheWay);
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
      floor = this.ground.height(eye.x, eye.z, eye.y);
    moveAir(time, floor, dt);
    this.nature.update(dt, time, c, eye, stage.light.daylight, this.underground, this.weather.rains);
    this.stars.animate(time);
    this.jobs.animate(dt, time);
    const sitting = player.view === 'inside' && this.hud.visible && !player.ride;
    player.pose(dt, sitting);
    this.hud.sitInside(sitting);
    this.camera.update(dt);
    stage.setHour(this.hour, time, this.weather.now);
    this.jobs.light(stage.light.dusk);
    stage.lightAround(c.x, c.y, c.z);
    this.nightLights.update();
  }
}
