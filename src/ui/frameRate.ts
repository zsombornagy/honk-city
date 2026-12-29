import type { FrameMeter } from '../core/frames';
import { h } from './dom';

/** Bars in the little picture, one for each frame. */
const BARS = 120,
  HEIGHT = 30,
  /** Milliseconds at the top of it. */
  TOP = 50;

/** Pictures per second, how even they are, and what draws them. */
export class FrameRate {
  readonly root = h('div', { class: 'frame-rate hidden' });
  private numbers = h('b');
  private about = h('span');
  private graph = h('canvas', { width: BARS * 2, height: HEIGHT });
  private readonly pen = this.graph.getContext('2d')!;
  private wait = 0;

  /** `card` is the name of the graphics card. */
  constructor(private readonly card: string) {
    this.root.append(this.numbers, this.graph, this.about);
  }

  show(on: boolean) {
    this.root.classList.toggle('hidden', !on);
    this.wait = 0;
  }

  update(meter: FrameMeter, picture: { width: number; height: number }, seconds: number) {
    if (this.root.classList.contains('hidden')) return;
    this.draw(meter.lengths);
    this.wait -= seconds;
    if (this.wait > 0) return;
    // Numbers that change in every frame cannot be read.
    this.wait = 0.5;
    const s = meter.summary();
    if (!s) return;
    const n = Math.round;
    this.numbers.textContent = `${n(s.now)} fps · average ${n(s.average)} · lowest ${n(s.lowest)}`;
    this.about.textContent = `longest frame ${n(s.longest)} ms · ${this.card} · ${picture.width} × ${picture.height}`;
  }

  private draw(lengths: number[]) {
    const { pen } = this;
    pen.clearRect(0, 0, BARS * 2, HEIGHT);
    const shown = lengths.slice(-BARS);
    const middle = [...shown].sort((a, b) => a - b)[shown.length >> 1];
    shown.forEach((seconds, i) => {
      const tall = Math.min(HEIGHT, (seconds * 1000 * HEIGHT) / TOP);
      pen.fillStyle = seconds > middle * 1.3 ? '#ff6b52' : '#7be0a4';
      pen.fillRect((BARS - shown.length + i) * 2, HEIGHT - tall, 2, tall);
    });
  }
}
