import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { texturedMaterial } from './textures.js';

// Materials and underlying atlas sources are shared by every street prop.
const materials = new Map<string, THREE.MeshStandardMaterial>();
function material(key: string, kind: Parameters<typeof texturedMaterial>[0], color: number) {
  let result = materials.get(key);
  if (!result) {
    result = texturedMaterial(kind, { color, roughness: kind === 'metal' ? .78 : .94 });
    materials.set(key, result);
  }
  return result;
}
function box(w: number, h: number, d: number, x: number, y: number, z: number) {
  return new THREE.BoxGeometry(w, h, d).translate(x, y, z);
}
function cylinder(top: number, bottom: number, height: number, x: number, y: number, z: number, segments = 10) {
  return new THREE.CylinderGeometry(top, bottom, height, segments).translate(x, y, z);
}
function beam(a: THREE.Vector3, b: THREE.Vector3, radius: number) {
  const direction = b.clone().sub(a);
  return new THREE.CylinderGeometry(radius, radius, direction.length(), 6)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()))
    .translate(...a.clone().add(b).multiplyScalar(.5).toArray());
}
function batch(group: THREE.Group, name: string, parts: THREE.BufferGeometry[], mat: THREE.Material) {
  const geometry = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.name = name;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

/** A contained glow behind black iron and smoked glass, with no extra lights. */
export function createFortressLantern(x: number, z: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'fortress-lantern';
  group.position.set(x, 0, z);
  batch(group, 'lantern-stone-pedestal', [
    box(.66, .18, .66, 0, .09, 0), box(.48, .2, .48, 0, .28, 0),
    cylinder(.15, .22, 2.28, 0, 1.52, 0, 8), box(.36, .14, .36, 0, 2.73, 0),
  ], material('street-stone', 'stone', 0x747675));
  const iron = [
    cylinder(.055, .07, .59, 0, 2.91, 0), box(.78, .065, .07, .35, 3.21, 0),
    beam(new THREE.Vector3(.03, 2.9, 0), new THREE.Vector3(.48, 3.21, 0), .025),
    box(.46, .07, .42, .66, 2.72, 0), box(.49, .07, .45, .66, 3.19, 0),
    new THREE.ConeGeometry(.37, .22, 4).rotateY(Math.PI / 4).translate(.66, 3.335, 0),
    new THREE.TorusGeometry(.065, .015, 5, 12).translate(.66, 3.49, 0),
  ];
  for (const dx of [-.19, .19]) for (const dz of [-.17, .17]) iron.push(box(.035, .45, .035, .66 + dx, 2.96, dz));
  batch(group, 'lantern-ironwork', iron, material('street-iron', 'metal', 0x353936));
  let glass = materials.get('lantern-glass');
  if (!glass) {
    glass = new THREE.MeshStandardMaterial({ color: 0xc6a66f, transparent: true, opacity: .16, roughness: .3, depthWrite: false });
    materials.set('lantern-glass', glass);
  }
  const windows = batch(group, 'lantern-glass', [box(.35, .38, .31, .66, 2.96, 0)], glass);
  windows.castShadow = false;
  let amber = materials.get('lantern-amber');
  if (!amber) {
    amber = new THREE.MeshStandardMaterial({ color: 0xffce79, emissive: 0xe99432, emissiveIntensity: 2.2, roughness: .7 });
    materials.set('lantern-amber', amber);
  }
  const core = batch(group, 'lantern-amber-core', [new THREE.SphereGeometry(.095, 8, 6).scale(.7, 1.6, .7).translate(.66, 2.95, 0)], amber);
  core.castShadow = false;
  core.userData.fireCenter = true;
  core.userData.fire = { flame: 0, halo: 1.5, color: 0xffb35c, power: 22, range: 12 };
  return group;
}

/** Heavy joinery, slack fabric and practical stock, batched into six draws. */
export function createFortressStall(x: number, z: number, rotation: number, variant: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'fortress-market-stall';
  group.position.set(x, 0, z);
  group.rotation.y = rotation;
  const timber = material('stall-timber', 'wood', 0x715640);
  // Counter stays first for the authored shared-footprint checks.
  const counter = [box(3.12, .13, 1.28, 0, 1.01, 0), box(2.98, .12, .12, 0, .18, -.56)];
  for (let i = 0; i < 9; i++) counter.push(box(.31, .76, .065, -1.36 + i * .34, .57, .59));
  for (const sx of [-1.44, 1.44]) counter.push(box(.12, .82, 1.15, sx, .57, 0));
  batch(group, 'stall-counter', counter, timber);
  const framing: THREE.BufferGeometry[] = [];
  for (const sx of [-1.42, 1.42]) for (const sz of [-.52, .52]) {
    framing.push(box(.14, 2.73, .14, sx, 1.365, sz));
    framing.push(beam(new THREE.Vector3(sx, 2.15, sz), new THREE.Vector3(sx * .72, 2.66, sz), .05));
  }
  for (const sz of [-.52, .52]) framing.push(box(3.04, .12, .12, 0, 2.71, sz));
  framing.push(box(.1, .1, 1.3, -1.42, 2.73, 0), box(.1, .1, 1.3, 1.42, 2.73, 0));
  // Open slatted stock crate, with visible interior instead of a solid toy cube.
  for (const sz of [-.34, .16]) for (const sy of [1.2, 1.37]) framing.push(box(.8, .13, .05, -.87, sy, sz));
  for (const sx of [-1.25, -.49]) framing.push(box(.055, .43, .54, sx, 1.28, -.09));
  framing.push(cylinder(.22, .26, .6, .94, 1.36, -.15, 12));
  batch(group, 'stall-joinery-and-stock', framing, timber);
  const palette = [0x64494b, 0x62654d, 0x515858];
  const index = ((Math.trunc(variant) % palette.length) + palette.length) % palette.length;
  const cloth = material('stall-canopy-' + index, 'cloth', palette[index]);
  cloth.side = THREE.DoubleSide;
  const canopy = new THREE.PlaneGeometry(3.65, 1.84, 16, 6).rotateX(-Math.PI / 2);
  const position = canopy.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const px = position.getX(i), pz = position.getZ(i);
    // Ends tied to the frame, with a soft central droop and a sewn rolled edge.
    position.setY(i, 2.87 - .22 * (1 - (px / 1.825) ** 2) - .075 * (pz / .92) + .025 * Math.cos(px * 9) * (Math.abs(pz) / .92) ** 4);
  }
  canopy.computeVertexNormals();
  batch(group, 'stall-sagging-canopy', [canopy], cloth);
  const fittings: THREE.BufferGeometry[] = [];
  for (const sx of [-1.42, 1.42]) for (const sz of [-.52, .52]) fittings.push(box(.16, .075, .16, sx, 1.85, sz));
  for (const sy of [1.12, 1.58]) fittings.push(new THREE.TorusGeometry(.247, .021, 5, 12).rotateX(Math.PI / 2).translate(.94, sy, -.15));
  batch(group, 'stall-iron-fittings', fittings, material('street-iron', 'metal', 0x353936));
  const sacks = [new THREE.SphereGeometry(.29, 10, 8).scale(1, 1.35, .8).translate(.1, 1.37, -.06),
    new THREE.SphereGeometry(.21, 10, 8).scale(1, 1.35, .85).translate(.49, 1.27, .1),
    cylinder(.06, .1, .14, .1, 1.74, -.06)];
  // Narrow rope ties stay within the existing stall's occupied footprint.
  for (const sx of [-1.42, 1.42]) for (const sz of [-.52, .52]) sacks.push(beam(new THREE.Vector3(sx, 2.38, sz), new THREE.Vector3(sx, 2.72, sz), .018));
  batch(group, 'stall-sacks-and-ties', sacks, material('stall-sacking', 'cloth', 0x9e9274));
  const wares: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) wares.push(new THREE.SphereGeometry(.12, 8, 6).scale(1, .65, 1).translate(-1.11 + i * .13, 1.23 + (i % 2) * .1, -.08));
  batch(group, 'stall-earthenware', wares, material('stall-wares', 'plaster', 0x8b6f5a));
  return group;
}
