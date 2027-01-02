import * as THREE from 'three';
import { clamp, damp } from '../core/math';
import { Batch, canvasTexture, FONT } from '../graphics/batch';
import { dimAtNight } from '../graphics/lamplight';
import { patch } from '../graphics/shaders';
import { staysDry } from '../graphics/wetGround';
import type { CarSpec, Seat } from './catalog';
import { crackWeb } from './cracks';
import { pebble } from './loft';
import { WetGlass } from './wetGlass';

const SOFT = 0x23252b,
  LIGHT = 0x3a3d45,
  CHROME = 0xcfd5db;
const matt = staysDry(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMapIntensity: 0.35 }));
const shiny = staysDry(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.7, envMapIntensity: 0.8 }),
);

export interface CockpitState {
  angle: number;
  kmh: number;
  top: number;
  rev: number;
  gear: number;
  sway: number;
  time: number;
  /** 0 is new, 1 is broken. */
  damage: number;
  /** Drops on the windscreen, 0 to 1. */
  rain?: number;
}

/** The mirror hangs so far on the way from the eye to the windscreen. */
const NEAR = 0.75;
/** Degrees: so much below the upper edge of the windscreen the mirror hangs, and no higher than that, or the chips of the display would cover it. */
const MIRROR = { below: 5, most: 19 };
/**
 * In the middle, at the upper edge of the windscreen. In a low car that window is narrow, and a mirror in its middle would hide the next crossing.
 */
export function mirrorPlace({ eye: [x, y, z], roof, header }: Seat) {
  const far = header + 0.03 - z,
    degrees = Math.PI / 180,
    edge = Math.atan2(roof - y, header - z) / degrees,
    up = Math.min(MIRROR.most, edge - MIRROR.below) * degrees;
  return new THREE.Vector3(x * (1 - NEAR), y + Math.tan(up) * far * NEAR, z + far * NEAR);
}

/** Where the dashboard ends, towards the driver whose eyes are at `z`. */
const dashboardFace = (z: number) => z + 0.6;
/** What does not move becomes three meshes: one for each material. */
type Parts = Record<'soft' | 'metal' | 'painted', Batch>;
/**
 * What the driver sees: dashboard, working gauges, steering wheel, gear stick, and a mirror that shows
 * the road behind. Pillars, roof and doors are the car's own shell seen from the inside.
 */
export class Cockpit {
  readonly group = new THREE.Group();
  readonly eye: THREE.Vector3;
  /** Looks out of the back of the car; the game draws its picture into `mirror`. */
  readonly mirrorCamera = new THREE.PerspectiveCamera(17, 3.4, 0.3, 320);
  readonly mirror = new THREE.WebGLRenderTarget(680, 200, { type: THREE.HalfFloatType, samples: 4 });
  private wheel = new THREE.Group();
  private stick = new THREE.Group();
  private charm = new THREE.Group();
  private duck: THREE.Object3D;
  private gauges = document.createElement('canvas');
  private gaugeMap: THREE.CanvasTexture;
  private swing = 0;
  private swingSpeed = 0;
  private lever = new THREE.Vector2();
  private drawn = '';
  /** Cracks in the windscreen: a few after a crash, many when the car is broken. */
  private crack: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private wet: WetGlass;
  private arm = new THREE.Group();
  private visor = new THREE.Group();
  /** Jumps out of the steering wheel when the car breaks, and gets limp after a moment. */
  private airbag: THREE.Mesh;
  private air = 0;
  private airTime = 0;
  /** 0 is in order, 1 hangs down. */
  private droop = 0;

