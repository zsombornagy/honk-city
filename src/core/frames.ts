/** How long the last seconds of pictures took. */
const REMEMBERED = 10,
  NOW = 0.5;

export interface FrameSummary {
  /** Pictures per second: in the last half second, on average, and what the longest single frame would give. */
  now: number;
  average: number;
  lowest: number;
  /** The longest frame in milliseconds. */
  longest: number;
}

export class FrameMeter {
  /** Seconds for each frame, the newest last. */
  readonly lengths: number[] = [];
  private total = 0;

  add(seconds: number) {
    if (!(seconds > 0)) return;
    this.lengths.push(seconds);
    this.total += seconds;
    while (this.total > REMEMBERED && this.lengths.length > 1) this.total -= this.lengths.shift()!;
  }

  summary(): FrameSummary | undefined {
    const { lengths } = this;
    if (!lengths.length) return undefined;
    let recent = 0,
      count = 0;
    for (let i = lengths.length - 1; i >= 0 && recent < NOW; i--) {
      recent += lengths[i];
      count++;
    }
    const longest = Math.max(...lengths);
    return {
      now: count / recent,
      average: lengths.length / this.total,
      lowest: 1 / longest,
      longest: longest * 1000,
    };
  }
}

/** "ANGLE (NVIDIA, NVIDIA GeForce RTX 2060 (0x1F15) Direct3D11 vs_5_0 ps_5_0, D3D11)" is a long name for a card. */
export function graphicsCardName(raw: string): string {
  const inside = raw.match(/^ANGLE \([^,]*, (.*), [^,]*\)$/)?.[1] ?? raw;
  return inside
    .replace(/^ANGLE Metal Renderer: /, '')
    .replace(/\((R|TM|0x[0-9a-f]+)\)/gi, '')
    .replace(/ (Direct3D|OpenGL|vs_\d).*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}
