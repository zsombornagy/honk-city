import type * as THREE from 'three';
import { hourText, isDay, SUNSET } from '../core/clock';
import { clamp } from '../core/math';
import {
  BLOCK_HALF,
  BLOCK_KINDS,
  BLOCKS,
  CITY_HALF,
  directionOf,
  HONK_CITY,
  ISLAND_HALF,
  type Layout,
  meadowLine,
  type Point,
  pondLine,
  ROAD_HALF,
  roadAt,
  shoreLine,
} from '../world/plan';
import { coins, h } from './dom';
import { MAP, type MapPin, spreadPins } from './mapPins';
import { WorldMap } from './worldMap';

const SCALE = 2,
  HALF = ISLAND_HALF + 75;
/** Dots of the round map for each metre. */
const CITY_ZOOM = 2.1,
  COUNTRY_ZOOM = 1.05;

/** Where a speech bubble belongs. `beside`: the text begins there, instead of being in the middle above it. */
interface Speaker {
  at: THREE.Vector3;
  beside?: boolean;
}

const RED = '#f2553d',
  YELLOW = '#ffc93c';

export class Hud {
  readonly root = h('div', { class: 'hidden' });
  private money = h('div', { class: 'chip' });
  private stars = h('div', { class: 'chip' });
  private job = h('div', { class: 'chip job hidden' });
  private jobTitle = h('b');
  private jobText = h('span');
  private bars = h('div', { class: 'bars' });
  private timeFill = h('i');
  private careFill = h('i');
  private timeBar = h('div', { class: 'bar' }, this.timeFill);
  private careBar = h('div', { class: 'bar' }, this.careFill);
  private careIcon = h('span');
  private sky = h('span');
  private hour = h('b');
  private time = h('div', { class: 'chip clock' }, this.sky, this.hour);
  readonly map = h('canvas', { class: 'map', width: 420, height: 420, role: 'button', 'aria-label': 'Open the map' });
  private dash = h('canvas', { width: 428, height: 380 });
  private toasts = h('div', { class: 'toasts' });
  private fade = h('div', { class: 'fade' });
  private readonly cover = h('div', { class: 'curtain hidden' });
  private edge = h('div', { class: 'danger' });
  private bubbles: { el: HTMLElement; time: number; follow: () => Speaker; wide: number }[] = [];
  readonly world: WorldMap;
  /** Dots for each metre on the round map. */
  private zoom = CITY_ZOOM;
  private shown = { money: -1, stars: -1 };
  readonly fixButton = h('button', { class: 'chip fix hidden' });
  /** What stands in the middle. On phones it is a column, so that nothing can lie on something else, however long the texts are. */
  private middle = h('div', { class: 'middle' }, this.job, this.fixButton);
  readonly menuButton = h('button', { class: 'chip menu-button', 'aria-label': 'Menu' }, '☰');

  constructor(ui: HTMLElement, layout: Layout) {
    this.bars.append(h('label', {}, '⏱️', this.timeBar), h('label', {}, this.careIcon, this.careBar));
    this.job.append(this.jobTitle, this.jobText, this.bars);
    this.root.append(
      h('div', { class: 'purse' }, this.money, this.stars),
      this.time,
      this.middle,
      this.map,
      h('div', { class: 'dash' }, this.dash),
      this.menuButton,
    );
    // Messages also come when nobody drives, so they are not in the column but always begin below it.
    new ResizeObserver(() => {
      const { bottom } = this.middle.getBoundingClientRect();
      this.toasts.style.setProperty('--below', `${Math.round(bottom)}px`);
    }).observe(this.middle);
    ui.append(this.edge, this.cover, this.fade, this.root, this.toasts);
    this.world = new WorldMap(HONK_CITY ? this.drawPaper(layout) : undefined);
  }

  /** False behind the title, before the first drive. */
  get visible() {
    return !this.root.classList.contains('hidden');
  }
  show() {
    this.root.classList.remove('hidden');
  }
  /** The car has gauges of its own inside. */
  sitInside(on: boolean) {
    this.root.classList.toggle('inside', on);
  }

