import * as THREE from 'three';
import { clamp, damp } from '../core/math';
import { Batch, canvasTexture, FONT } from '../graphics/batch';
import type { CarSpec, Seat } from './catalog';
import { pebble } from './loft';

const SOFT = 0x23252b,
  LIGHT = 0x3a3d45,
  CHROME = 0xcfd5db;
const matt = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMapIntensity: 0.35 });
const shiny = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.25,
  metalness: 0.7,
  envMapIntensity: 0.8,
});

export interface CockpitState {
  angle: number;
  kmh: number;
  top: number;
  rev: number;
  gear: number;
  sway: number;
  time: number;
}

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
  /** Cracks in the windscreen, shown after a hard crash. */
  readonly crack: THREE.Mesh;

  constructor(spec: CarSpec, seat: Seat, paint: THREE.Material) {
    const eye = new THREE.Vector3(...seat.eye),
      { cowl, cowlY, half, roof, header, belt } = seat;
    this.eye = eye;
    const soft = new Batch(),
      metal = new Batch(),
      painted = new Batch();

    // Dashboard: padded top, a band in the colour of the car, a dark lower half
    const face = eye.z + 0.6,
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

    // Gauges behind the wheel
    const gy = Math.min(cowlY + 0.035, eye.y - 0.225),
      gz = eye.z + 0.6;
    soft.add(pebble(0.44, 0.2, 0.24, 5), SOFT, eye.x, gy, gz + 0.085);
    this.gauges.width = 640;
    this.gauges.height = 256;
    this.gaugeMap = new THREE.CanvasTexture(this.gauges);
    this.gaugeMap.colorSpace = THREE.SRGBColorSpace;
    const dial = new THREE.Mesh(
      new THREE.PlaneGeometry(0.38, 0.152),
      new THREE.MeshBasicMaterial({ map: this.gaugeMap }),
    );
    dial.position.set(eye.x, gy, gz - 0.042);
    dial.rotation.set(-0.16, Math.PI, 0, 'YXZ');

    // Steering wheel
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

    // Gear stick on the middle console
    const knob = new Batch();
    knob.cylinder(CHROME, 0.007, 0.01, 0.22, 0, 0, 0, 10).ball(0x17181c, 0.032, 0, 0.24, 0, 18);
    this.stick.add(knob.mesh(shiny, false)!);
    this.stick.position.set(eye.x - 0.36, eye.y - 0.5, eye.z + 0.47);
    soft
      .add(pebble(0.2, 0.1, 0.5, 6), SOFT, eye.x - 0.36, eye.y - 0.53, eye.z + 0.47)
      .add(new THREE.ConeGeometry(0.06, 0.1, 14), 0x121317, eye.x - 0.36, eye.y - 0.45, eye.z + 0.47);

    // Mirror, sun visors, and dice that swing with every corner
    const at = new THREE.Vector3(0, Math.min(roof - 0.115, eye.y + 0.19), header + 0.03),
      glass = new THREE.Mesh(
        new THREE.PlaneGeometry(0.27, 0.08),
        new THREE.MeshBasicMaterial({ map: this.mirror.texture }),
      );
    this.mirror.texture.wrapS = THREE.RepeatWrapping;
    this.mirror.texture.repeat.x = -1;
    glass.position.copy(at);
    glass.lookAt(eye);
    const frame = new THREE.Mesh(
      pebble(0.295, 0.1, 0.03, 6),
      new THREE.MeshStandardMaterial({ color: 0x141519, roughness: 0.5 }),
    );
    frame.quaternion.copy(glass.quaternion);
    frame.position.copy(at).addScaledVector(eye.clone().sub(at).normalize(), -0.018);
    soft.box(0x141519, 0.015, 0.09, 0.015, 0, roof - 0.09, header + 0.05);
    if (roof - eye.y > 0.17)
      for (const x of [eye.x, -eye.x])
        soft.add(pebble(half * 0.62, 0.02, 0.15, 6), 0xb9b4a8, x, roof - 0.035, header + 0.0, 0.25);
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
        new THREE.MeshStandardMaterial({ map: dice, roughness: 0.9 }),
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
    this.charm.position.set(at.x, at.y - 0.045, at.z);

    // A passenger who never complains
    const d = new Batch();
    d.add(new THREE.SphereGeometry(0.04, 16, 12).scale(1, 0.8, 1.25), 0xffd23e, 0, 0.03, 0)
      .ball(0xffd23e, 0.026, 0, 0.078, -0.028, 14)
      .add(new THREE.ConeGeometry(0.011, 0.024, 10), 0xff8a2b, 0, 0.074, -0.06, -Math.PI / 2);
    for (const s of [-1, 1]) d.ball(0x15161a, 0.005, s * 0.013, 0.086, -0.05, 8);
    this.duck = d.mesh(matt, false)!;
    this.duck.position.set(-half * 0.3, cowlY + 0.012, face + 0.13);

    const slope = Math.hypot(roof - cowlY, cowl - header);
    this.crack = new THREE.Mesh(
      new THREE.PlaneGeometry(half * 1.5, slope * 0.9),
      new THREE.MeshBasicMaterial({ map: cracks(), transparent: true, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.crack.position.set(-half * 0.1, (roof + cowlY) / 2, (header + cowl) / 2 - 0.02);
    this.crack.rotation.x = -Math.atan2(cowl - header, roof - cowlY);
    this.crack.visible = false;
    this.group.add(
      this.crack,
      soft.mesh(matt, false)!,
      metal.mesh(shiny, false)!,
      new THREE.Mesh(painted.geometry()!, paint),
      radio,
      dial,
      column,
      this.stick,
      glass,
      frame,
      this.charm,
      this.duck,
    );
    this.group.traverse((o) => {
      o.castShadow = o.receiveShadow = false;
    });
    this.mirrorCamera.position.set(0, roof - 0.02, -spec.length / 2 - 0.1);
    this.mirrorCamera.lookAt(0, roof - 0.35, -spec.length / 2 - 6);
    this.group.add(this.mirrorCamera);
    this.draw({ angle: 0, kmh: 0, top: 140, rev: 0, gear: 1, sway: 0, time: 0 });
  }

  update(s: CockpitState, dt: number) {
    this.wheel.rotation.z = s.angle;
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

  private draw(s: CockpitState) {
    const key = `${Math.round(s.kmh)}|${Math.round(s.rev * 60)}|${s.gear}`;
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
    g.font = `700 92px ${FONT}`;
    g.fillText(s.gear < 0 ? 'R' : s.gear === 0 ? 'N' : String(s.gear), 320, 130);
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

let crackMap: THREE.CanvasTexture | undefined;
const cracks = () =>
  (crackMap ??= canvasTexture(1024, 512, (c) => {
    const x = 330,
      y = 190;
    c.strokeStyle = 'rgba(245,250,255,.85)';
    for (let i = 0; i < 17; i++) {
      let a = (i / 17) * 6.28 + Math.sin(i * 5) * 0.15,
        px = x,
        py = y;
      c.lineWidth = 1 + (i % 3);
      c.beginPath();
      c.moveTo(px, py);
      for (let k = 0, n = 4 + ((i * 7) % 6); k < n; k++) {
        a += Math.sin(i * 3.1 + k * 2.3) * 0.28;
        px += Math.cos(a) * 38;
        py += Math.sin(a) * 38;
        c.lineTo(px, py);
      }
      c.stroke();
    }
    c.lineWidth = 1.5;
    for (const r of [26, 62, 105]) {
      c.beginPath();
      for (let i = 0; i <= 17; i++) {
        const a = (i / 17) * 6.28,
          q = r * (0.85 + Math.sin(i * 7 + r) * 0.2);
        c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
      }
      c.stroke();
    }
    c.fillStyle = 'rgba(255,255,255,.55)';
    c.beginPath();
    c.arc(x, y, 9, 0, 7);
    c.fill();
  }));
