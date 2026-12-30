import type * as THREE from 'three';
import type { CarInput } from '../core/controls';
import type { Game } from '../game/game';
import { moveAir } from '../graphics/air';
import type { Bindings } from '../input/bindings';
import { JOBS, jobById } from '../rules/jobs';
import { CAR_SPECS, type CarId } from '../vehicles/catalog';
import type { GearMode } from '../vehicles/gearbox';
import { land, onWay, PLACES, planCountry, type Stand } from '../world/plan';

export type Control = (bench: TestBench) => Partial<CarInput>;

/**
 * The one door through which tools control the running game (development only). Tools never touch the insides
 * of the game, so the insides are free to change.
 */
export class TestBench {
  constructor(private readonly game: Game) {}

  // ---- What there is ----------------------------------------------------------------------------
  get save() {
    return this.game.save;
  }
  /** Roads, places and houses of the big island. */
  get island() {
    return { onWay, places: PLACES, country: planCountry(), land };
  }
  /** While the screen is dark after a fall into the water or a jump on the map. */
  get rescuing() {
    return this.game.rescuing;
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
  callPolice() {
    this.game.police.police.call(this.game.player.chaseBody);
  }
  /** Out of the car and into the plane, without the way to the airport. */
  boardPlane() {
    this.game.rides?.boardPlane();
  }
  get riding() {
    return !!this.game.player.ride;
  }
  get plane() {
    return this.game.rides!.plane.pose;
  }
  /** How far the plane leans in the picture. */
  get planeLean() {
    return this.game.rides!.plane.root.rotation.z;
  }
  get propellerStands() {
    return this.game.rides!.plane.propellerStands;
  }
  /** The mirror of the car is painted in every frame. */
  get mirrorOn() {
    return this.game.player.mesh.cockpit.group.visible;
  }
  get skyRing() {
    return this.game.rides!.sky.next;
  }
  startHunt(minutes: number) {
    this.game.startHunt(minutes);
  }
  get path() {
    return this.game.navigator.path;
  }
  get time() {
    return this.game.time;
  }
  get playing() {
    return this.game.playing;
  }
  /** Seconds the car has been standing in a ring. */
  get standing() {
    return this.game.jobs.standing;
  }
  get damage() {
    return this.game.player.damage;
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
    return { frames: render.frame, calls: render.calls, triangles: render.triangles, textures: memory.textures };
  }

  // ---- Doing things -----------------------------------------------------------------------------
  play() {
    this.game.play();
  }
  pause() {
    this.game.pause();
  }
  showTitle() {
    this.game.screens.title(false);
  }
  openGarage() {
    this.game.openGarage();
  }
  openWheelSetup() {
    this.game.openWheelSetup();
  }
  /** A race needs the name of its course: `race:block`. */
  startJob(id: string) {
    this.game.jobs.start(jobById(id));
  }
  endJob() {
    this.game.jobs.end('');
  }
  fix() {
    this.game.player.repair();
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
    this.game.openMap();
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

  /** The clock in the sky. */
  setHour(hour: number) {
    const { stage, time } = this.game;
    this.save.hour = hour;
    stage.setHour(hour, time);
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