  private drawPaper(layout: Layout): HTMLCanvasElement {
    const c = h('canvas', { width: HALF * 2 * SCALE, height: HALF * 2 * SCALE }),
      g = c.getContext('2d')!;
    g.scale(SCALE, SCALE);
    g.translate(HALF, HALF);
    const island = (line: Point[], color: string) => {
      g.fillStyle = color;
      g.beginPath();
      for (const p of line) g.lineTo(p.x, p.z);
      g.fill();
    };
    island(shoreLine(), '#f3dfa8');
    island(meadowLine(), '#a5d98a');
    g.fillStyle = '#6d7280';
    const len = (CITY_HALF + ROAD_HALF) * 2;
    for (let i = 0; i <= BLOCKS; i++) {
      g.fillRect(roadAt(i) - ROAD_HALF, -len / 2, ROAD_HALF * 2, len);
      g.fillRect(-len / 2, roadAt(i) - ROAD_HALF, len, ROAD_HALF * 2);
    }
    for (const b of layout.blocks) {
      g.fillStyle = BLOCK_KINDS[b.kind].green ? '#a5d98a' : '#ddd5c6';
      g.fillRect(b.x - BLOCK_HALF, b.z - BLOCK_HALF, BLOCK_HALF * 2, BLOCK_HALF * 2);
      if (b.kind === 'lake') {
        g.fillStyle = '#55bfe0';
        g.beginPath();
        for (const p of pondLine()) g.lineTo(b.x + p.x, b.z + p.z);
        g.fill();
      }
    }
    for (const b of layout.buildings) {
      const turned = directionOf(b.facing)[0] !== 0,
        w = turned ? b.d : b.w,
        d = turned ? b.w : b.d;
      g.fillStyle = `#${b.accent.toString(16).padStart(6, '0')}`;
      g.fillRect(b.x - w / 2, b.z - d / 2, w, d);
    }
    g.fillStyle = '#ffc93c';
    for (const r of layout.ramps) g.fillRect(r.x - 5, r.z - 5, 10, 10);
    return c;
  }

  purse(money: number, stars: number, allStars: number) {
    const set = (el: HTMLElement, key: 'money' | 'stars', v: number, content: Node | string) => {
      if (this.shown[key] === v) return;
      el.replaceChildren(content);
      if (this.shown[key] >= 0 && v > this.shown[key]) {
        el.classList.remove('up');
        void el.offsetWidth;
        el.classList.add('up');
      }
      this.shown[key] = v;
    };
    set(this.money, 'money', money, coins(money));
    set(this.stars, 'stars', stars, `⭐ ${stars}/${allStars}`);
  }

  /** `weather` is a picture of it, if there is anything to say. */
  clock(hour: number, weather?: string) {
    const text = hourText(hour),
      icon = weather ?? (isDay(hour) ? (hour < SUNSET - 2 ? '☀️' : '🌇') : '🌙');
    if (this.hour.textContent !== text) this.hour.textContent = text;
    if (this.sky.textContent !== icon) this.sky.textContent = icon;
  }
  showFix(text: string, broken: boolean) {
    this.fixButton.classList.toggle('hidden', !text);
    this.fixButton.classList.toggle('broken', broken);
    if (this.fixButton.textContent !== text) this.fixButton.textContent = text;
  }

  /** Red light at the edge of the screen, 0..1: from inside one does not see the road around the car. */
  danger(part: number) {
    const light = part < 0.02 ? '' : (Math.min(1, part) * 0.9).toFixed(2);
    if (this.edge.style.opacity !== light) this.edge.style.opacity = light;
  }
  hideJob() {
    this.job.classList.add('hidden');
  }
  showJob(title: string, text: string, bars?: { time: number; care?: number; icon?: string }) {
    this.job.classList.remove('hidden');
    if (this.jobTitle.textContent !== title) this.jobTitle.textContent = title;
    if (this.jobText.textContent !== text) this.jobText.textContent = text;
    this.bars.classList.toggle('hidden', !bars);
    if (!bars) return;
    this.careIcon.textContent = bars.icon ?? '';
    this.careBar.parentElement!.classList.toggle('hidden', !bars.icon);
    this.timeFill.style.width = `${bars.time * 100}%`;
    this.timeBar.classList.toggle('low', bars.time < 0.25);
    const { care = 1 } = bars;
    this.careFill.style.width = `${care * 100}%`;
    this.careBar.classList.toggle('low', care < 0.5);
  }

