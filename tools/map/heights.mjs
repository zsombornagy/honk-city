import { inflateSync } from 'node:zlib';

/**
 * Heights of real land, from the open "Terrain Tiles" of AWS: small pictures whose colours are metres above the sea.
 * https://registry.opendata.aws/terrain-tiles/
 */
const TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium',
  ZOOM = 13,
  SIDE = 256;

/** Reads a PNG with 8 bits for each of red, green, blue. That is all that these tiles need. */
export function readPng(file) {
  const parts = [];
  let wide = 0,
    high = 0,
    colors = 3;
  for (let at = 8; at < file.length; ) {
    const long = file.readUInt32BE(at),
      kind = file.toString('latin1', at + 4, at + 8),
      body = file.subarray(at + 8, at + 8 + long);
    if (kind === 'IHDR') {
      wide = body.readUInt32BE(0);
      high = body.readUInt32BE(4);
      if (body[8] !== 8 || ![2, 6].includes(body[9]) || body[12]) throw new Error('This kind of PNG is not supported.');
      colors = body[9] === 6 ? 4 : 3;
    }
    if (kind === 'IDAT') parts.push(body);
    at += long + 12;
  }
  const raw = inflateSync(Buffer.concat(parts)),
    row = wide * colors,
    out = new Uint8Array(row * high);
  for (let y = 0; y < high; y++) {
    const filter = raw[y * (row + 1)];
    for (let x = 0; x < row; x++) {
      const left = x >= colors ? out[y * row + x - colors] : 0,
        up = y ? out[(y - 1) * row + x] : 0,
        corner = y && x >= colors ? out[(y - 1) * row + x - colors] : 0,
        p = left + up - corner,
        [a, b, c] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)],
        guess = [0, left, up, (left + up) >> 1, a <= b && a <= c ? left : b <= c ? up : corner][filter];
      out[y * row + x] = raw[y * (row + 1) + 1 + x] + guess;
    }
  }
  return { wide, high, colors, data: out };
}

/** Returns a function that knows the height at a longitude and latitude. `get` fetches an address. */
export async function landHeights(box, get) {
  const n = 2 ** ZOOM * SIDE,
    px = (lon) => ((lon + 180) / 360) * n,
    py = (lat) => {
      const r = (lat * Math.PI) / 180;
      return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n;
    },
    tiles = new Map();
  for (let i = Math.floor((px(box.west) - 1) / SIDE); i <= Math.floor((px(box.east) + 1) / SIDE); i++)
    for (let j = Math.floor((py(box.north) - 1) / SIDE); j <= Math.floor((py(box.south) + 1) / SIDE); j++)
      tiles.set(`${i}/${j}`, readPng(await get(`${TILES}/${ZOOM}/${i}/${j}.png`)));
  const pixel = (x, y) => {
    const { colors, data } = tiles.get(`${Math.floor(x / SIDE)}/${Math.floor(y / SIDE)}`),
      at = ((y % SIDE) * SIDE + (x % SIDE)) * colors;
    return data[at] * 256 + data[at + 1] + data[at + 2] / 256 - 32768;
  };
  return (lon, lat) => {
    const u = px(lon) - 0.5,
      v = py(lat) - 0.5,
      i = Math.floor(u),
      j = Math.floor(v),
      a = u - i,
      b = v - j;
    return (
      (pixel(i, j) * (1 - a) + pixel(i + 1, j) * a) * (1 - b) +
      (pixel(i, j + 1) * (1 - a) + pixel(i + 1, j + 1) * a) * b
    );
  };
}
/** Takes the roofs and tree tops out of heights that were measured from above: every value becomes a soft average. */
export function soften(values, wide, rounds) {
  let now = values;
  const high = values.length / wide;
  for (let round = 0; round < rounds; round++) {
    const at = (i, j) => now[Math.min(high - 1, Math.max(0, j)) * wide + Math.min(wide - 1, Math.max(0, i))];
    now = now.map((v, k) => {
      const i = k % wide,
        j = Math.floor(k / wide);
      return (v * 2 + at(i - 1, j) + at(i + 1, j) + at(i, j - 1) + at(i, j + 1)) / 6;
    });
  }
  return now;
}
