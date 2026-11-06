import { expect, it } from 'vitest';
import * as THREE from 'three';
import { AUTHORED_STRUCTURES } from '@aden/shared';
import { createFortressHouse } from './FortressBuildings.js';

const houses = AUTHORED_STRUCTURES.filter(p => p.kind === 'house' && p.mapId === 'pueblo');

it('preserves every rotated footprint while building at believable human scale', () => {
  for (const house of houses) {
    const { root, chimney } = createFortressHouse(house);
    expect(root.position.x).toBe(house.x); expect(root.position.z).toBe(house.z);
    expect(root.rotation.y).toBe(house.rotation);
    const body = root.children[0] as THREE.Mesh;
    expect(body.isMesh).toBe(true);
    body.geometry.computeBoundingBox();
    const size = body.geometry.boundingBox!.getSize(new THREE.Vector3());
    expect(size.x).toBeCloseTo(house.width); expect(size.z).toBeCloseTo(house.depth);
    expect(size.y / house.scale).toBeGreaterThanOrEqual(5.8);
    expect(root.userData.doorHeight / house.scale).toBeGreaterThanOrEqual(2.7);
    const door = root.getObjectByName('fortress-door') as THREE.Mesh;
    door.geometry.computeBoundingBox();
    expect(door.geometry.boundingBox!.getSize(new THREE.Vector3()).y / house.scale).toBeGreaterThanOrEqual(2.7);
    expect(Object.values(chimney).every(Number.isFinite)).toBe(true);
    let meshes = 0;
    root.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      meshes++;
      for (const name of ['position', 'normal', 'uv']) {
        const attribute = object.geometry.getAttribute(name);
        expect(attribute).toBeDefined();
        expect(Array.from(attribute.array).every(Number.isFinite)).toBe(true);
      }
      object.geometry.computeBoundingBox();
      const bounds = object.geometry.boundingBox!.clone().translate(object.position);
      if (object.userData.facade) {
        expect(bounds.max.x).toBeLessThanOrEqual(house.width / 2 + .151);
        expect(bounds.min.x).toBeGreaterThanOrEqual(-house.width / 2 - .151);
        expect(bounds.max.z).toBeLessThanOrEqual(house.depth / 2 + .151);
        expect(bounds.min.z).toBeGreaterThanOrEqual(-house.depth / 2 - .151);
      }
    });
    expect(meshes).toBeLessThanOrEqual(10);
  }
});

it('has deterministic gabled, crenellated and keep profiles', () => {
  const profiles = new Set(houses.map(p => createFortressHouse(p).root.userData.profile));
  expect(profiles.has('garrison')).toBe(true);
  expect(profiles.has('forge')).toBe(true);
  expect(profiles.has('keep')).toBe(true);
  for (const house of houses) {
    const a = createFortressHouse(house).root;
    const b = createFortressHouse(house).root;
    expect(a.userData.profile).toBe(b.userData.profile);
    expect(new THREE.Box3().setFromObject(a)).toEqual(new THREE.Box3().setFromObject(b));
  }
});