  constructor(spec: CarSpec, seat: Seat, paint: THREE.Material) {
    this.eye = new THREE.Vector3(...seat.eye);
    this.gauges.width = 640;
    this.gauges.height = 256;
    this.gaugeMap = new THREE.CanvasTexture(this.gauges);
    this.gaugeMap.colorSpace = THREE.SRGBColorSpace;
    const parts: Parts = { soft: new Batch(), metal: new Batch(), painted: new Batch() },
      radio = this.addDashboard(seat, parts),
      dial = this.addGauges(seat, parts),
      column = this.addWheel(parts);
    this.addStick(parts);
    this.addMirror(seat, parts);
    this.addDice(mirrorPlace(seat));
    this.duck = makeDuck(seat);
    this.crack = makeCrack(seat);
    this.wet = new WetGlass(seat);
    this.airbag = makeAirbag();
    column.add(this.airbag);
    const { soft, metal, painted } = parts;
    this.group.add(
      this.crack,
      this.wet.group,
      soft.mesh(matt, false)!,
      metal.mesh(shiny, false)!,
      new THREE.Mesh(painted.geometry()!, paint),
      radio,
      dial,
      column,
      this.stick,
      this.arm,
      this.visor,
      this.charm,
      this.duck,
    );
    this.group.traverse((o) => {
      o.castShadow = o.receiveShadow = false;
    });
    this.mirrorCamera.position.set(0, seat.roof - 0.02, -spec.length / 2 - 0.1);
    this.mirrorCamera.lookAt(0, seat.roof - 0.35, -spec.length / 2 - 6);
    this.group.add(this.mirrorCamera);
    this.draw({ angle: 0, kmh: 0, top: 140, rev: 0, gear: 1, sway: 0, time: 0, damage: 0 });
  }

  // ---- Building it ------------------------------------------------------------------------------

