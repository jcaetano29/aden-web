import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { terrainMat } from './textures.js';

vi.mock('./materialAtlas.js', () => {
  const maps = { color: new THREE.Texture(), bump: new THREE.Texture(), roughness: new THREE.Texture() };
  return { surfaceMaps: () => maps };
});

afterEach(() => { vi.unstubAllGlobals(); });

describe('terrain material detail', () => {
  it('keeps colour, relief and roughness aligned while increasing ground detail density', () => {
    vi.stubGlobal('document', {});
    const input: [number, number] = [12, 6];
    const material = terrainMat('pueblo', input);
    expect(material.map!.repeat.x).toBeGreaterThan(input[0]);
    expect(material.map!.repeat.x / material.map!.repeat.y).toBe(input[0] / input[1]);
    expect(material.bumpMap!.repeat.toArray()).toEqual(material.map!.repeat.toArray());
    expect(material.roughnessMap!.repeat.toArray()).toEqual(material.map!.repeat.toArray());
    expect(input).toEqual([12, 6]);
    const other = terrainMat('pueblo', [2, 3]);
    other.map!.repeat.set(99, 99);
    expect(material.map!.repeat.x).not.toBe(99);
  });

  it('preserves world anchored variation through clones and keeps standard shader chunks', () => {
    const original = terrainMat('bosque', [8, 4]);
    const clone = original.clone();
    const shader = () => ({
      uniforms: {}, vertexShader: '#include <common>\n#include <project_vertex>',
      fragmentShader: '#include <common>\n#include <map_fragment>\n#include <roughnessmap_fragment>',
    } as THREE.WebGLProgramParametersWithUniforms);
    for (const material of [original, clone]) {
      const compiled = shader();
      material.onBeforeCompile(compiled, {} as THREE.WebGLRenderer);
      expect(compiled.vertexShader).toContain('modelMatrix');
      expect(compiled.vertexShader).toContain('#include <project_vertex>');
      expect(compiled.fragmentShader).toContain('#include <map_fragment>');
      expect(compiled.fragmentShader).toContain('#include <roughnessmap_fragment>');
      expect(compiled.fragmentShader).toContain('diffuseColor.rgb *=');
      expect(compiled.vertexShader).not.toContain('gl_InstanceID');
      expect(compiled.fragmentShader).not.toContain('gl_InstanceID');
    }
    expect(clone.customProgramCacheKey()).toBe(original.customProgramCacheKey());
    expect(clone.map).toBe(original.map);
  });
});
