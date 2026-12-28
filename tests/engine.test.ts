import { describe, expect, it } from 'vitest';
import { EngineModel, type EngineState, type EngineVoice } from '../src/audio/engineModel';
import { CAR_SPECS } from '../src/vehicles/catalog';

const RATE = 24000;
/** A second of sound, after the engine has settled. */
function listen(voice: EngineVoice, state: EngineState, seconds = 1) {
  const model = new EngineModel(RATE, voice),
    out = new Float32Array(RATE * (seconds + 0.5));
  for (let i = 0; i < out.length; i += 128) model.render(out.subarray(i, i + 128), state);
  return out.subarray(RATE / 2);
}
const at = (voice: EngineVoice, rev: number, load: number, damage = 0) =>
  listen(voice, { rpm: voice.idle + rev * (voice.redline - voice.idle), load, damage });
const loudness = (x: Float32Array) => Math.sqrt(x.reduce((sum, v) => sum + v * v, 0) / x.length);
/** Strength of one note (Goertzel). */
function note(x: Float32Array, frequency: number) {
  const k = 2 * Math.cos((2 * Math.PI * frequency) / RATE);
  let a = 0,
    b = 0;
  for (const v of x) [a, b] = [v + k * a - b, a];
  return Math.sqrt(Math.max(0, a * a + b * b - k * a * b)) / x.length;
}

describe.each(CAR_SPECS.map((s) => [s.id, s.engine] as const))('the engine of %s', (_, voice) => {
  it('is a clean signal that never overloads', () => {
    for (const [rev, load, damage] of [
      [0, 0, 0],
      [0.5, 1, 0],
      [1.1, 1, 0],
      [0.8, 0, 0],
      [0.5, 1, 0.9],
    ]) {
      const x = at(voice, rev, load, damage);
      expect(x.every((v) => Number.isFinite(v) && Math.abs(v) <= 1)).toBe(true);
      expect(Math.abs(x.reduce((a, b) => a + b, 0) / x.length)).toBeLessThan(0.02);
    }
  });
  it('can be heard at idle and gets louder with gas, but not by too much', () => {
    const idle = loudness(at(voice, 0, 0)),
      full = loudness(at(voice, 0.7, 1));
    expect(idle).toBeGreaterThan(0.02);
    expect(full).toBeGreaterThan(idle * 1.8);
    expect(full).toBeLessThan(idle * 12);
    expect(loudness(at(voice, 0.7, 0))).toBeLessThan(full * 0.6);
  });
  it('sings the note of its cylinders', () => {
    // Every cylinder fires once in two turns. Between those notes there has to be less.
    const rpm = voice.idle + 0.6 * (voice.redline - voice.idle),
      turn = rpm / 120,
      x = at(voice, 0.6, 1);
    const near = (f: number) => Math.max(...[-2, -1, 0, 1, 2].map((d) => note(x, f + d)));
    const tune = Array.from({ length: voice.cylinders * 4 }, (_, i) => near(turn * (i + 1))),
      between = Array.from({ length: voice.cylinders * 4 }, (_, i) => near(turn * (i + 0.5)));
    expect(Math.max(...tune)).toBeGreaterThan(Math.max(...between) * 3);
  });
  it('has enough middle notes for small speakers', () => {
    const x = at(voice, 0.5, 1),
      band = (from: number, to: number) => {
        let sum = 0;
        for (let f = from; f < to; f += 7) sum += note(x, f) ** 2;
        return sum;
      };
    expect(band(200, 3000)).toBeGreaterThan(band(20, 100) * 0.3);
  });
  it('stops', () => {
    expect(loudness(listen(voice, { rpm: 0, load: 0, damage: 1 }))).toBeLessThan(0.002);
  });
});