  toast(text: string, small = '', big = false, seconds = 3.2) {
    const t = h('div', { class: `chip toast ${big ? 'big' : ''}` }, text, small && h('small', {}, small));
    this.toasts.append(t);
    const others = [...this.toasts.children].filter((e) => e !== this.row && e !== this.chained?.chip);
    for (const e of others.slice(0, -3)) e.remove();
    setTimeout(() => t.classList.add('out'), seconds * 1000);
    setTimeout(() => t.remove(), seconds * 1000 + 350);
  }

  /** One message that changes, for what happens again and again. It pushes no other one away. */
  streak(text: string, small: string, seconds = 1.8) {
    clearTimeout(this.rowEnds);
    this.row?.remove();
    const t = h('div', { class: 'chip toast' }, text, h('small', {}, small));
    this.row = t;
    this.toasts.append(t);
    this.rowEnds = setTimeout(() => {
      t.remove();
      this.row = undefined;
    }, seconds * 1000);
  }
  /** Points that grow while one watches, and how much time is left for more. Without a text it goes away. */
  chain(text?: string, part = 1) {
    if (!text) {
      this.chained?.chip.remove();
      this.chained = undefined;
      return;
    }
    if (!this.chained) {
      const words = h('b', {}),
        fill = h('i', {}),
        chip = h('div', { class: 'chip toast chain' }, words, h('div', { class: 'bar' }, fill));
      this.chained = { chip, words, fill };
      this.toasts.prepend(chip);
    }
    const { words, fill } = this.chained,
      width = `${Math.round(part * 50) * 2}%`;
    if (words.textContent !== text) words.textContent = text;
    if (fill.style.width !== width) fill.style.width = width;
  }
  private chained?: { chip: HTMLElement; words: HTMLElement; fill: HTMLElement };
  private row?: HTMLElement;
  private rowEnds?: ReturnType<typeof setTimeout>;

  /** `follow` is asked in every frame: whoever talks moves, and the player may change to another view. */
  say(text: string, at: THREE.Vector3, seconds = 2.6, follow: () => Speaker = () => ({ at })) {
    if (this.bubbles.length > 3) this.bubbles.shift()!.el.remove();
    const el = h('div', { class: 'chip bubble' }, text);
    this.root.append(el);
    // Its width is asked once: in every frame that would cost the browser a new layout.
    this.bubbles.push({ el, time: seconds, follow, wide: el.offsetWidth });
  }
  updateBubbles(camera: THREE.Camera, dt: number) {
    for (const b of this.bubbles) {
      b.time -= dt;
      const { at, beside } = b.follow(),
        v = at.clone().applyMatrix4(camera.matrixWorldInverse);
      // A camera looks towards -z. Whoever is behind it would be mirrored into the picture.
      const ahead = v.z < 0;
      v.applyMatrix4(camera.projectionMatrix);
      const show = ahead && Math.abs(v.x) < 1.1;
      b.el.style.visibility = show ? 'visible' : 'hidden';
      const x = clamp(((v.x + 1) / 2) * innerWidth, 90, innerWidth - (beside ? b.wide + 10 : 90)),
        y = clamp(((1 - v.y) / 2) * innerHeight, 150, innerHeight - 60);
      b.el.style.transform = `translate(${x}px, ${y}px) translate(${beside ? '0, -50%' : '-50%, -100%'})`;
      if (b.time <= 0) b.el.remove();
    }
    this.bubbles = this.bubbles.filter((b) => b.time > 0);
  }

  /** Nobody sees the world while the others hide. The words of the game stay. */
  curtain(text: string) {
    this.cover.classList.toggle('hidden', !text);
    if (this.cover.textContent !== text) this.cover.textContent = text;
  }
  private blinks = 0;
  async blink(middle: () => void) {
    this.fade.classList.add('on');
    this.blinks++;
    await new Promise((r) => setTimeout(r, 420));
    middle();
    this.blinks--;
    // Another one may have begun meanwhile, and it still needs the dark.
    if (!this.blinks) this.fade.classList.remove('on');
  }

