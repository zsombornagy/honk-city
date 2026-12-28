import * as THREE from 'three';
import { Sound } from '../core/audio';
import { clamp, damp, lerp, makeRng, pick, wrapAngle } from '../core/math';
import { Input } from '../input/input';
import { Hud, type MapPin } from '../ui/hud';
import { DEFAULT_PAINT, Screens, type ScreenHost } from '../ui/screens';
import { WheelSetup } from '../ui/wheelSetup';
import { Car } from '../vehicle/car';
import { CarMesh } from '../vehicle/carMesh';
import { carById } from '../vehicle/specs';
import type { City } from '../world/city';
import { makeColliders, type Colliders } from '../world/colliders';
import { BLOCKS, CITY_HALF, LANE, PITCH, makeGround, roadAt, route, shore, pathLength, type Layout, type Point } from '../world/layout';
import { People, makePerson } from '../world/people';
import { Props } from '../world/props';
import { skyReflections } from '../world/sky';
import { Traffic } from '../world/traffic';
import { claim, suggestion } from './goals';
import { Job, TAXI_CHAT, type JobKind } from './jobs';
import { MARKER_RADIUS, Marker, Puffs, arrowMesh, starMesh } from './markers';
import { VIEWS, load, store, type View } from './save';

const STEP = 1 / 120;
const TURN = new THREE.Quaternion(), EULER = new THREE.Euler();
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

  private readonly givers: { kind: JobKind | 'garage'; marker: Marker; x: number; z: number; icon: string; armed: boolean }[];
  private readonly target = new Marker('📦', 0xf2553d);
  private job?: Job;
  private guest?: { mesh: THREE.Mesh; mode: 'wait' | 'enter' | 'ride' | 'leave'; time: number };
  private chat = 0;
  private standing = 0;
  private path: Point[] = [];
  private pathAge = 0;

  private playing = false;
  private setup?: WheelSetup;
  private busy = false;
  private time = 0;
  private last = 0;
  private rest = 0;
  private frames = 0;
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
    this.scene.add(this.city.group, this.people.group, this.props.group, this.traffic.group, this.puffs.mesh, this.target.group, this.camera);
    // The arrow hangs in front of the camera, tilted, so it can be read from every view and never hides.
    this.compass.rotation.x = 0.95;
    this.compass.scale.setScalar(0.62);
    this.compass.add(this.arrow);
    this.camera.add(this.compass);

    const s = this.save, { pizzeria, garage, taxiStand } = this.layout;
    this.car = new Car(carById(s.car), this.ground);
    this.mesh = this.makeMesh();
    this.car.place(pizzeria.stop.x - 24, pizzeria.stop.z, Math.PI / 2);
    this.camYaw = this.car.yaw;

    this.givers = [
      { kind: 'pizza' as const, icon: '🍕', color: 0xffa726, at: pizzeria.stop },
      { kind: 'taxi' as const, icon: '🚕', color: 0xffd23e, at: taxiStand },
      { kind: 'garage' as const, icon: '🔧', color: 0x4aa8ff, at: garage.stop },
    ].map((g) => ({ kind: g.kind, icon: g.icon, x: g.at.x, z: g.at.z, armed: true, marker: new Marker(g.icon, g.color).set(g.at.x, g.at.z) }));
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
    this.host = {
      save: s,
      changed: () => { this.settings(); store(s); },
      changeCar: () => { this.car.spec = carById(s.car); this.mesh.dispose(); this.mesh = this.makeMesh(); },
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
    addEventListener('resize', () => this.resize());
    this.resize();
  }

  /** Prepares the graphics card, draws the first picture and lets the game run. */
  async start() {
    this.advance(1 / 60);
    await this.renderer.compileAsync(this.scene, this.camera);
    this.drawMirror();
    this.mesh.sitInside(false);
    this.draw();
    requestAnimationFrame((t) => { this.last = t; this.frame(t); });
  }

  // ---- Setting up -------------------------------------------------------------------------------

  private makeMesh() {
    const s = this.save, m = new CarMesh(carById(s.car), s.colors[s.car] ?? DEFAULT_PAINT[s.car]);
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
    this.input.onFirstKey = () => this.sound.start();
    addEventListener('pointerdown', () => this.sound.start());
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.pause(); store(this.save); } });
    addEventListener('gamepadconnected', (e) => {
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
      if (kind === 'hydrant') { this.save.stats.hydrants++; this.sound.splash(); }
      if (kind === 'duck') this.sound.horn('duck', 0.6); else this.sound.knock();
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
    this.hud.root.classList.remove('hidden');
    this.sound.start();
    this.sound.pause(false);
    if (this.save.stats.pizzas === 0 && !this.job) this.hud.toast('🍕 Pizza Boing needs a driver!', 'Follow the arrow and stop in the glowing ring.', false, 6);
  }
  private pause() {
    if (!this.playing) return;
    this.playing = false;
    this.sound.pause(true);
    this.host.cancelJob = this.job ? () => this.endJob('Job cancelled') : undefined;
    this.screens.pause();
  }
  private openSetup() {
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

  private frame(now: number) {
    requestAnimationFrame((t) => this.frame(t));
    const real = Math.max(0, (now - this.last) / 1000);
    this.last = now;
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
    else if (this.screens.open) for (const k of this.input.menuKeys) { this.screens.key(k); if (!this.screens.open) break; }
    else if (this.playing) {
      if (this.input.pressed.has('menu')) this.pause();
      if (this.input.pressed.has('camera')) {
        const all = Object.keys(VIEWS) as View[];
        this.save.view = all[(all.indexOf(this.save.view) + 1) % all.length];
        this.hud.toast(`🎥 ${VIEWS[this.save.view]}`, '', false, 1.2);
        store(this.save);
      }
      if (this.input.pressed.has('reset')) this.rescue();
      if (this.input.pressed.has('horn')) {
        this.sound.horn(this.save.horn);
        this.save.stats.honks++;
        this.people.cheer(this.car.x, this.car.z);
      }
    }

    if (this.playing && !this.busy) {
      this.rest += dt;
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
    if (c.bumped) { this.bump(c.bumped); c.bumped = 0; }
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
      this.bump(into);
    }
  }
  private bump(speed: number) {
    if (speed < 1.5 || this.bumpPause > 0) return;
    this.bumpPause = 0.25;
    this.sound.crash(speed);
    this.shake = Math.min(1, speed / 14);
    this.job?.bump(speed);
    if (this.job && speed > 5) this.hud.toast(this.job.kind === 'pizza' ? '🍕 Careful, the pizza!' : this.guest?.mode === 'ride' ? '😵 Your passenger feels dizzy' : '💥 Ouch!', '', false, 1.4);
  }

  private drive(dt: number, gas: number, brake: number) {
    const c = this.car, st = this.save.stats, speed = Math.hypot(c.vx, c.vz);
    this.bumpPause -= dt;

    const contact = this.traffic.update(dt, this.time, { x: c.x, y: c.y, z: c.z, vx: c.vx, vz: c.vz, r: c.spec.width * 0.6 });
    if (contact) {
      const { nx, nz, depth, vx, vz, push } = contact, m = c.spec.mass;
      const into = -((c.vx - vx) * nx + (c.vz - vz) * nz);
      c.x += nx * depth; c.z += nz * depth;
      if (into > 0.5) {
        const share = m / (m + 1.1);
        c.vx += nx * into * 1.3 * (1 - share); c.vz += nz * into * 1.3 * (1 - share);
        push(vx - nx * into * 1.3 * share, vz - nz * into * 1.3 * share);
        this.bump(into);
        if (into > 3) this.sound.horn('beep', 0.4);
      }
    }
    const round = { x: c.x, y: c.y, z: c.z, vx: c.vx, vz: c.vz, r: c.spec.length * 0.36 };
    const keep = this.props.update(dt, round);
    c.vx *= keep; c.vz *= keep;
    if (keep < 0.96) this.shake = Math.max(this.shake, 0.25);
    this.people.update(dt, this.time, round);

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
    if (goals.length) store(this.save);

    this.hint -= dt;
    if (c.box.mode !== 'auto' && c.box.gear === 0 && gas > 0.4 && speed < 1 && this.hint < 0) {
      this.hint = 5;
      this.hud.toast('🕹️ The car is in neutral', this.input.hasStick ? 'Put the stick in 1st gear.' : 'Gear up: right paddle or the E key.', false, 3);
    }
    this.sound.drive(c.box.rev, gas, c.airborne ? 0 : c.slip, speed, { bean: 1.15, pickup: 0.85, icecream: 0.95, rocket: 1.3, monster: 0.65 }[c.spec.id], dt);
    this.mesh.update(c.speed, c.steer, brake > 0.1, dt, this.time);
    this.hud.purse(this.save.money, this.save.stars.length);
    this.hud.drawDash(Math.abs(c.speed) * 3.6, c.box.rev, c.box.gear, c.box.mode !== 'auto', this.time);
  }

  // ---- Jobs -------------------------------------------------------------------------------------

  private work(dt: number, speed: number) {
    const c = this.car, near = (p: Point) => Math.hypot(p.x - c.x, p.z - c.z) < MARKER_RADIUS - 0.4;
    let inside = false;
    for (const g of this.givers) {
      g.marker.group.visible = !this.job || g.kind === 'garage';
      if (!near(g)) { g.armed = true; continue; }
      if (!g.armed || !g.marker.group.visible) continue;
      inside = true;
      if (speed < 1.2) this.standing += dt;
      if (this.standing > 0.6) {
        g.armed = false;
        this.standing = 0;
        if (g.kind === 'garage') this.openGarage(); else this.startJob(g.kind);
        return;
      }
    }
    const job = this.job;
    if (job && !job.done) {
      job.update(dt);
      if (near(job.stop.spot)) {
        inside = true;
        if (speed < 1.2) this.standing += dt;
        if (this.standing > 0.6) { this.standing = 0; this.arrive(job); }
      }
      if (this.job && !job.done) {
        const s = job.stop, n = job.index + 1, metres = Math.round(pathLength(this.path) / 10) * 10;
        const title = s.do === 'deliver' ? `🍕 Pizza ${n} of ${job.stops.length}` : s.do === 'pickup' ? '🚕 Pick up your passenger' : '🚕 Take your passenger';
        this.hud.showJob(title, `to ${s.spot.label} · ${metres} m`, { time: job.left / job.limit, care: job.care, icon: job.kind === 'pizza' ? '🍕' : '😀' });
      }
      if (this.guest?.mode === 'ride' && (this.chat -= dt) < 0) {
        this.chat = 11 + Math.random() * 8;
        this.hud.say(pick(TAXI_CHAT), new THREE.Vector3(), 3.4, () => (this.save.view === 'inside' ? new THREE.Vector3(0.5, -0.12, -1).applyMatrix4(this.camera.matrixWorld) : new THREE.Vector3(c.x, c.y + 3, c.z)));
      }
    } else {
      const g = suggestion(this.save);
      if (g) { const [n, max] = g.progress(this.save); this.hud.showJob('Free driving', `${g.icon} ${g.title}  (${Math.min(n, max)}/${max})`); }
      else this.hud.showJob('Free driving', '🏆 You did everything! You rule Honk City.');
    }
    if (!inside) this.standing = 0;
  }

  private openGarage() {
    this.playing = false;
    this.sound.pause(false);
    this.sound.drive(0, 0, 0, 0, 0.01, 1);
    this.car.vx = this.car.vz = 0;
    this.screens.garage();
  }

  private startJob(kind: JobKind) {
    const st = this.save.stats;
    this.job = new Job(kind, this.layout, this.car, kind === 'pizza' ? st.pizzaRounds : 0);
    this.sound.fanfare();
    if (kind === 'pizza') this.hud.toast(`🍕 ${this.job.stops.length} pizzas to deliver!`, 'Be quick, and do not shake them.', true, 4);
    else { this.hud.toast('🚕 Somebody needs a ride!', 'Smooth driving means a bigger tip.', true, 4); this.guestAt('wait'); }
    this.target.group.visible = true;
    this.pathAge = 9;
  }

  /** The passenger stands on the pavement next to the ring. */
  private guestAt(mode: 'wait' | 'leave') {
    this.guest?.mesh.removeFromParent();
    const mesh = this.guest?.mesh ?? makePerson(Math.random), s = this.job!.stops[mode === 'wait' ? 0 : 1];
    const b = s.building, d = Math.hypot(b.x - s.spot.x, b.z - s.spot.z);
    mesh.position.set(s.spot.x + ((b.x - s.spot.x) / d) * 5.6, 0.15, s.spot.z + ((b.z - s.spot.z) / d) * 5.6);
    this.scene.add(mesh);
    this.guest = { mesh, mode, time: 0 };
  }

  private arrive(job: Job) {
    const r = job.arrive(), st = this.save.stats, { building, spot } = r.stop;
    const d = Math.hypot(building.x - spot.x, building.z - spot.z);
    const door = new THREE.Vector3(spot.x + ((building.x - spot.x) / d) * 6, 3, spot.z + ((building.z - spot.z) / d) * 6);
    this.hud.say(r.say, door, 3.5);
    if (r.stop.do === 'pickup') {
      this.sound.pop();
      this.guest!.mode = 'enter'; this.guest!.time = 0;
      this.chat = 5;
    } else {
      this.save.money += r.pay + r.tip;
      this.sound.coin(r.stars);
      this.hud.toast(`${'⭐'.repeat(r.stars)} +${r.pay + r.tip} coins`, r.tip ? `with a tip of ${r.tip}` : 'no tip this time');
      if (r.stop.do === 'deliver') { st.pizzas++; if (r.perfect) st.perfectPizzas++; }
      else { st.taxi++; if (r.perfect) st.happyTaxi++; this.job = job; this.guestAt('leave'); }
    }
    this.pathAge = 9;
    if (r.done) {
      if (job.kind === 'pizza') st.pizzaRounds++;
      this.endJob(job.kind === 'pizza' ? 'All pizzas delivered!' : 'Taxi ride done!', job.earned);
    }
    store(this.save);
  }

  private endJob(text: string, earned = 0) {
    if (earned) { this.sound.fanfare(); this.hud.toast(`🎉 ${text}`, `You earned ${earned} coins`, true, 4.5); } else this.hud.toast(text);
    this.job = undefined;
    this.target.group.visible = false;
    if (this.guest && this.guest.mode !== 'leave') { this.guest.mesh.removeFromParent(); this.guest = undefined; }
    this.path = [];
  }

  private navigate(dt: number) {
    const c = this.car;
    let to: Point | undefined = this.job && !this.job.done ? this.job.stop.spot : undefined;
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

    const pins: MapPin[] = this.job ? [{ ...to!, icon: '📍' }] : this.givers.map((g) => ({ x: g.x, z: g.z, icon: g.icon }));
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
    for (const g of this.givers) g.marker.update(t, this.standing);
    this.target.update(t, this.standing);

    const g = this.guest;
    if (g) {
      g.time += dt;
      const p = g.mesh.position;
      if (g.mode === 'enter') {
        const k = clamp(g.time / 0.6, 0, 1);
        p.set(lerp(p.x, c.x, k), 0.15 + Math.sin(k * Math.PI) * 2, lerp(p.z, c.z, k));
        g.mesh.scale.setScalar(1 - k * 0.8);
        if (k === 1) { g.mesh.removeFromParent(); g.mode = 'ride'; }
      } else if (g.mode !== 'ride') {
        g.mesh.scale.setScalar(1);
        p.y = 0.15 + Math.abs(Math.sin(t * 7)) * 0.4;
        g.mesh.rotation.set(0, Math.atan2(c.x - p.x, c.z - p.z), Math.sin(t * 12) * 0.2);
        if (g.mode === 'leave' && g.time > 7) { g.mesh.removeFromParent(); this.guest = undefined; }
      }
    }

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
    if (this.mesh.cockpit.group.visible && this.frames % (this.ratio < 0.9 ? 4 : 2) === 0) this.drawMirror();
    this.renderer.render(this.scene, this.camera);
  }
  private setFov(f: number) {
    if (Math.abs(this.camera.fov - f) < 0.05) return;
    this.camera.fov = f;
    this.camera.updateProjectionMatrix();
  }
}
