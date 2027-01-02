import type * as THREE from 'three';
import type { CarInput } from '../core/controls';
import { FINE, type Weather } from '../core/weather';
import type { Game } from '../game/game';
import { moveAir } from '../graphics/air';
import type { Bindings } from '../input/bindings';
import { testServer } from '../link/peer';
import { JOBS, jobById } from '../rules/jobs';
import { CAR_SPECS, type CarId } from '../vehicles/catalog';
import type { GearMode } from '../vehicles/gearbox';
import type { PlaneId } from '../vehicles/planes';
import { moveGrass } from '../world/grassField';
import { moveLeaves } from '../world/greenery';
import { besideTrack, land, onWay, PLACES, planCountry, RAILWAY, RUNWAY, type Stand } from '../world/plan';
import { slabAt } from '../world/walks';
import { moveWater } from '../world/water';
import { Friend } from './friends';

/** One picture as numbers, from the lower left corner. */
export interface Pixels {
  colors: Uint8Array;
  wide: number;
  high: number;
}
export type Control = (bench: TestBench) => Partial<CarInput>;

/**
 * The door through which tools control the running game (development only). Where it has no word for something, a tool may
 * reach for `bench.game`: `tests/tools.test.ts` notices when that has moved.
 */
export class TestBench {
  constructor(readonly game: Game) {}