  /** Padded top, a band in the colour of the car, a dark lower half. Returns the radio, which shines on its own. */
  private addDashboard({ cowl, cowlY, half, belt }: Seat, { soft, metal, painted }: Parts) {
    const { eye } = this,
      face = dashboardFace(eye.z),
      depth = cowl - face + 0.1,
      mid = (cowl + face) / 2;
    soft.add(pebble(half * 2, 0.12, depth, 7), SOFT, 0, cowlY - 0.05, mid);
    painted.add(pebble(half * 1.94, 0.17, 0.08, 7), 0, 0, cowlY - 0.17, face + 0.02);
    soft.box(SOFT, half * 1.94, 0.5, 0.3, 0, cowlY - 0.72, face + 0.2);
    metal.add(pebble(half * 1.9, 0.014, 0.03, 5), CHROME, 0, cowlY - 0.262, face - 0.01);
    // Air vents, radio and buttons
    for (const x of [-half * 0.82, -0.16, 0.0]) {
      metal.add(new THREE.TorusGeometry(0.045, 0.008, 8, 24), CHROME, x, cowlY - 0.17, face - 0.03);
      soft.add(
        new THREE.CylinderGeometry(0.043, 0.043, 0.02, 20),
        0x0e0f12,
        x,
        cowlY - 0.17,
        face - 0.022,
        Math.PI / 2,
      );
      for (let i = -1; i <= 1; i++)
        metal.add(new THREE.BoxGeometry(0.075, 0.005, 0.01), LIGHT, x, cowlY - 0.17 + i * 0.022, face - 0.036);
    }
    const radio = new THREE.Mesh(
      new THREE.PlaneGeometry(0.22, 0.075),
      new THREE.MeshBasicMaterial({
        map: canvasTexture(384, 128, (c) => {
          c.fillStyle = '#0b1a1f';
          c.fillRect(0, 0, 384, 128);
          c.fillStyle = '#7ff0d0';
          c.textAlign = 'center';
          c.font = `700 58px ${FONT}`;
          c.fillText('HONK FM', 192, 66);
          c.font = `600 34px ${FONT}`;
          c.fillText('♪ 104.2  Traffic Jam', 192, 108);
        }),
      }),
    );
    radio.position.set(-0.08, cowlY - 0.31, face + 0.035);
    radio.rotation.y = Math.PI;
    soft.box(0x0e0f12, 0.27, 0.12, 0.04, -0.08, cowlY - 0.37, face + 0.06);
    // The step up to the bonnet, where the dashboard sits lower than the windows
    const rise = Math.max(0.02, belt - cowlY + 0.03);
    soft.box(SOFT, half * 2, rise + 0.05, 0.06, 0, cowlY - 0.05, cowl - 0.07);
    for (const s of [-1, 1]) soft.box(SOFT, 0.05, rise + 0.3, 2, s * (half - 0.04), cowlY - 0.3, eye.z + 0.1);
    // Door tops
    for (const s of [-1, 1])
      soft.add(pebble(0.09, 0.08, 1.7, 6), LIGHT, s * half, Math.max(cowlY - 0.03, belt - 0.02), eye.z);

    return radio;
  }
  /** Behind the steering wheel. */
  private addGauges({ cowlY }: Seat, { soft }: Parts) {
    const { eye } = this;
    // Always so far below the eyes. In a van the dashboard is much lower, and there they stand on a foot: on the dashboard nobody could read them.
    const gy = eye.y - 0.225,
      gz = eye.z + 0.6,
      foot = gy - cowlY;
    soft.add(pebble(0.44, 0.2, 0.24, 5), SOFT, eye.x, gy, gz + 0.085);
    if (foot > 0.05) soft.box(SOFT, 0.2, foot + 0.1, 0.12, eye.x, cowlY - 0.05, gz + 0.1);
    const dial = new THREE.Mesh(
      new THREE.PlaneGeometry(0.38, 0.152),
      new THREE.MeshBasicMaterial({ map: this.gaugeMap }),
    );
    dial.position.set(eye.x, gy, gz - 0.042);
    dial.rotation.set(-0.16, Math.PI, 0, 'YXZ');
    return dial;
  }
  /** Returns the column, at which the wheel turns and the airbag sits. */
  private addWheel({ soft }: Parts) {
    const { eye } = this;
    const rim = new Batch(),
      r = 0.185;
    rim.add(new THREE.TorusGeometry(r, 0.0165, 14, 56), 0x17181c);
    rim.add(pebble(0.15, 0.115, 0.05, 3), SOFT);
    for (const a of [0, Math.PI, -Math.PI / 2])
      rim.add(
        new THREE.BoxGeometry(r, 0.034, 0.014),
        0x868d96,
        (Math.cos(a) * r) / 2,
        (Math.sin(a) * r) / 2,
        0.008,
        0,
        0,
        a,
      );
    // A coloured mark at the top shows how far the wheel is turned.
    rim.add(new THREE.TorusGeometry(r, 0.0178, 14, 8, 0.24), 0xffc93c, 0, 0, 0, 0, 0, Math.PI / 2 - 0.12);
    const badge = new THREE.Mesh(
      new THREE.CircleGeometry(0.032, 24),
      new THREE.MeshBasicMaterial({
        map: canvasTexture(96, 96, (c) => {
          c.fillStyle = '#ffc93c';
          c.fillRect(0, 0, 96, 96);
          c.fillStyle = '#1f2a44';
          c.font = `700 74px ${FONT}`;
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText('H', 48, 53);
        }),
      }),
    );
    badge.position.z = -0.028;
    badge.rotation.y = Math.PI;
    this.wheel.add(rim.mesh(matt, false)!, badge);
    const column = new THREE.Group();
    column.position.set(eye.x, eye.y - 0.3, eye.z + 0.42);
    column.rotation.x = 0.38;
    column.add(this.wheel);
    soft.add(
      new THREE.CylinderGeometry(0.03, 0.045, 0.3, 14),
      SOFT,
      eye.x,
      eye.y - 0.35,
      eye.z + 0.56,
      Math.PI / 2 + 0.38,
    );
    return column;
  }
  /** On the middle console. */
  private addStick({ soft }: Parts) {
    const { eye } = this;
    const knob = new Batch();
    knob.cylinder(CHROME, 0.007, 0.01, 0.22, 0, 0, 0, 10).ball(0x17181c, 0.032, 0, 0.24, 0, 18);
    this.stick.add(knob.mesh(shiny, false)!);
    this.stick.position.set(eye.x - 0.36, eye.y - 0.5, eye.z + 0.47);
    soft
      .add(pebble(0.2, 0.1, 0.5, 6), SOFT, eye.x - 0.36, eye.y - 0.53, eye.z + 0.47)
      .add(new THREE.ConeGeometry(0.06, 0.1, 14), 0x121317, eye.x - 0.36, eye.y - 0.45, eye.z + 0.47);
  }
  /** And the sun visors. */
  private addMirror(seat: Seat, { soft }: Parts) {
    const { eye } = this,
      { half, roof, header } = seat;
    const at = mirrorPlace(seat),
      glass = new THREE.Mesh(
        new THREE.PlaneGeometry(0.27, 0.08),
        new THREE.MeshBasicMaterial({ map: this.mirror.texture }),
      );
    this.mirror.texture.wrapS = THREE.RepeatWrapping;
    this.mirror.texture.repeat.x = -1;
    glass.position.copy(at);
    glass.lookAt(eye);
    this.arm.position.copy(at);
    const frame = new THREE.Mesh(
      pebble(0.295, 0.1, 0.03, 6),
      staysDry(new THREE.MeshStandardMaterial({ color: 0x141519, roughness: 0.5 })),
    );
    frame.quaternion.copy(glass.quaternion);
    frame.position.copy(at).addScaledVector(eye.clone().sub(at).normalize(), -0.018);
    // Glass and frame hang on one arm, which a crash knocks loose.
    for (const o of [glass, frame]) o.position.sub(at);
    this.arm.add(glass, frame);
    // Nearer to the eye than the windscreen, and just as much smaller: there is room for it below the roof.
    this.arm.scale.setScalar(NEAR);
    soft.box(0x141519, 0.012, roof - at.y, 0.012, at.x, at.y, at.z + 0.03);
    if (roof - eye.y > 0.17) {
      soft.add(pebble(half * 0.62, 0.02, 0.15, 6), 0xb9b4a8, eye.x, roof - 0.035, header, 0.25);
      const visor = new Batch();
      visor.add(pebble(half * 0.62, 0.02, 0.15, 6), 0xb9b4a8, 0, 0, -0.075);
      this.visor.add(visor.mesh(matt, false)!);
      this.visor.position.set(-eye.x, roof - 0.035, header + 0.075);
    }
  }
  /** They hang below the mirror and swing with every corner. */
  private addDice(at: THREE.Vector3) {
    const dice = canvasTexture(64, 64, (c) => {
      c.fillStyle = '#f2553d';
      c.fillRect(0, 0, 64, 64);
      c.fillStyle = '#fff';
      for (const [x, y] of [
        [16, 16],
        [48, 16],
        [32, 32],
        [16, 48],
        [48, 48],
      ]) {
        c.beginPath();
        c.arc(x, y, 6.5, 0, 7);
        c.fill();
      }
    });
    for (const [x, y] of [
      [-0.022, -0.13],
      [0.022, -0.165],
    ]) {
      const die = new THREE.Mesh(
        new THREE.BoxGeometry(0.038, 0.038, 0.038),
        staysDry(new THREE.MeshStandardMaterial({ map: dice, roughness: 0.9 })),
      );
      die.position.set(x, y, 0);
      die.rotation.set(0.3, x * 20, 0.2);
      const string = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, -y, 5), matt);
      string.geometry.setAttribute(
        'color',
        new THREE.Float32BufferAttribute(new Array(string.geometry.attributes.position.count * 3).fill(0.9), 3),
      );
      string.position.set(x, y / 2, 0);
      this.charm.add(die, string);
    }
    this.charm.position.set(at.x, at.y - 0.045 * NEAR, at.z);
    this.charm.scale.setScalar(NEAR);
  }

  // ---- While driving ----------------------------------------------------------------------------

  update(s: CockpitState, dt: number) {
    const broken = s.damage >= 1;
    this.droop = damp(this.droop, s.damage > 0.45 ? 1 : 0, 6, dt);
    this.wheel.rotation.z = s.angle;
    // A broken car has a steering wheel that points somewhere else.
    this.wheel.rotation.x = broken ? 0.24 : 0;
    this.wheel.rotation.y = broken ? -0.2 : 0;
    // Mirror and sun visor come off their clips and swing.
    this.arm.rotation.z = -this.droop * 0.42 + this.swing * this.droop * 0.35;
    this.arm.rotation.x = this.droop * 0.12;
    this.visor.rotation.x = -this.droop * 1.25 + this.swing * this.droop * 0.3;
    this.wet.update(s.rain ?? 0, s.time, dt);
    this.crack.visible = s.damage > 0.22;
    this.crack.material.map = cracks(broken ? 3 : s.damage > 0.5 ? 2 : 1);
    this.inflate(broken, dt);
    // The stick goes where an H-pattern would have it: 1 3 5 in front, 2 4 6 behind, reverse on the right.
    const col = s.gear < 0 ? 2 : s.gear === 0 ? 0 : Math.floor((s.gear - 1) / 2) - 1,
      row = s.gear === 0 ? 0 : s.gear < 0 || s.gear % 2 === 0 ? -1 : 1;
    this.lever.x = damp(this.lever.x, col, 14, dt);
    this.lever.y = damp(this.lever.y, row, 14, dt);
    this.stick.rotation.set(this.lever.y * 0.24, 0, this.lever.x * 0.17);
    // A pendulum, pushed by the corners
    this.swingSpeed += (-this.swing * 60 - this.swingSpeed * 2.2 + s.sway * 5) * dt;
    this.swing = clamp(this.swing + this.swingSpeed * dt, -0.9, 0.9);
    this.charm.rotation.z = this.swing;
    this.duck.rotation.set(
      Math.sin(s.time * 21) * Math.min(0.09, s.kmh * 0.002),
      0.5,
      Math.sin(s.time * 17) * Math.min(0.12, s.kmh * 0.0025) + this.swing * 0.3,
    );
    this.draw(s);
  }

  /** Bang, full, and then the air slowly goes out until it hangs over the wheel like an old sock. */
  private inflate(on: boolean, dt: number) {
    this.airTime = on ? this.airTime + dt : 0;
    this.air = on
      ? damp(this.air, this.airTime < 0.9 ? 1 : 0.2, this.airTime < 0.9 ? 22 : 2.5, dt)
      : damp(this.air, 0, 9, dt);
    const { airbag, air } = this;
    airbag.visible = air > 0.03;
    if (!airbag.visible) return;
    const limp = this.airTime > 0.9 || !on ? 1 - air : 0;
    airbag.scale.set(0.35 + air * 0.65, 0.3 + air * 0.7, 0.12 + air * 0.88);
    airbag.position.set(0, -limp * 0.07, -0.04 - air * 0.07);
    airbag.rotation.x = -limp * 0.35;
  }

  private draw(s: CockpitState) {
    // The lights blink, so half of the time the gauges look different.
    const warn = s.damage > 0.3 && Math.sin(s.time * 9) > (s.damage >= 1 ? -0.2 : 0.2),
      cracked = s.damage > 0.5;
    const key = `${Math.round(s.kmh)}|${Math.round(s.rev * 60)}|${s.gear}|${warn}|${cracked}`;
    if (key === this.drawn) return;
    this.drawn = key;
    const g = this.gauges.getContext('2d')!,
      from = Math.PI * 0.75,
      turn = Math.PI * 1.5;
    g.fillStyle = '#0c0d11';
    g.fillRect(0, 0, 640, 256);
    const dial = (
      cx: number,
      value: number,
      marks: number,
      label: (i: number) => string,
      red: number,
      unit: string,
    ) => {
      g.lineWidth = 5;
      g.strokeStyle = '#59606c';
      g.beginPath();
      g.arc(cx, 134, 112, 0, 7);
      g.stroke();
      g.lineWidth = 9;
      g.strokeStyle = '#e23b2c';
      g.beginPath();
      g.arc(cx, 134, 101, from + turn * red, from + turn);
      g.stroke();
      g.font = `600 21px ${FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      for (let i = 0; i <= marks; i++) {
        const a = from + (turn * i) / marks,
          x = Math.cos(a),
          y = Math.sin(a);
        g.strokeStyle = g.fillStyle = '#f2f4f7';
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(cx + x * 106, 134 + y * 106);
        g.lineTo(cx + x * 92, 134 + y * 92);
        g.stroke();
        g.fillText(label(i), cx + x * 74, 134 + y * 74);
      }
      g.fillStyle = '#9aa3b0';
      g.font = `600 17px ${FONT}`;
      g.fillText(unit, cx, 200);
      const a = from + turn * clamp(value, 0, 1.03);
      g.strokeStyle = '#ff5a3c';
      g.lineWidth = 7;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(cx - Math.cos(a) * 16, 134 - Math.sin(a) * 16);
      g.lineTo(cx + Math.cos(a) * 88, 134 + Math.sin(a) * 88);
      g.stroke();
      g.fillStyle = '#2b2f38';
      g.beginPath();
      g.arc(cx, 134, 13, 0, 7);
      g.fill();
    };
    const step = s.top > 170 ? 40 : 20,
      count = Math.ceil(s.top / step);
    dial(134, s.kmh / (count * step), count, (i) => String(i * step), 1, 'km/h');
    dial(506, s.rev / 1.1, 7, String, 0.86, 'x1000');
    g.fillStyle = '#ffc93c';
    g.font = `700 84px ${FONT}`;
    g.fillText(s.gear < 0 ? 'R' : s.gear === 0 ? 'N' : String(s.gear), 320, 106);
    // In a corner a spoke of the steering wheel is in front of the needle.
    if (!warn) {
      g.fillStyle = '#f2f4f7';
      g.font = `700 50px ${FONT}`;
      g.fillText(String(Math.round(s.kmh)), 320, 180);
    }
    if (warn) {
      g.fillStyle = '#ff3020';
      g.beginPath();
      g.moveTo(320, 14);
      g.lineTo(354, 72);
      g.lineTo(286, 72);
      g.fill();
      g.fillStyle = '#0c0d11';
      g.font = `700 40px ${FONT}`;
      g.fillText('!', 320, 54);
      g.font = `400 40px ${FONT}`;
      g.fillText('🔧', 296, 214);
      g.fillText('🌡️', 346, 214);
    }
    if (cracked) {
      crackWeb(g, 470, 70, 0.6, 0.7);
      crackWeb(g, 120, 190, 0.45, 0.6);
    }
    this.gaugeMap.needsUpdate = true;
  }

  dispose() {
    this.group.removeFromParent();
    this.mirror.dispose();
    this.gaugeMap.dispose();
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
  }
}

/** The windscreen after one crash, after some more, and when the car is broken: [x, y, size] of every hit. */
const HITS: [number, number, number][] = [
  [420, 170, 0.9],
  [150, 330, 1.1],
  [640, 400, 0.8],
  [820, 230, 1.35],
  [330, 60, 1],
  [560, 230, 1.3],
];
const crackMaps = new Map<number, THREE.CanvasTexture>();
function cracks(stage: 1 | 2 | 3): THREE.CanvasTexture {
  let map = crackMaps.get(stage);
  if (!map) {
    map = canvasTexture(1024, 512, (c) => {
      for (const [x, y, size] of HITS.slice(0, [1, 3, 6][stage - 1])) crackWeb(c, x, y, size);
    });
    crackMaps.set(stage, map);
  }
  return map;
}

/** A passenger who never complains. */
function makeDuck({ cowlY, half, eye: [, , z] }: Seat) {
  const d = new Batch();
  d.add(new THREE.SphereGeometry(0.04, 16, 12).scale(1, 0.8, 1.25), 0xffd23e, 0, 0.03, 0)
    .ball(0xffd23e, 0.026, 0, 0.078, -0.028, 14)
    .add(new THREE.ConeGeometry(0.011, 0.024, 10), 0xff8a2b, 0, 0.074, -0.06, -Math.PI / 2);
  for (const s of [-1, 1]) d.ball(0x15161a, 0.005, s * 0.013, 0.086, -0.05, 8);
  const duck = d.mesh(matt, false)!;
  duck.position.set(-half * 0.3, cowlY + 0.012, dashboardFace(z) + 0.13);
  return duck;
}
/** Lies in the windscreen, and is only seen after a crash. */
function makeCrack({ cowl, cowlY, half, roof, header }: Seat) {
  const slope = Math.hypot(roof - cowlY, cowl - header);
  const crack = new THREE.Mesh(
    new THREE.PlaneGeometry(half * 1.8, slope * 0.95),
    patch(
      new THREE.MeshBasicMaterial({ map: cracks(1), transparent: true, side: THREE.DoubleSide, depthWrite: false }),
      'cracks',
      dimAtNight,
    ),
  );
  crack.position.set(0, (roof + cowlY) / 2, (header + cowl) / 2 - 0.02);
  crack.rotation.x = -Math.atan2(cowl - header, roof - cowlY);
  crack.visible = false;
  return crack;
}
function makeAirbag() {
  const airbag = new THREE.Mesh(
    pebble(0.34, 0.3, 0.2, 2.4),
    staysDry(new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.9, envMapIntensity: 0.5 })),
  );
  airbag.visible = false;
  const oops = new THREE.Mesh(
    new THREE.PlaneGeometry(0.17, 0.085),
    new THREE.MeshBasicMaterial({
      transparent: true,
      map: canvasTexture(256, 128, (c) => {
        c.fillStyle = '#8f8878';
        c.font = `700 74px ${FONT}`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('OOPS!', 128, 68);
      }),
    }),
  );
  oops.position.set(0, 0.09, -0.098);
  oops.rotation.set(-0.5, Math.PI, 0, 'YXZ');
  airbag.add(oops);
  return airbag;
}
