import type { Game } from '../game/game';
import type { CarInput } from '../vehicle/car';
import type { BodyKind } from '../vehicle/specs';

export type Control = (bench: TestBench) => Partial<CarInput>;

/**
 * The one door through which tools and tests control the running game (development only).
 * Tools never touch the insides of the game, so the insides are free to change.
 */
export class TestBench {
  private live?: (now: number) => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private readonly g: any;
  constructor(game: Game) { this.g = game; }

  // ---- What there is ---------------------------------------------------------------------------
  get save() { return this.g.save; }
  get car() { return this.g.car; }
  get layout() { return this.g.layout; }
  get job() { return this.g.job; }
  get police() { return this.g.police; }
  get thief() { return this.g.thief.car; }
  get traffic() { return this.g.traffic.positions; }
  get path() { return this.g.path; }
  get time(): number { return this.g.time; }
  get playing(): boolean { return this.g.playing; }
  /** Seconds the car has been standing in a ring. */
  get standing(): number { return this.g.standing; }
  get damage(): number { return this.g.damage; }
  get fixing(): boolean { return this.g.fixing > 0; }
  get dented(): boolean { return this.g.mesh.dents.any; }
  get raceIds(): string[] { return this.g.givers.filter((x: { race?: unknown }) => x.race).map((x: { race: { id: string } }) => x.race.id); }
  get sounds(): string[] { return this.g.sound.ready; }
  get audioState(): string | undefined { return this.g.sound.ctx?.state; }
  /** How loud and how high everything that goes on sounds at the moment. */
  get levels(): number[] {
    const s = this.g.sound;
    if (!s.ctx) return [];
    return [s.engine.a.frequency.value, s.engine.gain.gain.value, s.tyres.gain.value, s.wind.gain.value, s.out.gain.value, ...['engine', 'rumble', 'skid', 'siren', 'hose', 'fire', 'city', 'waves'].map((n) => s.loops.get(n)?.gain.gain.value ?? -1)];
  }
  get loopAwake(): boolean { return this.g.awake; }
  get render() { const i = this.g.renderer.info; return { frames: i.render.frame, calls: i.render.calls, triangles: i.render.triangles, textures: i.memory.textures }; }

  // ---- Doing things ------------------------------------------------------------------------------
  play() { this.g.play(); }
  pause() { this.g.pause(); }
  openGarage() { this.g.openGarage(); }
  openWheelSetup() { this.g.openSetup(); }
  startJob(kind: string, raceId?: string) { this.g.startJob(kind, this.g.givers.find((x: { race?: { id: string } }) => x.race && x.race.id === raceId)?.race); }
  endJob() { this.g.endJob(''); }
  fix() { this.g.fix(); }
  changeCar(id: BodyKind) { this.g.save.car = id; this.g.host.changeCar(); }
  setGearMode(mode: string) { this.g.save.gearMode = mode; this.g.settings(); }
  place(x: number, z: number, yaw: number, speed = 0) {
    this.car.place(x, z, yaw);
    this.car.vx = Math.sin(yaw) * speed;
    this.car.vz = Math.cos(yaw) * speed;
  }
  /** Everything in the picture as numbers: how many corners, where, and how big. */
  shapes() {
    const out: string[] = [], n = (v: number) => Math.round(v * 100) / 100;
    this.g.scene.updateMatrixWorld(true);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.g.scene.traverse((o: any) => {
      const p = o.geometry?.attributes?.position;
      if (!p || !o.visible) return;
      let sum = 0;
      for (let i = 0; i < p.array.length; i += 1) sum += Math.abs(p.array[i]) * ((i % 97) + 1);
      out.push([p.count, n(sum / p.array.length), ...o.matrixWorld.elements.slice(12, 15).map(n)].join());
    });
    return out.sort();
  }
  resetPins() { for (const p of this.g.props.items) if (p.kind === 'pin') this.g.props.reset(p); }

  // ---- Time --------------------------------------------------------------------------------------
  /** From now on time only passes in `run`. */
  freeze() {
    this.g.adapt = () => {};
    this.live = this.g.frame.bind(this.g);
    this.g.frame = () => {};
  }
  /** Back to the real clock. */
  unfreeze() {
    if (this.live) this.g.frame = this.live;
    this.g.awake = false;
    this.g.wake();
  }
  tick(dt = 1 / 60) { this.g.advance(dt); }
  draw() { this.g.draw(); }
  run(seconds: number, control?: Control, draw = true) {
    const input = this.g.input, poll = input.poll.bind(input);
    if (control) input.poll = (dt: number) => ({ ...poll(dt), ...control(this) });
    for (let t = 0; t < seconds; t += 1 / 60) this.tick();
    input.poll = poll;
    if (draw) this.draw();
  }

  // ---- Pictures ----------------------------------------------------------------------------------
  clearToasts() { document.querySelectorAll('.toast').forEach((t) => t.remove()); }
  hideUi() { this.g.hud.root.style.display = 'none'; document.querySelector<HTMLElement>('.toasts')!.style.display = 'none'; }
  /** Draws one picture from anywhere. */
  lookFrom(from: [number, number, number], at: [number, number, number], fov = 45) {
    const { camera, sun, arrow } = this.g;
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.position.set(...from);
    camera.lookAt(...at);
    sun.position.set(at[0] + 70, 120, at[2] + 45);
    sun.target.position.set(at[0], 0, at[2]);
    arrow.visible = false;
    this.draw();
  }
}
