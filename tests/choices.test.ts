import { describe, expect, it } from 'vitest';
import { choose, chosen } from '../src/input/choices';
import { BUTTONS } from '../src/input/controller';
import { isFree, KEYS, keyName, keyOf } from '../src/input/keys';

const usual = { horn: 'H', camera: 'C', map: 'M' };

describe('keys that the player has chosen', () => {
  it('swaps two uses, so that nothing is left without a key', () => {
    const { changed, swapped } = choose(usual, {}, 'horn', 'C');
    expect(swapped).toBe('camera');
    expect(chosen(usual, changed)).toEqual({ horn: 'C', camera: 'H', map: 'M' });
  });
  it('remembers nothing once everything is as usual again', () => {
    const { changed } = choose(usual, {}, 'horn', 'C');
    expect(choose(usual, changed, 'horn', 'H')).toEqual({ changed: {}, swapped: 'camera' });
  });
  it('never gives one key to two uses, however often it is changed', () => {
    let changed = {};
    const keys = ['C', 'X', 'M', 'H', 'C', 'Y', 'M', 'M'];
    for (let i = 0; i < 60; i++) {
      const use = (['horn', 'camera', 'map'] as const)[(i * 7) % 3];
      ({ changed } = choose(usual, changed, use, keys[(i * 5) % keys.length]));
      const all = Object.values(chosen(usual, changed));
      expect(all).toHaveLength(3);
      expect(new Set(all).size).toBe(3);
    }
  });
  it('lets the choice win when a newer game wants the same key for something new', () => {
    expect(chosen({ ...usual, dance: 'X' }, { horn: 'X' })).toEqual({ horn: 'X', camera: 'C', map: 'M' });
  });
  it('has different keys and buttons for everything at first, and none that is not free', () => {
    for (const all of [KEYS, BUTTONS]) expect(new Set(Object.values(all)).size).toBe(Object.values(all).length);
    expect(Object.values(KEYS).filter((k) => !isFree(k))).toEqual([]);
  });
  it('keeps the way out and the keys of the browser', () => {
    for (const code of [
      'Escape',
      'Enter',
      'Tab',
      'ShiftTab',
      'ArrowUp',
      'F5',
      'MetaLeft',
      'ControlRight',
      'CapsLock',
      '',
      'Unidentified',
    ])
      expect(isFree(code), code).toBe(false);
    for (const code of ['KeyF', 'Digit4', 'Space', 'Comma', 'Numpad5', keyOf('ShiftRight')])
      expect(isFree(code), code).toBe(true);
  });
  it('names a key as it is printed on this keyboard', () => {
    expect(keyName('KeyY', new Map([['KeyY', 'z']]))).toBe('Z');
    expect([
      keyName('KeyY'),
      keyName('Digit4'),
      keyName('Numpad5'),
      keyName('BracketLeft'),
      keyName(undefined),
    ]).toEqual(['Y', '4', 'Number pad 5', 'Bracket Left', 'nothing']);
  });
});
