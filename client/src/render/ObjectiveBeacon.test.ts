// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { ObjectiveBeacon } from './ObjectiveBeacon.js';

afterEach(() => { vi.unstubAllGlobals(); });

describe('ObjectiveBeacon', () => {
  it('shows only a finite current objective for a living player', () => {
    const scene = new THREE.Scene();
    const beacon = new ObjectiveBeacon(scene, new THREE.PerspectiveCamera());
    expect(beacon.object.visible).toBe(false);
    beacon.update({ x: 14, z: -7, label: 'Anciano' }, true, .016);
    expect(beacon.object.visible).toBe(true);
    expect(beacon.object.position.x).toBe(14);
    expect(beacon.object.position.z).toBe(-7);
    beacon.update({ x: 14, z: -7, label: 'Anciano' }, false, .016);
    expect(beacon.object.visible).toBe(false);
    beacon.update(undefined, true, .016);
    expect(beacon.object.visible).toBe(false);
    for (const [x, z] of [[NaN, 0], [0, Infinity], [-Infinity, 0]]) {
      beacon.update({ x, z, label: 'Invalid' }, true, .016);
      expect(beacon.object.visible).toBe(false);
      expect(Number.isFinite(beacon.object.position.x)).toBe(true);
      expect(Number.isFinite(beacon.object.position.z)).toBe(true);
    }
    beacon.dispose();
  });

  it('moves the same marker to a changed target without rebuilding render resources', () => {
    const scene = new THREE.Scene();
    const beacon = new ObjectiveBeacon(scene, new THREE.PerspectiveCamera());
    beacon.update({ x: 3, z: 4, label: 'Anciano' }, true, .016);
    const children = [...beacon.object.children];
    const resources = children.map(child => (child as THREE.Mesh).geometry);
    beacon.update({ x: -10, z: 22, label: 'Entregar' }, true, .016);
    expect(scene.children).toEqual([beacon.object]);
    expect(beacon.object.position.x).toBe(-10);
    expect(beacon.object.position.z).toBe(22);
    expect(beacon.object.children).toEqual(children);
    expect(children.map(child => (child as THREE.Mesh).geometry)).toEqual(resources);
    beacon.dispose();
  });

  it('faces the camera and stays static when reduced motion is requested', () => {
    const preference = { matches: false };
    vi.stubGlobal('matchMedia', () => preference);
    const camera = new THREE.PerspectiveCamera(); camera.rotation.set(-.7, .4, 0);
    const beacon = new ObjectiveBeacon(new THREE.Scene(), camera);
    const target = { x: 3, z: 4, label: 'Anciano' };
    beacon.update(target, true, .016);
    const billboard = beacon.object.getObjectByName('objective-billboard') as THREE.Mesh;
    expect(billboard.quaternion.angleTo(camera.quaternion)).toBeLessThan(.0001);
    preference.matches = true;
    beacon.update(target, true, .016);
    const position = billboard.position.clone();
    const opacity = (billboard.material as THREE.MeshBasicMaterial).opacity;
    for (let frame = 0; frame < 30; frame++) beacon.update(target, true, .1);
    expect(billboard.position).toEqual(position);
    expect((billboard.material as THREE.MeshBasicMaterial).opacity).toBe(opacity);
    preference.matches = false;
    beacon.update(target, true, NaN);
    expect(Number.isFinite(billboard.position.y)).toBe(true);
    beacon.dispose();
  });

  it('never adds a clickable raycast target', () => {
    const scene = new THREE.Scene();
    const beacon = new ObjectiveBeacon(scene, new THREE.PerspectiveCamera());
    beacon.update({ x: 0, z: 0, label: 'Anciano' }, true, 0);
    scene.updateMatrixWorld(true);
    const raycaster = new THREE.Raycaster(new THREE.Vector3(1, 10, 0), new THREE.Vector3(0, -1, 0));
    expect(raycaster.intersectObject(beacon.object, true)).toEqual([]);
    raycaster.set(new THREE.Vector3(.4, 2.8, 10), new THREE.Vector3(0, 0, -1));
    expect(raycaster.intersectObject(beacon.object, true)).toEqual([]);
    beacon.dispose();
  });

  it('disposes every owned mesh resource once and removes the marker', () => {
    const scene = new THREE.Scene();
    const beacon = new ObjectiveBeacon(scene, new THREE.PerspectiveCamera());
    let geometriesDisposed = 0, materialsDisposed = 0;
    const meshes = beacon.object.children as THREE.Mesh[];
    for (const mesh of meshes) {
      mesh.geometry.addEventListener('dispose', () => { geometriesDisposed += 1; });
      (mesh.material as THREE.Material).addEventListener('dispose', () => { materialsDisposed += 1; });
    }
    const resourceCount = meshes.length;
    beacon.dispose(); beacon.dispose();
    expect(scene.children).toHaveLength(0);
    expect(geometriesDisposed).toBe(resourceCount);
    expect(materialsDisposed).toBe(resourceCount);
    beacon.update({ x: 0, z: 0, label: 'Anciano' }, true, .016);
    expect(beacon.object.visible).toBe(false);
  });
});