  // ---- What there is ----------------------------------------------------------------------------
  get save() {
    return this.game.save;
  }
  /** Roads, places, houses and the runway of the big island. */
  get island() {
    return { onWay, places: PLACES, country: planCountry(), land, runway: RUNWAY };
  }
  /** The line of the train, and any place beside it. */
  get railway() {
    return { ...RAILWAY!, beside: (s: number, out: number) => besideTrack(RAILWAY!.track, s, out) };
  }
  /** While the screen is dark after a fall into the water or a jump on the map. */
  get rescuing() {
    return this.game.moving.dark;
  }
  get layout() {
    return this.game.layout;
  }
  /** Where the picture is seen from. */
  get eye() {
    return this.game.stage.camera.position;
  }
  get car() {
    return this.game.player.physics;
  }
  get job() {
    return this.game.jobs.current;
  }
  /** Every job on this map. */
  get jobIds() {
    return JOBS.map((j) => j.id);
  }
  /** Without the number of the course. */
  get jobKind() {
    return this.job?.definition.id.split(':')[0];
  }
  get police() {
    return this.game.police.police;
  }
  get thief() {
    return this.game.thief.thief.car;
  }
  get traffic() {
    return this.game.traffic.cars;
  }
  /** Cars on the roads of the island, only those near the player. */
  get countryTraffic() {
    return this.game.countryTraffic.cars;
  }
  /** How high the picture of the next stop floats over its ring. */
  get signHeight() {
    return this.game.jobs.target.height;
  }
  /** Birds and butterflies. */
  get nature() {
    return this.game.nature;
  }
  /** Everybody on foot. */
  get people() {
    return this.game.people.walkers;
  }
  /** The things that nobody talks about. */
  get hideouts() {
    return this.game.surprises.hideouts;
  }
  get walkers() {
    return this.game.people.inspect();
  }
  look(id: number) {
    return this.game.people.inspect(id)[0];
  }
  /** How high the ground is that one sees there: the slab of a pavement, or the land. */
  pavement(x: number, z: number) {
    return Math.max(slabAt(x, z) ?? -Infinity, land.open(x, z));
  }
  /** A chase in which the first car comes at once. */
  callPolice() {
    this.game.police.police.startHunt(300, 0.01);
  }
  /** Out of the car and into the plane, without the way to the airport. */
  boardPlane(id?: PlaneId) {
    this.game.rides?.plane.board(id);
  }
  get riding() {
    return !!this.game.player.ride;
  }
  get plane() {
    return this.game.rides!.plane.plane.pose;
  }
  /** Puts the plane into the air, level and already fast. Its direction cannot be set as a number from outside: it follows from where the nose points. */
  fly({ x, y, z, yaw = 0, speed }: { x: number; y: number; z: number; yaw?: number; speed: number }) {
    Object.assign(this.plane, { x, y, z, speed, flying: true });
    this.plane.point(yaw);
  }
  /** How far the plane leans in the picture. */
  get planeLean() {
    return this.game.rides!.plane.plane.root.rotation.z;
  }
  get propellerStands() {
    return this.game.rides!.plane.plane.propellerStands;
  }
  /** The mirror of the car is painted in every frame. */
  get mirrorOn() {
    return this.game.player.mesh.cockpit.group.visible;
  }
  get skyRing() {
    return this.game.rides!.plane.sky.next;
  }
  /** Out of the car and into the train, at the station with this number. */
  boardTrain(station = 0) {
    this.game.rides?.train.board(station);
  }
  get train() {
    return this.game.rides!.train.train;
  }
  /** The goods on the train. */
  get freight() {
    return this.game.rides!.train.freight;
  }
  get nextStation() {
    return this.game.rides!.train.next;
  }
  get crossings() {
    return this.game.city.island.crossings!;
  }
  /** With `since` it has been going on for so many seconds already. */
  startHunt(minutes?: number, since = 0) {
    this.game.menus.startHunt(minutes);
    if (since) this.game.police.police.startHunt(minutes ? minutes * 60 : Number.POSITIVE_INFINITY, 0.5, since);
  }
  /** Rooms with other computers. */
  get together() {
    return this.game.together;
  }
  /** Every car of the island traffic by its number, also those that are not there. */
  get everyCountryCar() {
    return this.game.countryTraffic.everyCar;
  }
  /** The time of day that is seen. */
  get hour() {
    return this.game.hour;
  }
  /** Somebody who pretends to play too, without a second computer. */
  friend() {
    return new Friend(this.game.together);
  }
  /** Rooms are opened with the help of a server on this computer, so a test needs no internet. */
  usePeerServer(port: number) {
    testServer.use = { host: '127.0.0.1', port, path: '/', secure: false };
  }
  get path() {
    return this.game.navigator.path;
  }
  get time() {
    return this.game.time;
  }
  get playing() {
    return this.game.menus.playing;
  }
  /** Seconds the car has been standing in a ring. */
  get standing() {
    return this.game.jobs.standing;
  }
  get damage() {
    return this.game.player.damage;
  }
  /** What is broken on the car, to break more of it. */
  get harm() {
    // biome-ignore lint/complexity/useLiteralKeys: only so a tool gets at it. For everybody else it stays private.
    return this.game.player['harm'];
  }
  get fixing() {
    return this.game.player.repairing;
  }
  get dented() {
    return this.game.player.mesh.wreck !== undefined;
  }
  /** What hangs loose, what is gone, and which glass is broken. */
  get wreck() {
    return this.game.player.mesh.wreck?.state;
  }
  /** How loud a hanging bumper scratches along the road. */
  get scraping() {
    return this.levels[4];
  }
  /** Speed of the engine that is heard: 0 idles, 1 is the red line. */
  get engineRev() {
    return this.levels[0];
  }
  /** Things that are in the city by themselves; pieces that fell off a car are among them. */
  get looseThings() {
    return this.game.stage.scene.children.map((o) => ({ x: o.position.x, z: o.position.z, pieces: o.children.length }));
  }
  get firePower() {
    return this.game.effects.fire.power;
  }
  /** How full the ring is that one sees filling up. */
  get ringFill() {
    return Math.max(
      ...[...this.game.jobs.startPoints.map((p) => p.marker), this.game.jobs.target].map((m) => m.filled),
    );
  }
  get hoseOn() {
    return this.game.effects.hose.mesh.visible;
  }
  get loopAwake() {
    return this.game.loop.awake;
  }
  get sounds() {
    return this.game.sound.ready;
  }
  get audioState() {
    return this.game.sound.state;
  }
  /** How loud and how high everything that goes on sounds at the moment. */
  get levels() {
    return this.game.sound.levels;
  }
  get render() {
    const { render, memory } = this.game.stage.renderer.info;
    return { frames: render.frame, calls: render.calls, triangles: render.triangles, ...memory };
  }

