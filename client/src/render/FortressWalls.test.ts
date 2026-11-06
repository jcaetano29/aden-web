import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { AUTHORED_STRUCTURES } from '@aden/shared';
import { addFortressWalls } from './FortressWalls.js';

describe('town fortress masonry', () => {
  function fortress() { const scene = new THREE.Scene(); addFortressWalls(scene); scene.updateMatrixWorld(true); return scene; }

  it('retains every authored wall and tower footprint with substantial height', () => {
    const scene = fortress();
    for (const p of AUTHORED_STRUCTURES.filter(p => p.kind === 'wall' || p.kind === 'gateTower')) {
      let body: THREE.Object3D | undefined;
      scene.traverse(o => { if (o.userData.structureId === p.id) body = o; });
      expect(body, p.id).toBeDefined();
      const mesh = body as THREE.Mesh, positions = mesh.geometry.getAttribute('position');
      const c = Math.cos(p.rotation), s = Math.sin(p.rotation);
      for (let i = 0; i < positions.count; i++) {
        const v = new THREE.Vector3().fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
        const dx = v.x - p.x, dz = v.z - p.z;
        expect(Math.abs(dx * c - dz * s)).toBeLessThanOrEqual(p.width / 2 + .0001);
        expect(Math.abs(dx * s + dz * c)).toBeLessThanOrEqual(p.depth / 2 + .0001);
      }
      const box = new THREE.Box3().setFromObject(mesh);
      expect(box.max.y).toBeGreaterThanOrEqual(p.kind === 'wall' ? 7.5 : 11.5);
    }
  });

  it('leaves the gate traversal corridor clear through four metres and raises its grille', () => {
    const scene = fortress();
    const towers = AUTHORED_STRUCTURES.filter(p => p.kind === 'gateTower').sort((a,b) => a.x-b.x);
    const [left, right] = towers;
    const ray = new THREE.Raycaster();
    for (const y of [.15, 1, 2, 3, 4]) for (const fraction of [.05, .25, .5, .75, .95]) {
      const min = left.x + left.width / 2, max = right.x - right.width / 2;
      ray.set(new THREE.Vector3(min + (max-min)*fraction, y, left.z+10), new THREE.Vector3(0,0,-1));
      ray.far = 20;
      expect(ray.intersectObjects(scene.children, true), `${fraction}, ${y}`).toHaveLength(0);
    }
    expect(new THREE.Box3().setFromObject(scene.getObjectByName('fortress-raised-portcullis')!).min.y).toBeGreaterThan(4);
  });

  it('builds separated wall merlons with a bounded number of draw meshes', () => {
    const scene = fortress();
    const wall = AUTHORED_STRUCTURES.find(p => p.kind === 'wall')!;
    const root = scene.getObjectByName('fortress-'+wall.id)!;
    const ray = new THREE.Raycaster();
    let solids = 0, gaps = 0;
    for (let i = 0; i < 60; i++) {
      const local = new THREE.Vector3(-wall.width/2 + wall.width*(i+.5)/60, 8.65, 0);
      root.localToWorld(local);
      ray.set(new THREE.Vector3(local.x, 15, local.z), new THREE.Vector3(0,-1,0));
      const hit = ray.intersectObject(root, true)[0];
      if (hit.point.y > 8.5) solids++; else gaps++;
    }
    expect(solids).toBeGreaterThan(4); expect(gaps).toBeGreaterThan(4);
    let meshes = 0; scene.traverse(o => { if (o instanceof THREE.Mesh) meshes++; });
    expect(meshes).toBeLessThanOrEqual(55);
  });
});
