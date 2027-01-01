import * as THREE from 'three';
import { lerp } from '../../core/math';
import { patch, swap } from '../../graphics/shaders';
import { type SurfaceKind, surface } from '../../graphics/textures';
import { inRegion, land, NODES, ROAD_HALF, type Road, type RoadKind, type RoadPoint } from '../plan';
import { type Station, stations } from './sweep';

/** Top of a road over what the wheels feel. In the city it is the same. */
const TOP = 0.08;
/**
 * Every kind of road lies so much higher than the one before it in `LOOKS`. Where two kinds meet, both would otherwise be in the same
 * place, and the picture flickers between them.
 */
const LAYER = 0.003;
/** Sand blows over the edge of the roads in the desert. */
const DESERT = new THREE.Color(0xe2ac6c);

export interface Look {
  surface: SurfaceKind;
  color: number;
  shoulder: number;
  /** Paint and tracks: `across` the road and `along` it, `rest` to its end, `half` its width; all in metres. */
  paint: string;
}
const DASHES = `
  white = max(white, stripe(across, 0.0, 0.09) * step(fract(along / 9.0), 0.36));
  white = max(white, stripe(abs(across), half_ - 0.42, 0.07));`;
export const LOOKS: Record<RoadKind, Look> = {
  road: { surface: 'asphalt', color: 0x777472, shoulder: 0x8f8468, paint: DASHES },
  street: {
    surface: 'asphalt',
    color: 0x6d6c6c,
    shoulder: 0x8d8b86,
    paint: `${DASHES}
    // Zebras and stop lines at the crossings
    float bar = step(12.2, end) * step(end, 14.8) * step(fract(across / 1.45 + 0.24), 0.52) * step(abs(across), half_ - 0.8);
    white = max(white, bar);
    white *= step(10.0, end);`,
  },
  // The streets of a real village: no paint, and grass up to the asphalt
  village: { surface: 'asphalt', color: 0x7b7875, shoulder: 0x84805f, paint: '' },
  motorway: { surface: 'asphalt', color: 0x6a6968, shoulder: 0x8d8b86, paint: DASHES },
  // Four lanes, all in one direction, and long dashes: at 300 km/h short ones would flicker.
  // An arrow in every lane says that it is one way, every 96 metres. It is long and narrow, because one sees it from very low.
  highway: {
    surface: 'asphalt',
    color: 0x666566,
    shoulder: 0x8d8b86,
    paint: `
  for (int i = -1; i <= 1; i++) white = max(white, stripe(across, float(i) * 4.3, 0.09) * step(fract(along / 24.0), 0.33));
  white = max(white, stripe(abs(across), half_ - 0.42, 0.12));
  float ahead = mod(along, 96.0) - 60.0, off = abs(mod(across + 8.6, 4.3) - 2.15);
  float arrow = step(0.0, ahead) * step(ahead, 6.0) * smoothstep(0.2 + max(fwidth(across), 0.01), 0.2, off);
  arrow = max(arrow, step(6.0, ahead) * smoothstep(max(fwidth(across), 0.01), 0.0, off - (10.0 - ahead) * 0.22));
  white = max(white, arrow * step(ahead, 10.0) * step(abs(across), 8.5));`,
  },
  slip: {
    surface: 'asphalt',
    color: 0x6f6e6c,
    shoulder: 0x8d8b86,
    paint: 'white = max(white, stripe(abs(across), half_ - 0.42, 0.07));',
  },
  lane: { surface: 'paving', color: 0xa39a8c, shoulder: 0x8c8375, paint: '' },
  dirt: {
    surface: 'sand',
    color: 0x9c7a55,
    shoulder: 0x86704e,
    paint: `
    float rut = exp(-pow(abs(abs(across) - 1.0) * 2.1, 2.0));
    diffuseColor.rgb *= 1.05 - 0.3 * rut * (0.6 + 0.8 * texture2D(noise, vWorld.xz * 0.11).r);
    diffuseColor.rgb *= 0.8 + 0.4 * texture2D(noise, vWorld.xz * 0.023).g;`,
  },
  track: {
    surface: 'asphalt',
    color: 0x605f60,
    shoulder: 0xd8b27a,
    paint: `
    float kerb = smoothstep(half_ - 1.0, half_ - 0.95, abs(across));
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.62, 0.04, 0.03), vec3(0.8), step(0.5, fract(along / 5.0))), kerb);
    // Black rubber where everybody takes the corner
    diffuseColor.rgb *= 1.0 - 0.35 * exp(-pow(abs(across) - 2.2, 2.0) * 0.6) * texture2D(noise, vec2(along * 0.004, across * 0.05)).g;
    float start = step(40.0, along) * step(along, 43.0) * (1.0 - kerb);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75 * mod(floor(across) + floor(along), 2.0) + 0.02), start);`,
  },
};