  // ---- Doing things -----------------------------------------------------------------------------
  play() {
    this.game.menus.play();
  }
  pause() {
    this.game.menus.pause();
  }
  /** The question of another player is on the screen. */
  get asking() {
    return this.game.menus.screens.asking;
  }
  showTitle() {
    this.game.menus.screens.title();
  }
  openGarage() {
    this.game.menus.openGarage();
  }
  openWheelSetup() {
    this.game.menus.openSetup('wheel', () => this.game.menus.screens.controls(() => this.game.menus.screens.pause()));
  }
  /** For a robot that did not finish: what was going on there. It happens once in a hundred drives, and never again when one looks for it. */
  get trouble() {
    const { game } = this,
      { x, y, z, yaw, speed } = this.car,
      round = (v: number) => Math.round(v * 10) / 10,
      near = (o: { x: number; z: number }) => Math.hypot(o.x - x, o.z - z) < 25;
    return {
      playing: this.playing,
      screen: document.querySelector('.screen')?.textContent?.slice(0, 80),
      car: [x, y, z, yaw, speed].map(round),
      damage: round(this.damage),
      cars: [...game.traffic.cars, ...game.countryTraffic.cars]
        .filter(near)
        .map((d) => [d.mesh.spec.id, ...[d.x - x, d.z - z, d.yaw, d.speed, d.waiting, d.dizzy].map(round)].join(' ')),
      people: game.people.walkers.filter(near).length,
      police: game.police.police.active,
    };
  }
  /** A race needs the name of its course: `race:block`. */
  startJob(id: string) {
    this.game.jobs.start(jobById(id));
  }
  endJob() {
    this.game.jobs.end('');
  }
  fix() {
    // Also at full speed: robots only want a whole car.
    this.game.player.startRepair();
  }
  get carIds() {
    return CAR_SPECS.map((c) => c.id);
  }
  get spec() {
    return this.game.player.spec;
  }
  changeCar(id: CarId) {
    this.save.car = id;
    this.game.player.change();
  }
  /** As if somebody had set up a wheel. */
  bind(bindings: Bindings | undefined) {
    this.game.input.bindings = this.save.bindings = bindings;
  }
  get bindings() {
    return this.save.bindings;
  }
  openMap() {
    this.game.menus.openMap();
  }
  get destination() {
    return this.game.jobs.destination;
  }
  setGearMode(mode: GearMode) {
    this.save.gearMode = mode;
    this.game.applySettings();
  }
  place(x: number, z: number, yaw: number, speed = 0) {
    this.car.place(x, z, yaw);
    this.car.vx = Math.sin(yaw) * speed;
    this.car.vz = Math.cos(yaw) * speed;
  }
  /** Puts the car on a road of the island, also on a bridge or in the tunnel. */
  stand({ x, y, z, yaw }: Stand, speed = 0) {
    this.car.place(x, z, yaw, y + 0.2);
    this.car.vx = Math.sin(yaw) * speed;
    this.car.vz = Math.cos(yaw) * speed;
    this.game.camera.snap();
  }
  resetPins() {
    this.game.props.reset('pin');
  }

  // ---- Time -------------------------------------------------------------------------------------
  /** From now on time only passes in `run`. */
  freeze() {
    this.game.loop.held = true;
  }
  /** Back to the real clock. */
  unfreeze() {
    const { loop } = this.game;
    loop.held = loop.awake = false;
    loop.wake();
  }
  tick(dt = 1 / 60) {
    this.game.advance(dt);
  }
  /** For tools that paint nothing while the game loads: takes the pictures of trees and shops again. */
  paintOnce() {
    this.game.paintOnce();
  }
  draw() {
    this.game.camera.draw();
  }
  /** `rate` is how many frames a second the screen shows. */
  run(seconds: number, control?: Control, draw = true, rate = 60) {
    const { input } = this.game,
      poll = input.poll.bind(input);
    if (control) input.poll = (dt) => ({ ...poll(dt), ...control(this) });
    for (let t = 0; t < seconds; t += 1 / rate) this.tick(1 / rate);
    input.poll = poll;
    if (draw) this.draw();
  }

  /** Any weather, or that of the day again. */
  setWeather(weather?: Partial<Weather>) {
    this.game.weather.forced = weather && { ...FINE, ...weather };
  }
  get weather() {
    return this.game.weather.now;
  }
  /** The clock in the sky. */
  setHour(hour: number) {
    const { stage, time } = this.game;
    this.save.hour = hour;
    this.game.together.setDay(hour, false);
    stage.setHour(hour, time, this.game.weather.now);
    this.game.jobs.light(stage.light.dusk);
    stage.lightAround(this.car.x, this.car.y, this.car.z);
    this.game.nightLights.update();
  }

