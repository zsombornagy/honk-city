import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { dissolve } from '../src/graphics/dissolve';
import { EVERYWHERE, patch, type Shader } from '../src/graphics/shaders';

/** What Three.js would hand over, with the real text of its shaders. */
function compiled(material: THREE.Material) {
  const { vertexShader, fragmentShader } = THREE.ShaderLib.standard,
    shader = { uniforms: {}, vertexShader, fragmentShader } as unknown as Shader;
  material.onBeforeCompile(shader, undefined as never);
  return shader;
}

describe('things that dissolve', () => {
  it('see the lamps and the haze like everything else, also when they are made before the first picture', () => {
    EVERYWHERE.testLamp ??= { value: 0.7 };
    const { uniforms } = compiled(dissolve(new THREE.MeshStandardMaterial(), { within: [10, 20] }));
    expect(uniforms.testLamp).toBe(EVERYWHERE.testLamp);
  });
  it('keep what somebody else has changed, and the switches of the shader', () => {
    const own = patch(new THREE.MeshStandardMaterial(), 'mine', (s) => {
      s.uniforms.mine = { value: 1 };
    });
    own.defines = { ...own.defines, USE_UV: '' };
    const copy = dissolve(own, { within: [10, 20] });
    expect(compiled(copy).uniforms.mine).toBeDefined();
    expect(copy.defines).toHaveProperty('USE_UV');
    expect(compiled(own).fragmentShader).not.toContain('vShown');
  });
  it('have programs of their own for every distance', () => {
    const m = new THREE.MeshStandardMaterial(),
      keys = [
        m,
        dissolve(m, { within: [10, 20] }),
        dissolve(m, { within: [10, 30] }),
        dissolve(m, { beyond: [10, 20] }),
        dissolve(m, { within: [10, 20], corners: true }),
        dissolve(m, { share: { value: 0 } }),
      ].map((x) => x.customProgramCacheKey());
    expect(new Set(keys).size).toBe(keys.length);
  });
});
