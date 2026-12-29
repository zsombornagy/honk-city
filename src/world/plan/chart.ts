import { clamp, lerp } from '../../core/math';

export interface Edges {
  west: number;
  east: number;
  north: number;
  south: number;
}
/** Numbers on a coarse grid, for things that take long to calculate and change slowly. */
export class Chart {
  private readonly wide: number;
  private readonly values: Float32Array;
  constructor(
    private readonly edges: Edges,
    private readonly cell: number,
    f: (x: number, z: number) => number,
  ) {
    this.wide = Math.ceil((edges.east - edges.west) / cell) + 1;
    const high = Math.ceil((edges.south - edges.north) / cell) + 1;
    this.values = new Float32Array(this.wide * high);
    for (let j = 0; j < high; j++)
      for (let i = 0; i < this.wide; i++)
        this.values[j * this.wide + i] = f(edges.west + i * cell, edges.north + j * cell);
  }
  at(x: number, z: number): number {
    const u = clamp((x - this.edges.west) / this.cell, 0, this.wide - 1.001),
      v = clamp((z - this.edges.north) / this.cell, 0, this.values.length / this.wide - 1.001),
      i = Math.floor(u),
      j = Math.floor(v),
      a = j * this.wide + i,
      b = a + this.wide,
      d = this.values;
    return lerp(lerp(d[a], d[a + 1], u - i), lerp(d[b], d[b + 1], u - i), v - j);
  }
}