function roadMaterial(name: string, look: Look) {
  const base = surface(look.surface),
    material = base.clone();
  return patch(material, `road-${name}`, (shader) => {
    base.onBeforeCompile(shader, undefined as never);
    shader.vertexShader = swap(
      swap(shader.vertexShader, '#include <common>', '#include <common>\nattribute vec4 lane;\nvarying vec4 vLane;'),
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvLane = lane;',
    );
    const f = swap(
      shader.fragmentShader,
      '#include <common>',
      `#include <common>
      varying vec4 vLane;
      /** A painted line whose edges stay smooth from far away. */
      float stripe(float at, float middle, float wide){
        float soft = max(fwidth(at), 0.01);
        return smoothstep(wide + soft, wide, abs(at - middle)) * min(1.0, wide * 2.0 / soft + 0.15);
      }`,
    );
    shader.fragmentShader = swap(
      f,
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      float across = vLane.x, along = vLane.y, half_ = vLane.w, end = min(vLane.y, vLane.z), white = 0.0;
      if (abs(across) < half_) {
        ${look.paint}
        vec4 wear = texture2D(noise, vWorld.xz * 0.21);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.78, 0.72), white * step(8.5, end) * (0.95 - 0.5 * smoothstep(0.55, 0.8, wear.b)));
      }`,
    );
  });
}

const KINDS = Object.keys(LOOKS) as RoadKind[];

/** The strips of all roads of one kind in one mesh: the road itself, and gravel that disappears in the ground. The bed of the railway too. */
export class Strips {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly uv: number[] = [];
  private readonly col: number[] = [];
  private readonly lane: number[] = [];
  private readonly index: number[] = [];
  private readonly top = new THREE.Color();
  private readonly side = new THREE.Color();
  /** Height of the middle of the road above its plan. */
  private readonly lift: number;
  constructor(
    private readonly look: Look,
    layer: number,
  ) {
    this.lift = TOP + layer * LAYER;
    this.top.set(look.color);
    this.side.set(look.shoulder);
  }
  private corner(x: number, y: number, z: number, c: THREE.Color, up: number[], lane: number[]) {
    this.pos.push(x, y, z);
    this.nor.push(...up);
    this.uv.push(x / 6.4, z / 6.4);
    this.col.push(c.r, c.g, c.b);
    this.lane.push(...lane);
  }
  /** `ends` is added to the distance to both ends: there is no paint near a crossing. */
  road(line: Station[], road: Road, ends: [number, number], bare: (i: number) => boolean) {
    const { half } = road,
      corners = 6,
      first = this.pos.length / 3;
    line.forEach((p, i) => {
      const drop = bare(i) ? 0.05 : 0.62,
        wide = bare(i) ? 1.3 : 2,
        a = line[Math.max(0, i - 1)],
        b = line[Math.min(line.length - 1, i + 1)],
        slope = (b.y - a.y) / (b.s - a.s || 1),
        // Forward is (rz, -rx).
        up = [-slope * p.rz, 1, slope * p.rx];
      const side = this.side.clone().lerp(DESERT, inRegion('desert', p.x, p.z));
      for (const [r, down, c] of [
        [-half - wide, drop, side],
        [-half - 0.4, 0.03, side],
        [-half, 0, this.top],
        [half, 0, this.top],
        [half + 0.4, 0.03, side],
        [half + wide, drop, side],
      ] as const)
        this.corner(p.x + p.rx * r, p.y + this.lift - down, p.z + p.rz * r, c, up, [
          r,
          p.s + ends[0],
          road.length - p.s + ends[1],
          half,
        ]);
      if (!i) return;
      for (let k = 0; k < corners - 1; k++) {
        const at = first + (i - 1) * corners + k;
        this.index.push(at, at + 1, at + corners + 1, at, at + corners + 1, at + corners);
      }
    });
  }
  /** A round place where roads meet. */
  disc(x: number, y: number, z: number, r: number) {
    const first = this.pos.length / 3,
      n = 28;
    this.corner(x, y, z, this.top, [0, 1, 0], [0, 0, 0, 0]);
    for (const [ring, down, c] of [
      [r, 0, this.top],
      [r + 1.2, 0.8, this.side],
    ] as const)
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        this.corner(x + Math.sin(a) * ring, y - down, z + Math.cos(a) * ring, c, [0, 1, 0], [0, 0, 0, 0]);
      }
    for (let i = 0; i < n; i++) {
      const a = first + 1 + i,
        b = a + n + 1;
      this.index.push(first, a, a + 1, a, b, b + 1, a, b + 1, a + 1);
    }
  }
  mesh(name: string) {
    const g = new THREE.BufferGeometry();
    for (const [name, list, n] of [
      ['position', this.pos, 3],
      ['normal', this.nor, 3],
      ['uv', this.uv, 2],
      ['color', this.col, 3],
      ['lane', this.lane, 4],
    ] as const)
      g.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
    g.setIndex(this.index);
    const mesh = new THREE.Mesh(g, roadMaterial(name, this.look));
    mesh.receiveShadow = true;
    mesh.name = `roads-${name}`;
    return mesh;
  }
}

/** A road out of the city without its first metres, which lie on a crossing of the city. */
function fromTheKerb(points: readonly RoadPoint[]): RoadPoint[] {
  const next = points.findIndex((p) => p.s > ROAD_HALF),
    a = points[next - 1],
    b = points[next],
    t = (ROAD_HALF - 0.05 - a.s) / (b.s - a.s);
  return [{ ...a, x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), s: ROAD_HALF - 0.05 }, ...points.slice(next)];
}

/** Every road outside of Honk City. */
export function makeIslandRoads(): THREE.Object3D[] {
  const strips = new Map<RoadKind, Strips>(),
    meeting = new Map<string, Road[]>();
  const of = (kind: RoadKind) => {
    const known = strips.get(kind) ?? new Strips(LOOKS[kind], KINDS.indexOf(kind));
    strips.set(kind, known);
    return known;
  };
  for (const road of land.roads.roads)
    for (const node of [road.from, road.to]) meeting.set(node, [...(meeting.get(node) ?? []), road]);
  // Where only two roads meet, the lines go on.
  const end = (node: string) => (node.startsWith('city') || meeting.get(node)!.length > 2 ? 0 : 100);
  for (const road of land.roads.roads) {
    const points = road.from.startsWith('city') ? fromTheKerb(road.points) : road.points;
    of(road.kind).road(stations(points), road, [end(road.from), end(road.to)], (i) => !!points[i].over);
  }
  for (const [node, roads] of meeting) {
    if (node.startsWith('city') || roads.length < 3) continue;
    const widest = roads.reduce((a, b) => (b.half > a.half ? b : a));
    if (widest.kind === 'street') continue;
    const [x, z] = NODES[node].at;
    of(widest.kind).disc(x, land.roads.heights.get(node)! + TOP + KINDS.length * LAYER, z, widest.half + 2.5);
  }
  return [...strips].map(([kind, s]) => s.mesh(kind));
}
