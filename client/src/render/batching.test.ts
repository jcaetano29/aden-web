import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { batchChildren, batchRig, batchStatic, type RigCache } from './batching.js';

const mat = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: .8 });

describe('static batching', () => {
  it('merges matching finishes per map, keeps positions and leaves skipped or transparent meshes alone', () => {
    const scene = new THREE.Scene(), house = new THREE.Group();
    house.position.set(10, 0, 5); house.rotation.y = Math.PI / 2;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), mat(0xff0000)); wall.position.x = 3;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat(0x00ff00)); roof.position.y = 4;
    const glass = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ transparent: true }));
    const smoke = new THREE.Points();
    house.add(wall, roof, glass, smoke);
    const moving = new THREE.Mesh(new THREE.BoxGeometry(), mat(0xff0000));
    const elsewhere = new THREE.Mesh(new THREE.BoxGeometry(), mat(0xff0000)); elsewhere.position.x = 12;
    scene.add(house, moving, elsewhere); scene.updateMatrixWorld(true);
    const before = new THREE.Box3().setFromObject(wall).union(new THREE.Box3().setFromObject(roof));
    const made = batchStatic(scene, [{ object: house, mapId: 'a' }, { object: moving, mapId: 'a' }, { object: elsewhere, mapId: 'b' }], new Set([moving]));
    expect(made).toHaveLength(1);
    expect(made[0].mapId).toBe('a');
    const after = new THREE.Box3().setFromObject(made[0].object);
    expect(after.min.distanceTo(before.min)).toBeLessThan(1e-4);
    expect(after.max.distanceTo(before.max)).toBeLessThan(1e-4);
    expect(house.children).toEqual([glass, smoke]);
    expect(moving.parent).toBe(scene); expect(elsewhere.parent).toBe(scene);
    // El color de cada pieza sobrevive en los vértices.
    const color = (made[0].object as THREE.Mesh).geometry.getAttribute('color');
    expect([color.getX(0), color.getY(0)]).toEqual([1, 0]);
    expect([color.getX(24), color.getY(24)]).toEqual([0, 1]);
  });

  it('turns repeated heavy geometry into instances', () => {
    const scene = new THREE.Scene(), geometry = new THREE.SphereGeometry(1, 32, 32), material = mat(0x888888);
    const rocks = [0, 5, 10].map(x => { const mesh = new THREE.Mesh(geometry, material); mesh.position.x = x; scene.add(mesh); return mesh; });
    const [batch] = batchStatic(scene, rocks.map(object => ({ object, mapId: 'a' })), new Set());
    expect((batch.object as THREE.InstancedMesh).count).toBe(3);
    expect(rocks.every(rock => rock.parent === null)).toBe(true);
  });
});

function rig() {
  const root = new THREE.Group(), hip = new THREE.Bone(), arm = new THREE.Bone();
  hip.name = 'hip'; hip.position.y = 1; hip.scale.setScalar(50); arm.name = 'arm'; arm.position.x = .02;
  hip.add(arm); root.add(hip); root.updateMatrixWorld(true);
  for (const [bone, color] of [[hip, 0xff0000], [arm, 0x0000ff]] as const) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(.01, .01, .01), mat(color)); mesh.name = `piece_${bone.name}`; bone.add(mesh);
  }
  const hidden = new THREE.Mesh(new THREE.BoxGeometry(), mat(0)); hidden.visible = false; arm.add(hidden);
  return { root, arm };
}
const vertex = (mesh: THREE.SkinnedMesh, i: number) => {
  mesh.skeleton.update();
  return mesh.applyBoneTransform(i, new THREE.Vector3().fromBufferAttribute(mesh.geometry.getAttribute('position') as THREE.BufferAttribute, i)).applyMatrix4(mesh.matrixWorld);
};

describe('rig batching', () => {
  it('follows the bones exactly like the separate pieces did, also when the actor moves', () => {
    const loose = rig(), packed = rig();
    const [mesh, ...rest] = batchRig(packed.root);
    expect(rest).toHaveLength(0);
    let left = 0; packed.root.traverse(o => { if (o instanceof THREE.Mesh) left++; });
    expect(left).toBe(1);
    for (const { root, arm } of [loose, packed]) { root.position.set(7, 0, -3); root.rotation.y = .8; root.scale.setScalar(.9); arm.rotation.z = 1.1; root.updateMatrixWorld(true); }
    const piece = loose.root.getObjectByName('piece_arm') as THREE.Mesh;
    // El brazo se recorre primero: sus vértices abren la malla fundida.
    for (const i of [0, 9, 23]) {
      const expected = new THREE.Vector3().fromBufferAttribute(piece.geometry.getAttribute('position') as THREE.BufferAttribute, i).applyMatrix4(piece.matrixWorld);
      expect(vertex(mesh, i).distanceTo(expected)).toBeLessThan(1e-4);
    }
  });

  it('shares geometry through the cache while keeping independent skeletons', () => {
    const cache: RigCache = new Map(), [a] = batchRig(rig().root, cache, 'x'), [b] = batchRig(rig().root, cache, 'x');
    expect(a.geometry).toBe(b.geometry);
    expect(a.skeleton).not.toBe(b.skeleton);
    expect(a.skeleton.bones[0]).not.toBe(b.skeleton.bones[0]);
  });
});

it('packs loose body parts but keeps the legs articulated', () => {
  const root = new THREE.Group(), leg = new THREE.Mesh(new THREE.BoxGeometry(), mat(1));
  root.add(new THREE.Mesh(new THREE.BoxGeometry(), mat(2)), new THREE.Mesh(new THREE.BoxGeometry(), mat(3)), leg);
  batchChildren(root, [leg]);
  expect(root.children).toHaveLength(2);
  expect(leg.parent).toBe(root);
});
