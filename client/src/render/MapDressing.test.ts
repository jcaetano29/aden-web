import { describe, it, expect } from "vitest";
import { ZONES, WORLD_OBJECTS } from "@aden/shared";
import { dressingLayout } from "./MapDressing.js";
import { addMapDressing } from './MapDressing.js';
import * as THREE from 'three';

describe("map dressing placement", () => {
  for (const zone of ZONES) it(`${zone.id}: repeatable scenery leaves arrivals and interactables accessible`, () => {
    const layout = dressingLayout(zone);
    expect(layout).toEqual(dressingLayout(zone));
    if (zone.id === "cripta" || zone.id === 'monasterio' || zone.id === 'minas' || zone.id === 'fragua' || zone.id === 'castillo') { expect(layout).toEqual([]); return; }
    expect(layout.length).toBeGreaterThan(100);
    for (const p of layout) {
      expect(Math.hypot(p.x-zone.spawn.x,p.z-zone.spawn.z)).toBeGreaterThan(9);
      expect(p.x).toBeGreaterThan(zone.bounds.minX+2);
      expect(p.x).toBeLessThan(zone.bounds.maxX-2);
      expect(p.z).toBeGreaterThan(zone.bounds.minZ+2);
      expect(p.z).toBeLessThan(zone.bounds.maxZ-2);
      for (const obj of WORLD_OBJECTS.filter(o=>o.mapId===zone.id))
        expect(Math.hypot(p.x-obj.x,p.z-obj.z)).toBeGreaterThan(6);
      expect(Math.abs(p.x-zone.center.x)).toBeGreaterThan(7);
    }
  });
});

it('batches ground cover beside greenery while keeping roads and interactables clear', () => {
  const scene = new THREE.Scene();
  addMapDressing(scene);
  const tufts = scene.getObjectByName('pueblo-ground-tufts') as THREE.InstancedMesh;
  const flowers = scene.getObjectByName('pueblo-wildflowers') as THREE.InstancedMesh;
  expect(tufts?.isInstancedMesh).toBe(true);
  expect(flowers?.isInstancedMesh).toBe(true);
  expect(tufts.count).toBeGreaterThan(100);
  const matrix = new THREE.Matrix4();
  const point = new THREE.Vector3();
  const town = ZONES.find(z => z.id === 'pueblo')!;
  for (const batch of [tufts, flowers]) {
    expect(batch.castShadow).toBe(false);
    expect(batch.userData.ground).toBeUndefined();
    for (let i = 0; i < batch.count; i++) {
      batch.getMatrixAt(i, matrix); point.setFromMatrixPosition(matrix);
      expect(Math.abs(point.x - town.center.x)).toBeGreaterThan(5);
      for (const object of WORLD_OBJECTS.filter(o => o.mapId === town.id))
        expect(Math.hypot(point.x - object.x, point.z - object.z)).toBeGreaterThan(4);
    }
  }
});
