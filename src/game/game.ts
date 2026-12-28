import * as THREE from 'three';
import { Sound } from '../audio/sound';
import { clamp, damp, lerp, makeRng, pick, wrapAngle } from '../core/math';
import { Input } from '../input/input';
import { Hud, type MapPin } from '../ui/hud';
import { DEFAULT_PAINT, Screens, type ScreenHost } from '../ui/screens';
import { WheelSetup } from '../ui/wheelSetup';
import { Car } from '../vehicles/carPhysics';
import { CarMesh } from '../vehicles/carMesh';
import { carSpec } from '../vehicles/catalog';
import type { City } from '../world/city';
import { makeColliders, type Colliders } from '../world/colliders';
import { BLOCKS, CITY_HALF, LANE, PITCH, directionOf, makeGround, onRoad, roadAt, route, shore, pathLength, type Building, type Layout, type Point, type Spot } from '../world/plan';
import { People, makePerson } from '../world/people';
import { Props, duckMesh } from '../world/props';
import { skyReflections } from '../graphics/sky';
import { Traffic } from '../world/traffic';
import { Police, SPEED_LIMIT, Thief, type Target } from './chase';
import { Debris, Fire, Hose } from '../effects/effects';
import { claim, suggestion } from '../rules/goals';
import { CHAT, JOBS, Job, MEDALS, RACES, raceStart, type JobKind, type Race } from '../rules/jobs';
import { MARKER_RADIUS, Marker, Puffs, SMOKE, arrowMesh, starMesh } from '../effects/markers';
import { VIEWS, load, store, type View } from '../rules/save';

const STEP = 1 / 120;
const TURN = new THREE.Quaternion(), EULER = new THREE.Euler();
/** Seconds of water until a fire is out. */
const HOSE = 2.6;
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
interface Guest { mesh: THREE.Mesh; mode: 'wait' | 'enter' | 'leave'; time: number }
interface Giver { kind: JobKind | 'garage'; race?: Race; marker: Marker; x: number; z: number; icon: string; name: string; about: string; armed: boolean }
const OUCH = ['Whoa!', 'Hey!', 'Wheee!', 'My ice cream!', 'Boing!', 'Watch out!', 'Again! Again!'];

