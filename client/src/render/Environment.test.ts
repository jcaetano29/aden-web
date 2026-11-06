import { expect, it } from "vitest";
import * as THREE from "three";
import { getNpc, getZone, AUTHORED_STRUCTURES } from "@aden/shared";
import { Environment } from "./Environment.js";

it("keeps the plaza and road at distinct depths beneath the captain", () => {
  const scene = new THREE.Scene();
  new Environment(scene);
  scene.updateMatrixWorld(true);
  const captain = getNpc("captain");
  const ray = new THREE.Raycaster(
    new THREE.Vector3(captain.x, 10, captain.z),
    new THREE.Vector3(0, -1, 0),
  );
  const ground = scene.children.filter(object => object.userData.ground);
  const hits = ray.intersectObjects(ground, false);
  // A ray can hit two triangles of the same mesh along a shared edge.
  const surfaces = hits.filter((hit, index) =>
    hits.findIndex(other => other.object === hit.object) === index,
  );
  expect(surfaces.length).toBeGreaterThanOrEqual(2);
  expect(surfaces[0].point.y - surfaces[1].point.y).toBeGreaterThan(0.02);
});

it('adds facade depth on rotated houses with only shallow surface projections', () => {
  const scene = new THREE.Scene();
  new Environment(scene);
  scene.updateMatrixWorld(true);
  const houses = AUTHORED_STRUCTURES.filter(p => p.kind === 'house' && p.mapId !== 'pueblo');
  const facades: THREE.Object3D[] = [];
  scene.traverse(object => { if (object.name === 'house-facade-timber') facades.push(object); });
  expect(facades).toHaveLength(houses.length);
  for (const facade of facades) {
    const house = facade.parent!;
    const authored = houses.find(p => p.x === house.position.x && p.z === house.position.z)!;
    expect(house.rotation.y).toBe(authored.rotation);
    const details = house.children.filter(object => object.name.startsWith('house-facade-'));
    expect(details.length).toBeLessThanOrEqual(5);
    const box = new THREE.Box3();
    for (const object of details) {
      const mesh = object as THREE.Mesh;
      mesh.geometry.computeBoundingBox(); box.union(mesh.geometry.boundingBox!);
      expect(object.userData.ground).toBeUndefined();
    }
    expect(box.max.x).toBeLessThanOrEqual(authored.width / 2 + .12 * authored.scale);
    expect(box.min.x).toBeGreaterThanOrEqual(-authored.width / 2 - .12 * authored.scale);
    expect(box.max.z).toBeLessThanOrEqual(authored.depth / 2 + .12 * authored.scale);
    expect(box.min.z).toBeGreaterThanOrEqual(-authored.depth / 2 - .12 * authored.scale);
  }
});

it("animates pooled town water and chimney effects and hides them after travel", () => {
  const scene = new THREE.Scene();
  const environment = new Environment(scene);
  const water = scene.getObjectByName('fountain-droplets') as THREE.Points;
  const smoke = scene.getObjectByName('chimney-wisps') as THREE.Points;
  expect(water).toBeDefined();
  expect(smoke).toBeDefined();
  const positions = water.geometry.getAttribute('position');
  const pooledBuffer = positions.array;
  const before = Array.from(positions.array);
  const captain = getNpc('captain');
  environment.updateMood(captain.x, captain.z, 0.2);
  expect(Array.from(positions.array)).not.toEqual(before);
  environment.updateMood(captain.x, captain.z, 3600);
  expect(water.geometry.getAttribute('position').array).toBe(pooledBuffer);
  for (const points of [water, smoke]) {
    expect(Array.from(points.geometry.getAttribute('position').array).every(Number.isFinite)).toBe(true);
    expect(points.userData.ground).toBeUndefined();
  }
  const forest = getZone('bosque');
  environment.updateMood(forest.center.x, forest.center.z, 0.1);
  const visible = (object: THREE.Object3D): boolean => object.visible && (!object.parent || visible(object.parent));
  expect(visible(water)).toBe(false);
  expect(visible(smoke)).toBe(false);
  environment.updateMood(captain.x, captain.z, .1);
  expect(visible(water)).toBe(true);
  expect(visible(smoke)).toBe(true);
});
