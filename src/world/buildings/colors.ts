import * as THREE from 'three';

/** Colours that many buildings share. */
export const STONE = 0xe6dfd2,
  WHITE = 0xf5f3ee,
  METAL = 0x4a4f57,
  DARK = 0x24262b,
  WOOD = 0x8a5a38,
  CONCRETE = 0xb9b4aa,
  CHROME = 0xd5dade;

export const css = (hex: number) => `#${hex.toString(16).padStart(6, '0')}`;
/** One colour with some of another: `t` 0 is all the first, 1 all the second. */
export const mix = (hex: number, other: number, t: number) =>
  new THREE.Color(hex).lerp(new THREE.Color(other), t).getHex();