  // ---- Pictures ---------------------------------------------------------------------------------
  clearToasts() {
    document.querySelectorAll('.toast').forEach((t) => t.remove());
  }
  hideUi() {
    this.game.hud.root.style.display = 'none';
    document.querySelector<HTMLElement>('.toasts')!.style.display = 'none';
  }
  /** Draws one picture from anywhere. */
  lookFrom(from: [number, number, number], at: [number, number, number], fieldOfView = 45) {
    const { stage, navigator } = this.game;
    stage.camera.fov = fieldOfView;
    stage.camera.updateProjectionMatrix();
    stage.camera.position.set(...from);
    stage.camera.lookAt(...at);
    stage.camera.updateMatrixWorld();
    this.game.city.island.update(stage.camera.position, this.time, true);
    moveAir(this.time, this.game.ground.height(from[0], from[2], from[1]), 0);
    this.game.props.show(stage.camera.position);
    this.game.surprises.hideouts.show(stage.camera.position);
    stage.lightAround(...at);
    this.game.nightLights.update();
    navigator.hideArrows();
    this.draw();
  }
  /** Programs on the graphics card. A new one while somebody drives is a long frame. */
  get programs() {
    return this.game.stage.renderer.info.programs!.length;
  }
  /** Only what stands still: nobody drives, walks, flies or points the way. */
  emptyWorld() {
    const { game } = this;
    this.hideUi();
    for (const { group } of [game.traffic, game.countryTraffic, game.people, game.nature, game.effects])
      group.visible = false;
    game.player.mesh.root.visible = false;
    for (const p of game.jobs.startPoints) p.marker.group.visible = false;
    game.navigator.hideArrows();
  }
  /** The world gets ready for somebody who looks from here: which houses, trees and fields are drawn with all details. `whole`: at once. */
  prepare(eye: [number, number, number], time: number, whole = false) {
    const { city, props, surprises, stage } = this.game,
      at = stage.camera.position.clone().set(...eye);
    city.update(time, at, { x: eye[0], y: eye[1], z: eye[2], yaw: 0 });
    if (whole) city.island.update(at, time, true);
    props.show(at);
    surprises.hideouts.show(at);
  }
  /** Moves only the eye. What is drawn with all details stays as it was. */
  lookAt(eye: [number, number, number], at: [number, number, number]) {
    const { stage } = this.game;
    stage.setFieldOfView(60);
    stage.camera.position.set(...eye);
    stage.camera.lookAt(...at);
    stage.camera.updateMatrixWorld();
    stage.lightAround(eye[0], eye[1] - 1.5, eye[2]);
  }
  /** Draws, and returns every pixel. No wind blows, so two pictures differ only where something has changed. */
  pixels(): Pixels {
    const { x, y, z } = this.eye;
    moveWater(0);
    moveGrass(0);
    moveLeaves(0, { x, y, z, yaw: 0 });
    this.draw();
    const gl = this.game.stage.renderer.getContext(),
      wide = gl.drawingBufferWidth,
      high = gl.drawingBufferHeight,
      colors = new Uint8Array(wide * high * 4);
    gl.readPixels(0, 0, wide, high, gl.RGBA, gl.UNSIGNED_BYTE, colors);
    return { colors, wide, high };
  }
  /** The car stands here, driving so fast, and the camera behind it gets one more moment. `first`: it was somewhere else before. */
  cameraBehind(x: number, z: number, yaw: number, speed: number, first: boolean, back = false, dt = 1 / 60) {
    const { camera, ground, input } = this.game;
    input.look.back = back;
    Object.assign(this.car, { x, z, y: ground.height(x, z, this.car.y), yaw });
    this.car.vx = Math.sin(yaw) * speed;
    this.car.vz = Math.cos(yaw) * speed;
    if (first) camera.snap();
    camera.update(dt);
    return Math.hypot(this.eye.x - x, this.eye.z - z);
  }
  /** Everything in the picture as numbers: how many corners, where, and how big. */
  shapes() {
    const out: string[] = [],
      n = (v: number) => Math.round(v * 100) / 100,
      { scene } = this.game.stage;
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      const p = (o as THREE.Mesh).geometry?.attributes?.position as THREE.BufferAttribute | undefined;
      if (!p || !o.visible) return;
      let sum = 0;
      for (let i = 0; i < p.array.length; i++) sum += Math.abs(p.array[i]) * ((i % 97) + 1);
      out.push([p.count, n(sum / p.array.length), ...o.matrixWorld.elements.slice(12, 15).map(n)].join());
    });
    return out.sort();
  }
}
