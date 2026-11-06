import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { STRUCTURE_SIZE } from '@aden/shared';
import { createFortressLantern, createFortressStall } from './FortressStreetProps.js';

vi.mock('./textures.js', () => ({ texturedMaterial: (_kind: string, options: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(options) }));

function meshes(group: THREE.Group): THREE.Mesh[] {
  const result: THREE.Mesh[] = [];
  group.traverse(object => { if (object instanceof THREE.Mesh) result.push(object); });
  for (const mesh of result) {
    const positions = mesh.geometry.getAttribute('position');
    for (const value of positions.array) expect(Number.isFinite(value)).toBe(true);
  }
  return result;
}

describe('fortress street props', () => {
  it('contains a caged amber lantern without adding lights or excessive draws', () => {
    const lantern = createFortressLantern(12, -5);
    expect(lantern.position.toArray()).toEqual([12, 0, -5]);
    const parts = meshes(lantern);
    expect(parts.length).toBeLessThanOrEqual(6);
    let lights = 0;
    lantern.traverse(object => { if (object instanceof THREE.Light) lights++; });
    expect(lights).toBe(0);
    const box = new THREE.Box3().setFromObject(lantern);
    expect(box.min.y).toBeCloseTo(0);
    expect(box.max.y).toBeGreaterThan(3.2);
    expect(box.max.y).toBeLessThan(3.8);
    const flame = lantern.getObjectByName('lantern-amber-core') as THREE.Mesh;
    expect((flame.material as THREE.MeshStandardMaterial).emissiveIntensity).toBeGreaterThan(0);
    const cage = new THREE.Box3().setFromObject(lantern.getObjectByName('lantern-ironwork')!);
    expect(cage.containsBox(new THREE.Box3().setFromObject(flame))).toBe(true);
  });

  it.each([0, 1, 2])('keeps stall %s solid parts inside existing routes and shares materials', variant => {
    const stall = createFortressStall(0, 0, 0, variant);
    expect(stall.children[0]).toBeInstanceOf(THREE.Mesh);
    const parts = meshes(stall);
    expect(parts.length).toBeLessThanOrEqual(6);
    for (const mesh of parts) {
      const position = mesh.geometry.getAttribute('position');
      for (let i = 0; i < position.count; i++) {
        if (position.getY(i) >= 2.5) continue;
        expect(Math.abs(position.getX(i))).toBeLessThanOrEqual(STRUCTURE_SIZE.stallWidth / 2 + 1e-5);
        expect(Math.abs(position.getZ(i))).toBeLessThanOrEqual(STRUCTURE_SIZE.stallDepth / 2 + 1e-5);
      }
    }
    const canopy = stall.getObjectByName('stall-sagging-canopy') as THREE.Mesh;
    const heights = Array.from(canopy.geometry.getAttribute('position').array).filter((_v, i) => i % 3 === 1);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(.15);
    const other = createFortressStall(4, 8, Math.PI / 2, variant);
    expect(other.position.toArray()).toEqual([4, 0, 8]);
    expect(other.rotation.y).toBe(Math.PI / 2);
    expect((other.children[0] as THREE.Mesh).material).toBe((stall.children[0] as THREE.Mesh).material);
  });
});
