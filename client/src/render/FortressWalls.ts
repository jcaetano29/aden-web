import * as THREE from 'three';
import { AUTHORED_STRUCTURES } from '@aden/shared';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { stoneMat } from './textures.js';

/** Town-only visual masonry. All ground-level bodies stay inside shared collision
 * footprints; the vaulted bridge and grille begin well above the walking route. */
export function addFortressWalls(scene: THREE.Scene): void {
  const masonry = stoneMat(0x59616c, [3, 2]);
  masonry.color.multiply(new THREE.Color(0x85909d));
  const coping = stoneMat(0x77818c, [3, 1]);
  coping.color.multiply(new THREE.Color(0x9ba4af));
  const recess = new THREE.MeshStandardMaterial({ color: 0x11151b, roughness: 1 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x34373a, metalness: .45, roughness: .76 });

  const box = (w: number, h: number, d: number, x: number, y: number, z: number) =>
    new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const batch = (parent: THREE.Object3D, name: string, parts: THREE.BufferGeometry[], material: THREE.Material) => {
    const geometry = mergeGeometries(parts)!;
    parts.forEach(part => part.dispose());
    const mesh = new THREE.Mesh(geometry, material); mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh;
  };

  for (const p of AUTHORED_STRUCTURES.filter(p => p.mapId === 'pueblo' && p.kind === 'wall')) {
    const root = new THREE.Group(); root.name = 'fortress-'+p.id;
    root.position.set(p.x, 0, p.z); root.rotation.y = p.rotation; scene.add(root);
    // Slightly recessed curtain wall reveals thick alternating piers on both faces.
    const body = [box(p.width, 8, p.depth*.77, 0, 4, 0)];
    const trim = [box(p.width, .32, p.depth, 0, .24, 0), box(p.width, .25, p.depth, 0, 7.82, 0), box(p.width, .2, p.depth*.93, 0, 5.25, 0)];
    for (const x of [-p.width*.38, 0, p.width*.38]) {
      body.push(box(.75, 7.65, p.depth, x, 3.825, 0));
      trim.push(box(.9, .24, p.depth, x, 7.15, 0));
    }
    const count = Math.max(3, Math.round(p.width / 2));
    const spacing = p.width/count;
    for (let i = 0; i < count; i++) {
      const x = -p.width/2 + spacing*(i+.5);
      trim.push(box(spacing*.52, 1.3, p.depth*.91, x, 8.65, 0));
    }
    batch(root, 'fortress-curtain-body', body, masonry).userData.structureId = p.id;
    batch(root, 'fortress-spaced-battlements', trim, coping);
  }

  const towers = AUTHORED_STRUCTURES.filter(p => p.mapId === 'pueblo' && p.kind === 'gateTower').sort((a,b) => a.x-b.x);
  for (const p of towers) {
    const root = new THREE.Group(); root.name = 'fortress-'+p.id;
    root.position.set(p.x, 0, p.z); root.rotation.y = p.rotation; scene.add(root);
    const body = [box(p.width*.92, 11.8, p.depth*.92, 0, 5.9, 0)];
    const trim: THREE.BufferGeometry[] = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      body.push(box(.62, 11.8, .62, sx*(p.width/2-.31), 5.9, sz*(p.depth/2-.31)));
      // Alternating quoins articulate the corners without extra draw calls.
      for (let y = .5; y < 11.5; y += 1.25) trim.push(box(.66, .24, .66, sx*(p.width/2-.33), y, sz*(p.depth/2-.33)));
    }
    for (const y of [.35, 4.8, 8.3, 11.7]) trim.push(box(p.width, .28, p.depth, 0, y, 0));
    for (const side of [-1, 1]) for (const offset of [-1.35, 0, 1.35]) {
      trim.push(box(.85, 1.25, .65, offset, 12.45, side*(p.depth/2-.325)));
      if (offset === 0) trim.push(box(.65, 1.25, .85, side*(p.width/2-.325), 12.45, 0));
    }
    batch(root, 'fortress-gate-tower-body', body, masonry).userData.structureId = p.id;
    batch(root, 'fortress-tower-crown-and-quoins', trim, coping);
    const slits: THREE.BufferGeometry[] = [];
    for (const y of [6.1, 9.5]) for (const side of [-1, 1]) {
      const shape = new THREE.Shape();
      shape.moveTo(-.14, 0); shape.lineTo(.14, 0); shape.lineTo(.14, 1.1);
      shape.absarc(0, 1.1, .14, 0, Math.PI, false); shape.closePath();
      const slit = new THREE.ExtrudeGeometry(shape, { depth: .015, bevelEnabled: false, curveSegments: 5 });
      if (side < 0) slit.rotateY(Math.PI);
      slit.translate(0, y, side*(p.depth*.46+.006));
      slits.push(slit);
    }
    batch(root, 'fortress-arched-arrow-slits', slits, recess);
  }

  if (towers.length !== 2) return;
  const [left, right] = towers;
  const cx = (left.x+right.x)/2, z = (left.z+right.z)/2;
  const radius = (right.x-right.width/2 - (left.x+left.width/2))/2;
  const arch = new THREE.Shape();
  arch.moveTo(-radius, 4.4); arch.lineTo(-radius, 10.7); arch.lineTo(radius, 10.7); arch.lineTo(radius, 4.4);
  arch.absarc(0, 4.4, radius, 0, Math.PI, false); arch.closePath();
  const vault = new THREE.ExtrudeGeometry(arch, { depth: 2.4, bevelEnabled: false, curveSegments: 18 });
  vault.translate(cx, 0, z-1.2);
  const mesh = new THREE.Mesh(vault, masonry); mesh.name = 'fortress-vaulted-gate'; mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
  const archStones: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 15; i++) {
    const a = i/15*Math.PI+.012, b = (i+1)/15*Math.PI-.012;
    const shape = new THREE.Shape();
    shape.moveTo(Math.cos(a)*radius, 4.4+Math.sin(a)*radius);
    shape.absarc(0, 4.4, radius, a, b, false);
    shape.lineTo(Math.cos(b)*(radius+.48), 4.4+Math.sin(b)*(radius+.48));
    shape.absarc(0, 4.4, radius+.48, b, a, true); shape.closePath();
    const stone = new THREE.ExtrudeGeometry(shape, { depth: 2.52, bevelEnabled: false, curveSegments: 3 });
    stone.translate(cx, 0, z-1.26); archStones.push(stone);
  }
  batch(scene, 'fortress-gate-arch-stones', archStones, coping);
  // A visibly raised grille hangs beneath the header, wholly above head height.
  const bars: THREE.BufferGeometry[] = [];
  for (let x = -radius+.45; x < radius; x += .7) bars.push(box(.085, 1.5, .11, cx+x, 9.6, z));
  for (const y of [9.15, 9.85]) bars.push(box(radius*2-.6, .09, .13, cx, y, z));
  batch(scene, 'fortress-raised-portcullis', bars, iron);
}