  drawMap(x: number, z: number, yaw: number, path: Point[], pins: MapPin[]) {
    const g = this.map.getContext('2d')!,
      S = 420,
      wanted = COUNTRY_ZOOM + (CITY_ZOOM - COUNTRY_ZOOM) * WorldMap.closeUp(x, z);
    this.zoom += (wanted - this.zoom) * 0.05;
    const { zoom } = this,
      // Lines stay as wide as they are in the city.
      thick = CITY_ZOOM / zoom;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#3fb4d8';
    g.fillRect(0, 0, S, S);
    g.translate(S / 2, S / 2 + 50);
    g.rotate(yaw - Math.PI);
    g.scale(zoom, zoom);
    g.translate(-x, -z);
    this.world.draw(g);
    if (path.length > 1) {
      g.lineJoin = g.lineCap = 'round';
      for (const [w, color] of [
        [8, '#fff'],
        [5, '#f2553d'],
      ] as const) {
        g.lineWidth = w * thick;
        g.strokeStyle = color;
        g.beginPath();
        path.forEach((p, i) => (i ? g.lineTo(p.x, p.z) : g.moveTo(p.x, p.z)));
        g.stroke();
      }
    }
    g.setTransform(1, 0, 0, 1, S / 2, S / 2 + 50);
    const a = yaw - Math.PI;
    g.font = '44px system-ui';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const shown = pins.flatMap(({ icon, far, goal, drives, ...p }) => {
      const dx = (p.x - x) * zoom,
        dz = (p.z - z) * zoom,
        sx = dx * Math.cos(a) - dz * Math.sin(a),
        sy = dx * Math.sin(a) + dz * Math.cos(a) + MAP.arrow.y,
        // Far pins stick to the edge of the map.
        out = Math.max(1, Math.hypot(sx, sy) / MAP.edge);
      return out > 1 && !far ? [] : [{ icon, goal, drives, x: sx / out, y: sy / out }];
    });
    for (const p of spreadPins(shown)) {
      const y = p.y - MAP.arrow.y;
      g.fillStyle = '#fffaf0';
      g.beginPath();
      g.arc(p.x, y, MAP.pin, 0, 7);
      g.fill();
      g.fillText(p.icon, p.x, y + 2);
    }
    g.fillStyle = '#f2553d';
    g.strokeStyle = '#fff';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(0, -20);
    g.lineTo(14, 15);
    g.lineTo(0, 7);
    g.lineTo(-14, 15);
    g.closePath();
    g.stroke();
    g.fill();
  }

  /** `badge` is the gear, or what else belongs below the speed. */
  /** For a car: red is where the engine turns too fast. */
  drawDash(kmh: number, rev: number, badge: string, flash = false) {
    this.drawDial(kmh, rev, badge, flash, rev > 0.92 ? RED : YELLOW, true);
  }
  /** For a train and a plane: much power is nothing bad, so red is only for braking. */
  drawPower(kmh: number, power: number, badge: string, hurry = false) {
    this.drawDial(kmh, power, badge, hurry, hurry ? RED : '#7cc4ff', false);
  }
  private drawDial(kmh: number, rev: number, badge: string, flash: boolean, color: string, redline: boolean) {
    const g = this.dash.getContext('2d')!;
    g.setTransform(2, 0, 0, 2, 0, 0);
    g.clearRect(0, 0, 214, 190);
    const cx = 107,
      cy = 98,
      r = 80,
      from = Math.PI * 0.8,
      to = Math.PI * 2.2;
    g.fillStyle = '#1f2a44';
    g.beginPath();
    g.arc(cx, cy, 92, 0, 7);
    g.fill();
    g.lineCap = 'round';
    g.lineWidth = 14;
    g.strokeStyle = '#3c4a6b';
    g.beginPath();
    g.arc(cx, cy, r - 4, from, to);
    g.stroke();
    if (redline) {
      g.strokeStyle = '#7a3a48';
      g.beginPath();
      g.arc(cx, cy, r - 4, from + (to - from) * 0.88, to);
      g.stroke();
    }
    const v = clamp(rev, 0.02, 1.05) / 1.05;
    g.strokeStyle = color;
    g.beginPath();
    g.arc(cx, cy, r - 4, from, from + (to - from) * v);
    g.stroke();
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.font = '700 58px Fredoka, sans-serif';
    g.fillText(String(Math.round(kmh)), cx, cy + 14);
    g.font = '600 16px Fredoka, sans-serif';
    g.fillText('km/h', cx, cy + 33);
    g.fillStyle = flash ? RED : YELLOW;
    g.beginPath();
    const wide = badge.length > 1 ? 84 : 54;
    g.roundRect(cx - wide / 2, cy + 44, wide, 42, 12);
    g.fill();
    g.fillStyle = '#1f2a44';
    g.font = `700 ${badge.length > 1 ? 24 : 32}px Fredoka, sans-serif`;
    g.fillText(badge, cx, cy + (badge.length > 1 ? 73 : 76));
  }
}