export class Game {
  private readonly save = load();
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1800);
  private readonly sun = new THREE.DirectionalLight(0xfff1d6, 3);
  private readonly layout: Layout;
  private readonly ground: ReturnType<typeof makeGround>;
  private readonly solid: Colliders;
  private readonly people: People;
  private readonly props: Props;
  private readonly traffic = new Traffic(16);
  private readonly sound = new Sound();
  private readonly input = new Input();
  private readonly hud: Hud;
  private readonly screens: Screens;
  private readonly host: ScreenHost;
  private readonly car: Car;
  private mesh: CarMesh;
  private readonly puffs = new Puffs();
  private readonly arrow = arrowMesh();
  private readonly compass = new THREE.Group();
  private readonly stars: (THREE.Mesh | undefined)[];

  private readonly givers: Giver[];
  /** Where the arrow leads without a job, chosen in the list of things to do. */
  private goal?: Giver;
  private readonly target = new Marker('📦', 0xf2553d);
  private job?: Job;
  private guests: Guest[] = [];
  /** Whoever waits at the taxi sign. */
  private fare?: Guest;
  private readonly police = new Police();
  private readonly thief = new Thief();
  private thiefPause = 0;
  private readonly debris = new Debris();
  private readonly fire = new Fire();
  private readonly hose = new Hose();
  private readonly duck = duckMesh();
  /** 0 is new, 1 is broken: the car stops until somebody presses the button. */
  private damage = 0;
  private fixing = 0;
  private smoke = 0;
  private roll = { pins: 0, time: 0 };
  private chat = 0;
  private standing = 0;
  private path: Point[] = [];
  private pathAge = 0;

  private playing = false;
  private setup?: WheelSetup;
  private busy = false;
  private awake = false;
  private listening = 0;
  /** The flight over the city behind the first screen stops after a while. */
  private titleUntil = 45;
  private time = 0;
  private last = 0;
  private rest = 0;
  private frames = 0;
  private wasInside = false;
  private camYaw = 0;
  private glance = 0;
  private shake = 0;
  private squash = 0;
  private bumpPause = 0;
  private jumpFrom?: Point;
  private hint = 0;
  private slow = 0;
  private ratio = Math.min(devicePixelRatio, 2);

  constructor(canvas: HTMLCanvasElement, private ui: HTMLElement, private readonly city: City) {
    const layout = (this.layout = city.layout);
    this.ground = makeGround(layout);
    this.solid = makeColliders(layout);
    this.people = new People(layout, 60);
    this.props = new Props(layout);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    this.scene.background = new THREE.Color(0x9ed8f5);
    this.scene.environment = skyReflections(this.renderer);
    this.scene.environmentIntensity = 0.55;
    this.scene.fog = new THREE.Fog(0xb8e2f5, 160, 620);
    this.scene.add(new THREE.HemisphereLight(0xd8efff, 0xa9ad8a, 1.35), this.sun, this.sun.target);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.05;
    Object.assign(this.sun.shadow.camera, { left: -75, right: 75, top: 75, bottom: -75, near: 10, far: 300 });
    this.clouds();
    this.scene.add(this.city.group, this.people.group, this.props.group, this.traffic.group, this.puffs.mesh, this.target.group, this.camera,
      this.police.group, this.thief.car.mesh.root, this.debris.mesh, this.fire.group, this.hose.mesh, this.duck);
    this.thief.car.mesh.root.visible = this.duck.visible = false;
    this.duck.scale.setScalar(1.7);
    // The arrow hangs in front of the camera, tilted, so it can be read from every view and never hides.
    this.compass.rotation.x = 0.95;
    this.compass.scale.setScalar(0.62);
    this.compass.add(this.arrow);
    this.camera.add(this.compass);

    const s = this.save, { pizzeria, garage, taxiStand, hospital, school, fireStation, policeStation, duckPark } = this.layout;
    this.car = new Car(carSpec(s.car), this.ground);
    this.mesh = this.makeMesh();
    this.car.place(pizzeria.stop.x - 24, pizzeria.stop.z, Math.PI / 2);
    this.camYaw = this.car.yaw;

    const giver = (kind: Giver['kind'], at: Point, icon: string, name: string, about: string, color: number, race?: Race): Giver =>
      ({ kind, race, icon, name, about, x: at.x, z: at.z, armed: true, marker: new Marker(icon, color).set(at.x, at.z) });
    const job = (kind: JobKind, at: Spot) => giver(kind, at, JOBS[kind].icon, JOBS[kind].name, JOBS[kind].about, JOBS[kind].color);
    this.givers = [
      job('pizza', pizzeria.stop), job('taxi', taxiStand), job('fire', fireStation.stop), job('thief', policeStation.stop),
      job('bus', school.stop), job('ambulance', hospital.stop), job('ducks', duckPark),
      ...RACES.map((race) => giver('race', raceStart(race), '🏁', race.name, JOBS.race.about, JOBS.race.color, race)),
      giver('garage', garage.stop, '🔧', 'Greasy Garage', 'New cars, paint and horns.', 0x4aa8ff),
    ];
    this.newFare();
    for (const g of this.givers) this.scene.add(g.marker.group);
    this.stars = this.layout.stars.map((p, i) => {
      if (s.stars.includes(i)) return undefined;
      const m = starMesh();
      m.position.set(p.x, p.y, p.z);
      this.scene.add(m);
      return m;
    });

    this.hud = new Hud(ui, this.layout);
    this.hud.menuButton.onclick = () => this.pause();
    this.hud.fixButton.onclick = () => this.fix();
    this.host = {
      save: s,
      tasks: () => this.givers.map((g) => ({
        icon: g.race ? MEDALS[s.medals[g.race.id] ?? 0] || g.icon : g.icon, name: g.name,
        about: g.race && s.times[g.race.id] ? `${g.about} Your best time: ${clock(s.times[g.race.id])}` : g.about,
        metres: Math.round(pathLength(route(this.car, g)) / 10) * 10,
        go: () => { if (this.job) this.endJob('Job cancelled'); this.goal = g; g.armed = true; this.pathAge = 9; },
      })),
      changed: () => { this.settings(); store(s); },
      changeCar: () => { this.damage = this.fixing = 0; this.car.spec = carSpec(s.car); this.mesh.dispose(); this.mesh = this.makeMesh(); this.wasInside = false; this.still(); },
      honk: (id) => this.sound.horn(id),
      coin: () => this.sound.coin(3),
      play: () => this.play(),
      wheelSetup: () => this.openSetup(),
      backToRoad: () => this.rescue(),
      setVolume: (v) => this.sound.setVolume(v),
    };
    this.screens = new Screens(ui, this.host);
    this.input.bindings = s.bindings;
    this.settings();
    this.events();
    this.touch();
    this.screens.title(!!s.bindings);
    addEventListener('resize', () => { this.resize(); this.still(); });
    this.resize();
  }

  /** Prepares the graphics card, draws the first picture and lets the game run. */
  async start() {
    this.advance(1 / 60);
    await this.renderer.compileAsync(this.scene, this.camera);
    this.drawMirror();
    this.mesh.sitInside(false);
    this.draw();
    this.sound.load();
    this.wake();
  }

  // ---- Setting up -------------------------------------------------------------------------------

  private makeMesh() {
    const s = this.save, m = new CarMesh(carSpec(s.car), s.colors[s.car] ?? DEFAULT_PAINT[s.car]);
    this.scene.add(m.root);
    return m;
  }
  private settings() {
    this.car.box.mode = this.save.gearMode;
    this.input.steerRange = this.save.steerRange;
    this.sound.setVolume(this.save.volume);
  }
  private clouds() {
    const rng = makeRng(3), geo = new THREE.IcosahedronGeometry(1, 2), mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0xc8dcec, emissiveIntensity: 0.8, fog: false });
    const mesh = new THREE.InstancedMesh(geo, mat, 130), m = new THREE.Matrix4();
    for (let i = 0; i < 26; i++) {
      const a = rng() * 6.28, r = 180 + rng() * 620, x = Math.cos(a) * r, z = Math.sin(a) * r, y = 115 + rng() * 90;
      for (let k = 0; k < 5; k++) {
        const s = 9 + rng() * 13;
        mesh.setMatrixAt(i * 5 + k, m.makeScale(s * 1.5, s * 0.6, s).setPosition(x + (k - 2) * 13, y + rng() * 5, z + rng() * 10));
      }
    }
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }
  private events() {
    addEventListener('keydown', () => { this.titleUntil = this.time + 45; this.listen(); });
    addEventListener('pointermove', () => { if (this.playing || !this.hud.root.classList.contains('hidden')) return; this.titleUntil = this.time + 45; this.wake(); });
    this.input.onFirstKey = () => this.sound.start();
    addEventListener('pointerdown', () => this.sound.start());
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.pause(); store(this.save); } else this.listen(); });
    addEventListener('gamepadconnected', (e) => {
      this.listen();
      this.hud.toast('🎮 Connected', e.gamepad.id.replace(/\(.*\)/, '').trim());
    });
    addEventListener('gamepaddisconnected', (e) => {
      if (this.save.bindings?.steer?.id === e.gamepad.id) { this.pause(); this.hud.toast('🎮 The wheel is unplugged'); }
    });
    this.people.onOuch = (x, y, z, hit) => {
      if (hit) this.sound.boing(); else this.sound.pop();
      if (hit || Math.random() < 0.5) this.hud.say(pick(OUCH), new THREE.Vector3(x, y, z), 1.6);
    };
    this.props.onKnock = (kind) => {
      this.save.stats.knocked++;
      if (kind === 'pin') { this.save.stats.pins++; this.roll.pins++; if (this.roll.pins === 1) this.roll.time = 3.2; this.sound.knock(); return; }
      if (kind === 'hydrant') { this.save.stats.hydrants++; this.sound.splash(); }
      if (kind === 'duck') this.sound.horn('duck', 0.6); else this.sound.knock(kind !== 'crate' && kind !== 'bench' && kind !== 'cone');
    };
    this.traffic.onHonk = () => this.sound.horn('beep', 0.35);
  }
  private touch() {
    if (!matchMedia('(pointer: coarse)').matches || matchMedia('(pointer: fine)').matches) return;
    this.ui.classList.add('is-touch');
    const box = document.createElement('div');
    box.className = 'touch';
    for (const [key, text, side, at] of [['left', '◀', 'left', 18], ['right', '▶', 'left', 116], ['brake', '🛑', 'right', 116], ['gas', '🟢', 'right', 18]] as const) {
      const b = document.createElement('button');
      b.className = 'chip'; b.textContent = text; b.style[side] = `${at}px`;
      b.onpointerdown = (e) => { b.setPointerCapture(e.pointerId); this.input.touch[key] = true; };
      b.onpointerup = b.onpointercancel = () => { this.input.touch[key] = false; };
      box.append(b);
    }
    this.hud.root.append(box);
  }
  private resize() {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(innerWidth, innerHeight, false);
  }

  // ---- Screens ----------------------------------------------------------------------------------

  private play() {
    this.screens.close();
    this.playing = true;
    this.wake();
    this.hud.root.classList.remove('hidden');
    this.sound.start();
    this.sound.pause(false);
    if (this.save.stats.pizzas === 0 && !this.job) this.hud.toast('🍕 Pizza Boing needs a driver!', 'Follow the arrow and stop in the glowing ring.', false, 6);
  }
  private pause() {
    if (!this.playing) return;
    this.playing = false;
    this.sound.pause(true);
    store(this.save);
    this.host.cancelJob = this.job ? () => this.endJob('Job cancelled') : undefined;
    this.screens.pause();
  }
  private openSetup() {
    this.wake();
    this.setup = new WheelSetup(this.save.bindings, () => this.save.steerRange, (b) => {
      this.setup = undefined;
      if (b) {
        this.save.bindings = this.input.bindings = b;
        if (Object.keys(b.gears).length) this.save.gearMode = 'stick';
        this.settings();
        store(this.save);
      }
      if (this.hud.root.classList.contains('hidden')) this.screens.title(!!this.save.bindings);
      else this.screens.pause();
    });
    this.screens.show(this.setup.root);
  }

  // ---- The loop ---------------------------------------------------------------------------------

  /** In a menu nothing moves, so nothing is calculated or drawn: a paused game costs no power. */
  private get asleep() { return !this.playing && !this.setup && !this.busy && (!this.hud.root.classList.contains('hidden') || this.time > this.titleUntil); }
  private wake() {
    if (this.awake) return;
    this.awake = true;
    requestAnimationFrame((t) => { this.last = t; this.frame(t); });
  }
  /** One last picture, for a menu that opens or a car that changes colour. */
  private still() {
    if (this.awake) return;
    this.world(0);
    this.draw();
  }
  /** Menus still listen: to keys at once, and to a wheel or controller ten times a second. */
  private listen = () => {
    clearTimeout(this.listening);
    if (this.awake || document.hidden) return;
    this.input.poll(0.1);
    this.menu();
    if (!this.asleep) this.wake();
    else if (this.input.pads.length) this.listening = window.setTimeout(this.listen, 100);
  };
  private menu() {
    for (const k of this.input.menuKeys) { this.screens.key(k); if (!this.screens.open) break; }
  }

  private frame(now: number) {
    if (this.asleep) { this.awake = false; this.still(); this.listen(); return; }
    requestAnimationFrame((t) => this.frame(t));
    const real = Math.max(0, (now - this.last) / 1000);
    this.last = now;
    if (this.setup) { this.input.poll(real); this.setup.update(this.input.pads); return; }
    this.adapt(real);
    this.advance(Math.min(real, 0.05));
    this.draw();
  }
  /** Slow graphics card: draw fewer pixels rather than fewer frames. */
  private adapt(real: number) {
    if (document.hidden || real > 0.5) return;
    this.slow = damp(this.slow, real, 0.7, Math.min(real, 0.1));
    if (this.time > 4 && this.slow > 0.024 && this.ratio > 0.7) {
      this.ratio = Math.max(0.7, this.ratio * 0.85);
      this.slow = 0.016;
      this.resize();
    }
  }

  /** One frame of the game; tests call it directly to play faster than real time. */
  advance(dt: number) {
    this.time += dt;
    const input = this.input.poll(dt);
    if (this.setup) this.setup.update(this.input.pads);
    else if (this.screens.open) this.menu();
    else if (this.playing) {
      if (this.input.pressed.has('menu')) this.pause();
      if (this.input.pressed.has('camera')) {
        const all = Object.keys(VIEWS) as View[];
        this.save.view = all[(all.indexOf(this.save.view) + 1) % all.length];
        this.hud.toast(`🎥 ${VIEWS[this.save.view]}`, '', false, 1.2);
        store(this.save);
      }
      if (this.input.pressed.has('reset')) this.rescue();
      // Wheels that were set up before there was a button for it: the horn mends a broken car as well.
      if (this.input.pressed.has('fix') || (this.damage >= 1 && this.input.pressed.has('horn'))) this.fix();
      else if (this.input.pressed.has('horn')) {
        this.sound.horn(this.save.horn);
        this.save.stats.honks++;
        this.people.cheer(this.car.x, this.car.z);
      }
    }

    if (this.playing && !this.busy) {
      this.rest += dt;
      if (this.damage >= 1 || this.fixing > 0) { input.gas = 0; input.brake = Math.max(input.brake, 0.25); }
      while (this.rest >= STEP) {
        this.car.step(input, STEP);
        input.shiftUp = input.shiftDown = false;
        this.collide();
        this.gearEvents();
        this.rest -= STEP;
      }
      this.drive(dt, input.gas, input.brake);
    }
    this.world(dt);
    this.hud.updateBubbles(this.camera, dt);
  }

  private gearEvents() {
    const b = this.car.box;
    if (b.grind) { this.sound.grind(); this.hud.toast('😬 Crunch!', 'Press the clutch while you change gears.', false, 2); }
    else if (b.shifted) this.sound.shift();
    if (b.mode !== 'auto' && b.gear === 6 && this.car.speed > this.car.spec.gears[4] * 0.8) this.save.stats.sixth = 1;
  }

  private collide() {
    const c = this.car;
    if (c.bumped) { this.bump(c.bumped, -Math.sin(c.yaw), -Math.cos(c.yaw)); c.bumped = 0; }
    if (c.y > 4) return;
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), off = c.spec.length * 0.28, r = c.spec.width * 0.55;
    for (const s of [1, -1]) {
      const hit = this.solid.hit(c.x + fx * off * s, c.z + fz * off * s, r);
      if (!hit) continue;
      c.x += hit.nx * hit.depth; c.z += hit.nz * hit.depth;
      const into = -(c.vx * hit.nx + c.vz * hit.nz);
      if (into <= 0) continue;
      c.vx += hit.nx * into * 1.3; c.vz += hit.nz * into * 1.3;
      c.vx *= 0.985; c.vz *= 0.985;
      // The end that hits is pushed aside, which turns the car along the wall.
      c.yawRate += clamp((fz * hit.nx - fx * hit.nz) * s * into * 0.12, -2, 2);
      this.bump(into, hit.nx, hit.nz, s);
    }
  }
  /** (nx, nz) points from the obstacle to the car, `end` is 1 for the front of the car and -1 for the back. */
  private bump(speed: number, nx: number, nz: number, end = 0, harm = 1) {
    if (speed < 1.5 || this.bumpPause > 0) return;
    this.bumpPause = 0.25;
    this.sound.crash(speed);
    this.shake = Math.min(1, speed / 14);
    this.job?.bump(speed);
    this.crash((speed - 4.5) * harm, nx, nz, end);
    if (this.damage >= 1) return;
    if (this.job && speed > 5 && this.job.info.care) this.hud.toast(this.job.kind === 'pizza' ? '🍕 Careful, the pizza!' : this.job.riders ? '😵 Your passenger feels dizzy' : '💥 Ouch!', '', false, 1.4);
  }
  /** Dents, flying bits and in the end a car that does not go any more. */
  private crash(force: number, nx: number, nz: number, end: number) {
    if (force <= 0 || this.fixing > 0) return;
    const c = this.car, sin = Math.sin(c.yaw), cos = Math.cos(c.yaw), before = this.damage, tall = c.spec.id === 'monster';
    // Where it was hit, in the space of the car: x to its left, z to the front.
    const l = -(nx * cos - nz * sin), f = -(nx * sin + nz * cos), e = end || Math.sign(f);
    const at = new THREE.Vector3(l * c.spec.width * 0.48, tall ? 2 : 0.72, e * c.spec.length * 0.28 + f * c.spec.length * 0.22), deep = Math.min(0.5, 0.06 + force * 0.024);
    this.mesh.dents.hit(at, new THREE.Vector3(-l * deep, -deep * 0.15, -f * deep), Math.min(1.7, 0.75 + force * 0.045));
    this.damage = Math.min(1, before + force * (tall ? 0.026 : 0.042));
    this.debris.burst(c.x - nx * c.spec.width * 0.5 + sin * at.z * 0.6, c.y + at.y, c.z - nz * c.spec.width * 0.5 + cos * at.z * 0.6, c.vx, c.vz, Math.min(22, 3 + Math.round(force)), this.save.colors[c.spec.id] ?? DEFAULT_PAINT[c.spec.id]);
    if (this.damage >= 1 && before < 1) {
      this.mesh.broken = true;
      this.hud.toast('💥 CRASH! The car is broken', 'One button and it is as good as new.', true, 4);
    } else if (force > 7) this.hud.toast('💥 Crash!', '', false, 1.4);
  }
  /** One button mends everything, for free. */
  private fix() {
    if (!this.damage || this.fixing > 0) return;
    this.fixing = 1.2;
    this.sound.repair();
    if (this.damage > 0.25) this.save.stats.repairs++;
  }
  private mend(dt: number) {
    const c = this.car;
    if (this.fixing > 0) {
      const before = this.fixing;
      this.fixing -= dt;
      this.squash = 0.12 + Math.sin(this.time * 40) * 0.06;
      if (Math.random() < 0.5) this.puffs.add(c.x + (Math.random() - 0.5) * 3, c.y + 0.4 + Math.random(), c.z + (Math.random() - 0.5) * 3, 1.3);
      if (before > 0.5 && this.fixing <= 0.5) { this.mesh.dents.repair(); this.mesh.broken = false; this.damage = 0; }
      if (this.fixing <= 0) { this.fixing = 0; this.hud.toast('🔧 Good as new!', '', false, 1.8); }
    }
    this.smoke -= dt * this.damage;
    if (this.damage > 0.45 && this.smoke < 0) {
      this.smoke = 0.07;
      const front = c.spec.length * 0.4;
      this.puffs.add(c.x + Math.sin(c.yaw) * front, c.y + (c.spec.id === 'monster' ? 2.4 : 1), c.z + Math.cos(c.yaw) * front, 0.7 + this.damage * 0.7, SMOKE);
    }
    const wheel = this.input.wheelConnected, key = wheel ? (this.input.bindings?.actions.fix ? 'your 🔧 button' : 'the horn') : 'F';
    this.hud.showFix(this.fixing > 0 ? '🔧 …' : this.damage >= 1 ? `🔧 Press ${key} to fix the car` : this.damage > 0.12 ? (wheel ? '🔧 Fix' : '🔧 Fix (F)') : '', this.damage >= 1);
    this.mesh.cockpit.crack.visible = this.damage > 0.5;
  }

  private drive(dt: number, gas: number, brake: number) {
    const c = this.car, st = this.save.stats, speed = Math.hypot(c.vx, c.vz);
    this.bumpPause -= dt;

    const contact = this.traffic.update(dt, this.time, { x: c.x, y: c.y, z: c.z, vx: c.vx, vz: c.vz, r: c.spec.width * 0.6 }, this.wild);
    if (contact) {
      const { nx, nz, depth, vx, vz, push } = contact, m = c.spec.mass;
      const into = -((c.vx - vx) * nx + (c.vz - vz) * nz);
      c.x += nx * depth; c.z += nz * depth;
      if (into > 0.5) {
        const share = m / (m + 1.1);
        c.vx += nx * into * 1.3 * (1 - share); c.vz += nz * into * 1.3 * (1 - share);
        push(vx - nx * into * 1.3 * share, vz - nz * into * 1.3 * share);
        this.bump(into, nx, nz, 0, 0.7);
        if (into > 3) this.sound.horn('beep', 0.4);
      }
    }
    this.chase(dt, speed);
    this.mend(dt);
    const round = { x: c.x, y: c.y, z: c.z, vx: c.vx, vz: c.vz, r: c.spec.length * 0.36 };
    const keep = this.props.update(dt, round);
    c.vx *= keep; c.vz *= keep;
    if (keep < 0.96) this.shake = Math.max(this.shake, 0.25);
    this.people.update(dt, this.time, round);
    this.bowling(dt);

    // Jumps
    if (c.airborne && !this.jumpFrom) this.jumpFrom = { x: c.x, z: c.z };
    if (c.landed) {
      const far = this.jumpFrom ? Math.hypot(c.x - this.jumpFrom.x, c.z - this.jumpFrom.z) : 0;
      if (c.landed > 3) { this.sound.crash(c.landed * 0.5); this.shake = Math.max(this.shake, 0.4); this.squash = Math.min(0.3, c.landed * 0.03); for (let i = 0; i < 10; i++) this.puffs.add(c.x + Math.cos(i) * 1.5, 0.3, c.z + Math.sin(i) * 1.5, 1.4); }
      if (far > 7) {
        const record = far > st.bestJump;
        st.bestJump = Math.max(st.bestJump, far);
        this.hud.toast(`🛫 ${far.toFixed(1)} metres!`, record ? 'Your longest jump so far' : '', record);
        if (record) this.sound.fanfare();
      }
      c.landed = 0;
      this.jumpFrom = undefined;
    }
    st.topSpeed = Math.max(st.topSpeed, speed * 3.6);
    if (!c.airborne && c.slip > 2.5 && speed > 6) {
      st.drift += dt;
      const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), back = c.spec.length * 0.33;
      for (const s of [-1, 1]) this.puffs.add(c.x - fx * back + fz * s * 0.8, c.y + 0.2, c.z - fz * back - fx * s * 0.8, clamp(c.slip * 0.13, 0.4, 1.3));
    }

    if (this.ground.surface(c.x, c.z) === 'water' && !c.airborne && (shore(c.x, c.z) > 1 || shore(c.x, c.z) < -20)) {
      st.splashes++;
      this.sound.splash();
      for (let i = 0; i < 25; i++) this.puffs.add(c.x + Math.cos(i) * (i % 4), 0.2 + (i % 5) * 0.5, c.z + Math.sin(i) * (i % 4), 1.7);
      this.hud.toast('🏊 Splash!', 'A friendly whale pushed you back to the road.', false, 3);
      this.rescue();
    }

    this.stars.forEach((m, i) => {
      if (!m || Math.hypot(m.position.x - c.x, m.position.y - c.y - 0.8, m.position.z - c.z) > 3) return;
      m.removeFromParent();
      this.stars[i] = undefined;
      this.save.stars.push(i);
      this.save.money += 5;
      this.sound.fanfare();
      this.hud.toast(`⭐ Star ${this.save.stars.length} of 20!`, '+5 coins', true);
    });

    this.work(dt, speed);
    this.navigate(dt);

    const goals = claim(this.save);
    for (const g of goals) { this.sound.fanfare(); this.hud.toast(`${g.icon} ${g.title}!`, `Goal reached: +${g.reward} coins`, true, 4.5); }
    if (goals.length) this.sound.cheer();
    if (goals.length) store(this.save);

    this.hint -= dt;
    if (c.box.mode !== 'auto' && c.box.gear === 0 && gas > 0.4 && speed < 1 && this.hint < 0) {
      this.hint = 5;
      this.hud.toast('🕹️ The car is in neutral', this.input.hasStick ? 'Put the stick in 1st gear.' : 'Gear up: right paddle or the E key.', false, 3);
    }
    const dead = this.damage >= 1 || this.fixing > 0;
    this.sound.place(clamp(1 + shore(c.x, c.z) / 60, 0, 1), dt);
    this.sound.drive(dead ? 0 : Math.max(0.01, c.box.rev), dead ? 0 : gas, c.airborne ? 0 : c.slip, speed, { bean: 1.15, pickup: 0.85, icecream: 0.95, rocket: 1.3, monster: 0.65 }[c.spec.id], dt);
    this.mesh.update(c.speed, c.steer, brake > 0.1, dt, this.time);
    this.hud.purse(this.save.money, this.save.stars.length);
    this.hud.drawDash(Math.abs(c.speed) * 3.6, c.box.rev, c.box.gear, c.box.mode !== 'auto', this.time);
  }

  // ---- Police, thieves and bowling ----------------------------------------------------------------

  /** Cars that do not stop for anybody. */
  private get wild(): { x: number; z: number }[] {
    return [...this.police.cars, this.thief.car].filter((c) => c.mesh.root.visible);
  }
  private chase(dt: number, speed: number) {
    const c = this.car, kind = this.job?.kind, p: Target = { x: c.x, y: c.y, z: c.z, vx: c.vx, vz: c.vz, yaw: c.yaw, r: c.spec.width * 0.6, mass: c.spec.mass };
    // Fire engines, ambulances and police may be fast, and the roads are closed for a race.
    const strict = kind !== 'fire' && kind !== 'ambulance' && kind !== 'thief' && kind !== 'race';
    if (!strict && this.police.active) this.police.stop();
    const event = this.police.update(dt, this.time, p, this.solid, strict), st = this.save.stats;
    if (event === 'start') { this.hud.toast('🚨 Too fast! The police!', 'Get out of their sight, or stop and say sorry.', true, 4); this.sound.horn('beep', 0.4); }
    if (event === 'escaped' || event === 'bored') this.getAway(event === 'bored' ? 'They went to buy doughnuts.' : 'They cannot see you any more.');
    if (event === 'caught') {
      const fine = Math.min(10, this.save.money);
      st.caught++;
      this.save.money -= fine;
      c.vx = c.vz = 0;
      this.hud.toast('👮 Got you!', fine ? `That costs ${fine} coins. Drive slower, please!` : 'No coins? Then a handshake. Drive slower, please!', true, 4.5);
      this.sound.pop();
      store(this.save);
    }
    this.hud.showChase(this.police.active ? this.police.lost : undefined);
    const town = strict && onRoad(c.x, c.z) && !this.police.active;
    this.hud.showLimit(!town || speed < SPEED_LIMIT * 0.86 ? 'off' : speed > SPEED_LIMIT ? 'over' : 'near');
    if (this.police.active) for (const car of this.police.cars) if (car.mesh.root.visible) this.shove(car.touch(p), 0.35);

    this.thiefPause -= dt;
    if (kind === 'thief') {
      const t = this.thief.car;
      this.thief.update(dt, this.time, p, this.solid);
      Object.assign(this.job!.stop.spot, { x: t.x, z: t.z });
      const hard = this.shove(t.touch(p), 0.3);
      if (hard > 2 && this.thiefPause < 0) { this.thiefPause = 1.3; this.debris.burst(t.x, 1, t.z, c.vx, c.vz, 10, 0x23252b); this.arrive(this.job!); }
      else if (this.job!.left === 0) { this.endJob('🧦 The thief got away!'); this.hud.toast('Try again at the police station.'); }
    }
    this.sound.level('siren', this.police.active ? 0.3 * clamp(1.15 - this.police.nearest / 130, 0.1, 1) : strict || kind === 'race' ? 0 : 0.05, dt);
  }
  private shove(hit: ReturnType<Thief['car']['touch']>, harm: number): number {
    if (!hit) return 0;
    const c = this.car;
    c.x += hit.nx * hit.depth; c.z += hit.nz * hit.depth;
    if (hit.into > 0) {
      const share = 0.55 / c.spec.mass;
      c.vx += hit.nx * hit.into * share; c.vz += hit.nz * hit.into * share;
      this.bump(hit.into, hit.nx, hit.nz, 0, harm);
    }
    return hit.into;
  }
  private getAway(why: string) {
    this.save.stats.escapes++;
    this.save.money += 15;
    this.sound.fanfare();
    this.hud.toast('🕶️ You got away! +15 coins', why, true, 4);
    store(this.save);
  }
  private bowling(dt: number) {
    if (!this.roll.pins || (this.roll.time -= dt) > 0) return;
    const n = this.roll.pins;
    this.roll.pins = 0;
    if (n >= 10) { this.save.stats.strikes++; this.save.money += 20; this.sound.fanfare(); this.sound.cheer(); this.hud.toast('🎳 STRIKE! All ten!', '+20 coins', true, 4); }
    else this.hud.toast(`🎳 ${n} ${n === 1 ? 'pin' : 'pins'}!`, 'They stand up again when you drive away.');
    store(this.save);
  }

  // ---- Jobs -------------------------------------------------------------------------------------

  private work(dt: number, speed: number) {
    const c = this.car, near = (p: Point, r = MARKER_RADIUS - 0.4) => Math.hypot(p.x - c.x, p.z - c.z) < r;
    let inside = false, spraying = false;
    for (const g of this.givers) {
      g.marker.group.visible = !this.job || g.kind === 'garage';
      if (!near(g)) { g.armed = true; continue; }
      if (!g.armed || !g.marker.group.visible) continue;
      inside = true;
      if (speed < 1.2) this.standing += dt;
      if (this.standing > 0.6) {
        g.armed = false;
        this.standing = 0;
        if (this.goal === g) this.goal = undefined;
        if (g.kind === 'garage') this.openGarage(); else this.startJob(g.kind, g.race);
        return;
      }
    }
    const job = this.job;
    if (job && !job.done) {
      job.update(dt);
      const s = job.stop;
      if (s.do === 'through') {
        if (near(s.spot, job.kind === 'race' ? 9 : 4.2)) this.arrive(job);
      } else if (s.do !== 'bump' && near(s.spot)) {
        inside = true;
        if (speed < 1.2) this.standing += dt;
        if (s.do === 'hose') {
          spraying = this.standing > 0.3;
          this.fire.power = clamp(1.1 - this.standing / HOSE, 0.05, 1);
        }
        if (this.standing > (s.do === 'hose' ? HOSE : 0.6)) { this.standing = 0; this.arrive(job); }
      } else if (s.do === 'hose') this.fire.power = 1;
      if (this.job && !job.done) this.showWork(job);
      if (job.riders && CHAT[job.kind as keyof typeof CHAT] && (this.chat -= dt) < 0) {
        this.chat = 11 + Math.random() * 8;
        this.passengerSays(pick(CHAT[job.kind as keyof typeof CHAT]));
      }
    } else if (this.goal) {
      this.hud.showJob(`${this.goal.icon} ${this.goal.name}`, `${Math.round(pathLength(this.path) / 10) * 10} m · stop in the glowing ring`);
    } else {
      const g = suggestion(this.save);
      if (g) { const [n, max] = g.progress(this.save); this.hud.showJob('Free driving', `${g.icon} ${g.title}  (${Math.min(n, max)}/${max})`); }
      else this.hud.showJob('Free driving', '🏆 You did everything! You rule Honk City.');
    }
    this.hose.mesh.visible = false;
    if (spraying) this.hose.spray(new THREE.Vector3(c.x, c.y + (c.spec.id === 'monster' ? 3.2 : 1.7), c.z), this.fire.center, this.time);
    this.sound.level('hose', spraying ? 0.6 : 0, dt);
    this.sound.level('fire', this.fire.group.visible ? 0.8 * clamp(1.2 - this.fire.center.distanceTo(this.camera.position) / 45, 0, 1) * this.fire.power : 0, dt);
    if (!inside) this.standing = 0;
  }
  private showWork(job: Job) {
    const s = job.stop, metres = Math.round(pathLength(this.path) / 10) * 10;
    const care = job.info.care && (job.riders || job.kind === 'pizza') ? job.info.care : undefined;
    if (job.kind === 'race') {
      const m = ([3, 2, 1] as const).find((k) => job.time <= job.medalTime(k));
      this.hud.showJob(job.title, `${clock(job.time)} · ${m ? `${MEDALS[m]} until ${clock(job.medalTime(m))}` : 'keep going!'}`);
      return;
    }
    const text = s.do === 'hose' && this.standing > 0.3 ? 'Hold still, the water is on!' : `${s.do === 'bump' || s.do === 'through' ? '' : `${s.spot.label} · `}${metres} m`;
    this.hud.showJob(job.title, text, { time: job.left / job.limit, care: job.care, icon: care });
  }
  private passengerSays(text: string) {
    const c = this.car;
    this.hud.say(text, new THREE.Vector3(), 3.4, () => (this.save.view === 'inside' ? new THREE.Vector3(0.5, -0.12, -1).applyMatrix4(this.camera.matrixWorld) : new THREE.Vector3(c.x, c.y + 3, c.z)));
  }

  private openGarage() {
    this.playing = false;
    this.sound.pause(false);
    this.sound.hush();
    store(this.save);
    this.car.vx = this.car.vz = 0;
    // Nobody finds a car in a garage.
    if (this.police.active) { this.police.stop(); this.getAway('They drove past the garage.'); }
    if (this.damage) { this.mesh.dents.repair(); this.mesh.broken = false; this.damage = this.fixing = 0; }
    this.screens.garage();
  }

  private startJob(kind: JobKind, race: Race = RACES[0]) {
    const st = this.save.stats;
    const job = (this.job = new Job(kind, this.layout, this.car, kind === 'pizza' ? st.pizzaRounds : kind === 'taxi' ? st.taxi : 0, Math.random, race));
    this.goal = undefined;
    this.sound.fanfare();
    const n = job.stops.length, [big, small] = {
      pizza: [`🍕 ${n} pizzas to deliver!`, 'Be quick, and do not shake them.'],
      taxi: [n > 1 ? '🚕 Two people get in!' : '🚕 Your passenger gets in!', `To ${job.stop.spot.label}, please! Smooth driving means a bigger tip.`],
      bus: ['🎒 Four children are waiting!', 'Fetch them one by one, then drive to school.'],
      ambulance: ['🚑 Two people need the hospital!', 'Fetch them one by one. You may drive fast.'],
      fire: ['🚒 Fire! Three houses!', 'Stop in the ring and hold still while the water runs.'],
      ducks: ['🦆 Six ducks ran away!', 'Just drive through them, no need to stop.'],
      thief: ['🚓 There is the sock thief!', 'Bump the black car three times.'],
      race: ['🏁 Go go go!', `${race.name}: gold is under ${clock(job.kind === 'race' ? job.medalTime(3) : 0)}`],
    }[kind];
    this.hud.toast(big, small, true, 4.5);
    if (kind === 'taxi' && this.fare) {
      for (let i = 0; i < job.riders; i++) {
        const g = i ? { mesh: makePerson(Math.random), mode: 'enter' as const, time: -0.4 } : { ...this.fare, mode: 'enter' as const, time: 0 };
        if (i) { g.mesh.position.copy(this.fare.mesh.position); this.scene.add(g.mesh); }
        this.guests.push(g);
      }
      this.fare = undefined;
      this.sound.door();
      this.chat = 6;
    }
    if (kind === 'thief') { this.thief.start(this.car); this.thief.car.mesh.root.visible = true; Object.assign(job.stop.spot, { x: this.thief.car.x, z: this.thief.car.z }); }
    this.target.group.visible = true;
    this.prepare(job);
  }
  /** Sets the scene at the next stop: somebody waits, a house burns, a duck sits on the road. */
  private prepare(job: Job) {
    const s = job.stop;
    this.pathAge = 9;
    this.target.show(s.do === 'bump' ? '🧦' : s.do === 'hose' ? '🔥' : s.do === 'pickup' ? '👋' : s.do === 'dropoff' ? { bus: '🏫', ambulance: '🏥' }[job.kind as string] ?? '🏠' : job.kind === 'race' ? '🏁' : job.kind === 'ducks' ? '🦆' : '📦', job.kind === 'race' ? 1.9 : s.do === 'bump' ? 0.75 : 1, s.do !== 'bump');
    if (s.do === 'pickup') this.guests.push(this.person(s.spot, s.building!, 'wait', 0, job.kind === 'bus' ? 0.72 : 1));
    if (s.do === 'hose') this.fire.light(s.building!);
    this.duck.visible = job.kind === 'ducks';
    if (this.duck.visible) this.duck.position.set(s.spot.x, 0, s.spot.z);
  }

  /** Somebody on the pavement next to a ring. */
  private person(spot: Point, b: Building, mode: Guest['mode'], aside = 0, size = 1): Guest {
    const mesh = makePerson(Math.random), [dx, dz] = directionOf(b.facing);
    mesh.position.set(spot.x - dx * 5.6 + dz * aside, 0.15, spot.z - dz * 5.6 + dx * aside);
    mesh.userData.size = size;
    mesh.scale.setScalar(size);
    this.scene.add(mesh);
    return { mesh, mode, time: 0 };
  }
  private newFare() {
    this.fare = this.person(this.layout.taxiStand, { facing: 0 } as Building, 'wait');
  }

  private arrive(job: Job) {
    const riders = job.riders, r = job.arrive(), st = this.save.stats, { building, spot } = r.stop, what = r.stop.do;
    const [dx, dz] = building ? directionOf(building.facing) : [0, 0];
    if (r.say) this.hud.say(r.say, building ? new THREE.Vector3(spot.x - dx * 6, 3, spot.z - dz * 6) : new THREE.Vector3(spot.x, 3, spot.z), 3.5);
    if (what === 'pickup') {
      this.sound.door();
      for (const g of this.guests) if (g.mode === 'wait') { g.mode = 'enter'; g.time = 0; }
      this.chat = 5;
    } else if (r.pay && !(job.kind === 'race')) {
      this.save.money += r.pay + r.tip;
      this.sound.coin(r.stars);
      if (job.kind === 'ducks') this.sound.horn('duck', 0.7);
      this.hud.toast(job.kind === 'ducks' ? `🦆 Quack! +${r.pay + r.tip} coins` : `${'⭐'.repeat(r.stars)} +${r.pay + r.tip} coins`, job.kind === 'ducks' ? '' : r.tip ? `with a tip of ${r.tip}` : 'no tip this time');
    } else this.sound.coin(job.index);
    if (what === 'deliver') { st.pizzas++; if (r.perfect) st.perfectPizzas++; }
    if (what === 'hose') { st.fires++; this.fire.group.visible = false; for (let i = 0; i < 14; i++) this.puffs.add(this.fire.center.x + (i % 5) - 2, 1 + (i % 4), this.fire.center.z + (i % 3) - 1, 2); }
    if (what === 'through' && job.kind === 'ducks') st.ducks++;
    if (what === 'dropoff') {
      const out = riders - job.riders;
      for (let i = 0; i < out; i++) this.guests.push(this.person(spot, building!, 'leave', (i - (out - 1) / 2) * 1.4, job.kind === 'bus' ? 0.72 : 1));
      this.sound.door();
      if (job.kind === 'taxi') { st.taxi++; if (r.perfect) st.happyTaxi++; } else if (job.kind === 'bus') st.kids += out; else st.patients += out;
    }
    if (r.done) this.finish(job); else this.prepare(job);
    store(this.save);
  }
  private finish(job: Job) {
    const st = this.save.stats;
    if (job.kind === 'pizza') st.pizzaRounds++;
    if (job.kind === 'thief') st.thieves++;
    if (job.kind === 'race') {
      const id = job.race!.id, best = this.save.times[id], record = !best || job.time < best;
      st.races++;
      this.save.money += job.earned;
      this.save.medals[id] = Math.max(this.save.medals[id] ?? 0, job.medal);
      if (record) this.save.times[id] = job.time;
      this.hud.toast(`${MEDALS[job.medal] || '🏁'} ${clock(job.time)}${record && best ? ' Your best time!' : ''}`, job.medal === 3 ? 'Gold!' : `${job.medal ? '' : 'Bronze is '}${job.medal ? 'The next medal is ' : ''}under ${clock(job.medalTime((job.medal + 1) as 1 | 2 | 3))}`, true, 5);
    }
    this.sound.cheer();
    this.endJob({ pizza: 'All pizzas delivered!', taxi: 'Taxi ride done!', bus: 'Everybody is at school!', ambulance: 'Everybody is at the hospital!', fire: 'All fires are out!', ducks: 'All ducks are back!', thief: 'You caught the thief!', race: 'Finished!' }[job.kind], job.earned);
  }

  private endJob(text: string, earned = 0) {
    if (earned) { this.sound.fanfare(); this.hud.toast(`🎉 ${text}`, `You earned ${earned} coins`, true, 4.5); } else this.hud.toast(text);
    this.job = undefined;
    this.target.group.visible = this.fire.group.visible = this.duck.visible = this.thief.car.mesh.root.visible = false;
    for (const g of this.guests) if (g.mode === 'wait') g.mesh.removeFromParent();
    this.guests = this.guests.filter((g) => g.mode !== 'wait');
    if (!this.fare) this.newFare();
    this.path = [];
  }

  private navigate(dt: number) {
    const c = this.car;
    let to: Point | undefined = this.job && !this.job.done ? this.job.stop.spot : undefined;
    if (!to && this.goal) to = this.goal;
    if (!to && this.save.stats.pizzas === 0) to = this.givers[0];
    this.pathAge += dt;
    if (to && this.pathAge > 0.25) {
      this.path = route(c, to, { x: Math.sin(c.yaw), z: Math.cos(c.yaw) });
      this.pathAge = 0;
    } else if (!to) this.path = [];

    this.arrow.visible = this.path.length > 1;
    if (this.path.length > 1) {
      const next = this.path.find((p, i) => i > 0 && Math.hypot(p.x - c.x, p.z - c.z) > 13) ?? this.path.at(-1)!;
      const want = Math.atan2(next.x - c.x, next.z - c.z);
      // The camera looks along -z, so straight ahead is half a turn.
      const turn = want - (this.save.view === 'inside' || this.save.view === 'bonnet' ? c.yaw : this.camYaw) + Math.PI;
      this.arrow.rotation.y += wrapAngle(turn - this.arrow.rotation.y) * Math.min(1, dt * 8);
      this.compass.position.set(0, Math.tan((this.camera.fov * Math.PI) / 360) * 8 * 0.45 + Math.sin(this.time * 4) * 0.05, -8);
    }
    if (this.job && to) this.target.set(to.x, to.z);
    else this.target.group.visible = false;

    const pins: MapPin[] = this.job ? [{ ...to!, icon: this.job.kind === 'thief' ? '🧦' : '📍', far: true }] : this.givers.map((g) => ({ x: g.x, z: g.z, icon: g.icon, far: g === to || g.kind === 'pizza' || g.kind === 'taxi' || g.kind === 'garage' }));
    if (this.police.active) for (const p of this.police.cars) if (p.mesh.root.visible) pins.push({ x: p.x, z: p.z, icon: '🚓', far: true });
    this.hud.drawMap(c.x, c.z, c.yaw, this.path, pins);
  }

  // ---- Everything around the car ----------------------------------------------------------------

  private rescue() {
    if (this.busy) return;
    this.busy = true;
    void this.hud.blink(() => {
      const c = this.car, i = (v: number) => clamp(Math.round((v + CITY_HALF) / PITCH), 0, BLOCKS);
      const rx = roadAt(i(c.x)), rz = roadAt(i(c.z)), limit = CITY_HALF - 14;
      if (Math.abs(c.x - rx) < Math.abs(c.z - rz)) c.place(rx - LANE, clamp(c.z, -limit, limit), 0);
      else c.place(clamp(c.x, -limit, limit), rz + LANE, Math.PI / 2);
      this.camYaw = c.yaw;
      this.jumpFrom = undefined;
      this.busy = false;
    });
  }

  private world(dt: number) {
    const c = this.car, t = this.time;
    if (!this.playing) {
      const still = { x: c.x, y: c.y, z: c.z, vx: 0, vz: 0, r: 1 };
      this.people.update(dt, t, still);
      this.traffic.update(dt, t, still);
    }
    this.city.update(t, this.camera.position);
    this.puffs.update(dt);
    this.stars.forEach((m) => { if (m) { m.rotation.y = t * 2; } });
    this.debris.update(dt);
    this.fire.update(t);
    if (this.duck.visible) { this.duck.rotation.y = t * 1.4; this.duck.position.y = Math.abs(Math.sin(t * 5)) * 0.5; }
    const fill = Math.min(1, this.standing);
    for (const g of this.givers) g.marker.update(t, fill);
    this.target.update(t, fill);

    for (const g of this.fare ? [...this.guests, this.fare] : this.guests) {
      g.time += dt;
      const p = g.mesh.position, size = (g.mesh.userData.size as number) ?? 1;
      if (g.mode === 'enter') {
        const k = clamp(g.time / 0.6, 0, 1);
        p.set(lerp(p.x, c.x, k), 0.15 + Math.sin(k * Math.PI) * 2, lerp(p.z, c.z, k));
        g.mesh.scale.setScalar(size * (1 - k * 0.8));
        if (k === 1) g.mesh.removeFromParent();
      } else {
        g.mesh.visible = Math.hypot(p.x - c.x, p.z - c.z) < 220;
        p.y = 0.15 + Math.abs(Math.sin(t * 7)) * 0.4;
        g.mesh.rotation.set(0, Math.atan2(c.x - p.x, c.z - p.z), Math.sin(t * 12) * 0.2);
        if (g.mode === 'leave' && g.time > 7) g.mesh.removeFromParent();
      }
    }
    this.guests = this.guests.filter((g) => g.mesh.parent);

    this.squash = damp(this.squash, 0, 7, dt);
    this.mesh.root.position.set(c.x, c.y + 0.08, c.z);
    this.mesh.root.rotation.set(c.pitch, c.yaw, 0, 'YXZ');
    this.mesh.body.rotation.z = c.roll;
    this.mesh.body.position.y = -this.squash * Math.cos(t * 22) * 0.8 + Math.sin(t * 40) * 0.004 * (1 + c.box.rev * 2);

    const sitting = this.save.view === 'inside' && !this.hud.root.classList.contains('hidden');
    this.mesh.sitInside(sitting);
    this.hud.root.classList.toggle('inside', sitting);
    this.look(dt);
    this.sun.target.position.set(c.x, 0, c.z);
    this.sun.position.set(c.x + 70, 120, c.z + 45);
  }

  private look(dt: number) {
    const c = this.car, cam = this.camera, speed = Math.abs(c.speed);
    this.shake = damp(this.shake, 0, 6, dt);
    const jx = (Math.random() - 0.5) * this.shake * 0.5, jy = (Math.random() - 0.5) * this.shake * 0.5;
    if (this.hud.root.classList.contains('hidden')) {
      // Title: a slow flight over the city.
      const a = this.time * 0.05 + 0.6;
      cam.position.set(Math.cos(a) * 120, 52, Math.sin(a) * 120);
      cam.lookAt(0, 0, 0);
      this.setFov(58);
      return;
    }
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), size = c.spec.id === 'monster' ? 1.35 : 1;
    if (this.save.view === 'inside') { this.driverSeat(dt, speed); return; }
    if (this.save.view === 'bonnet') {
      const y = { bean: 1.75, pickup: 2.1, icecream: 2.35, rocket: 1.35, monster: 3.4 }[c.spec.id];
      const at = c.spec.id === 'icecream' ? 1.3 : 0.35;
      cam.position.set(c.x + fx * at, c.y + y + jy * 0.4, c.z + fz * at);
      cam.lookAt(c.x + fx * 12, c.y + y - 0.75 - c.pitch * 8, c.z + fz * 12);
      this.setFov(lerp(68, 82, clamp(speed / 45, 0, 1)));
      return;
    }
    const wide = this.save.view === 'far', back = (wide ? 14 : 8) * size, up = (wide ? 7.5 : 3.7) * size;
    const moving = c.speed < -1.5 ? c.yaw : Math.hypot(c.vx, c.vz) > 4 ? Math.atan2(c.vx, c.vz) : c.yaw;
    const want = c.yaw + clamp(wrapAngle(moving - c.yaw), -0.5, 0.5) * 0.6;
    this.camYaw = wrapAngle(this.camYaw + wrapAngle(want - this.camYaw) * (1 - Math.exp(-5 * dt)));
    const cx = Math.sin(this.camYaw), cz = Math.cos(this.camYaw);
    // Come closer instead of looking through a wall.
    let d = back;
    for (let k = 3; k <= back; k += 0.5) if (this.solid.hit(c.x - cx * k, c.z - cz * k, 0.6)) { d = Math.max(3, k - 0.7); break; }
    cam.position.set(c.x - cx * d + jx, c.y + up * (0.6 + (0.4 * d) / back) + jy, c.z - cz * d + jx);
    cam.lookAt(c.x + cx * 5, c.y + 1.5, c.z + cz * 5);
    this.setFov(lerp(58, 76, clamp(speed / 50, 0, 1)));
  }
  /** Eyes of the driver: fixed to the seat, with a small glance into corners. */
  private driverSeat(dt: number, speed: number) {
    const c = this.car, cam = this.camera, inside = this.mesh.cockpit;
    // The wheel on the screen turns exactly as far as the real one: a T248 has 450 degrees to each side.
    const travel = this.input.wheelConnected ? this.save.steerRange * 450 : 130;
    inside.update({ angle: (c.steer * travel * Math.PI) / 180, kmh: Math.abs(c.speed) * 3.6, top: c.spec.gears.at(-1)! * 3.6, rev: c.box.rev, gear: c.box.gear, sway: c.yawRate * c.speed, time: this.time }, dt);
    this.glance = damp(this.glance, clamp(c.yawRate * 0.16, -0.2, 0.2), 4, dt);
    inside.group.updateWorldMatrix(true, false);
    cam.position.copy(inside.eye).applyMatrix4(inside.group.matrixWorld);
    cam.position.y += Math.sin(this.time * 37) * this.shake * 0.03;
    cam.quaternion.setFromRotationMatrix(inside.group.matrixWorld).multiply(TURN.setFromEuler(EULER.set(-0.075, Math.PI + this.glance, 0, 'YXZ')));
    this.setFov(lerp(62, 68, clamp(speed / 45, 0, 1)));
  }
  /** The mirror is a second, smaller picture of the city, drawn every other frame. */
  private drawMirror() {
    const { mirror, mirrorCamera, group } = this.mesh.cockpit, r = this.renderer;
    mirrorCamera.updateWorldMatrix(true, false);
    group.visible = false;
    r.shadowMap.autoUpdate = false;
    r.setRenderTarget(mirror);
    r.render(this.scene, mirrorCamera);
    r.setRenderTarget(null);
    r.shadowMap.autoUpdate = true;
    group.visible = true;
  }
  /** Draws what the player sees. */
  draw() {
    this.frames++;
    const inside = this.mesh.cockpit.group.visible;
    if (inside && (!this.wasInside || this.frames % (this.ratio < 0.9 ? 4 : 2) === 0)) this.drawMirror();
    this.wasInside = inside;
    this.renderer.render(this.scene, this.camera);
  }
  private setFov(f: number) {
    if (Math.abs(this.camera.fov - f) < 0.05) return;
    this.camera.fov = f;
    this.camera.updateProjectionMatrix();
  }
}
