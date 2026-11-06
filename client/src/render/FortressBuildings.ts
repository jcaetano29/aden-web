import * as THREE from 'three';
import type { AuthoredStructure } from '@aden/shared';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { texturedMaterial } from './textures.js';

let finishes: Record<'wall' | 'ashlar' | 'slate' | 'iron' | 'door' | 'shadow' | 'amber' | 'banner', THREE.Material> | undefined;
function materials() {
  return finishes ??= {
    wall: texturedMaterial('stone', { color: 0x84909a, tint: 0x9ba7b2, repeat: [3, 4], roughness: .92 }),
    ashlar: texturedMaterial('stone', { color: 0xa4abb0, tint: 0xb3b9be, repeat: [2, 2], roughness: .9 }),
    slate: texturedMaterial('roof', { color: 0x56616b, tint: 0x657482, repeat: [3, 3], roughness: .82 }),
    iron: texturedMaterial('metal', { color: 0x51565c, tint: 0x777d83, metalness: .65, roughness: .58 }),
    door: texturedMaterial('wood', { color: 0x6c5842, tint: 0x82715b, repeat: [1, 2], roughness: .9 }),
    shadow: new THREE.MeshStandardMaterial({ color: 0x171d23, roughness: 1 }),
    amber: new THREE.MeshStandardMaterial({ color: 0x8f8060, roughness: .48, emissive: 0xa36a2d, emissiveIntensity: .28 }),
    banner: texturedMaterial('cloth', { color: 0x6a3440, tint: 0x9a8586, repeat: [1, 2], roughness: 1 }),
  };
}

function archShape(width: number, height: number): THREE.Shape {
  const r = width / 2, spring = height - r;
  const shape = new THREE.Shape();
  shape.moveTo(-r, 0); shape.lineTo(r, 0); shape.lineTo(r, spring);
  shape.absarc(0, spring, r, 0, Math.PI, false); shape.closePath();
  return shape;
}

/** Town architecture only. Full-size solid body stays first and uses the shared footprint exactly. */
export function createFortressHouse(p: AuthoredStructure): { root: THREE.Group; chimney: { x: number; y: number; z: number } } {
  const root = new THREE.Group();
  root.position.set(p.x, 0, p.z); root.rotation.y = p.rotation;
  const seed = Number(p.id.split('-').at(-1)) || 0;
  const profile = p.scale > 1.2 ? 'keep' : seed % 3 === 0 ? 'garrison' : seed % 3 === 1 ? 'forge' : 'residence';
  root.name = 'fortress-' + profile;
  root.userData.profile = profile; root.userData.authoredStructureId = p.id;
  const s = p.scale, w = p.width, d = p.depth;
  const wallHeight = (profile === 'keep' ? 7.2 : profile === 'garrison' ? 6.5 : profile === 'forge' ? 5.8 : 6.2) * s;
  const mats = materials();
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, wallHeight, d), mats.wall);
  body.position.y = wallHeight / 2; body.name = 'fortress-body'; root.add(body);
  const parts: Record<keyof typeof mats, THREE.BufferGeometry[]> = { wall: [], ashlar: [], slate: [], iron: [], door: [], shadow: [], amber: [], banner: [] };
  const box = (kind: keyof typeof mats, width: number, height: number, depth: number,
    x: number, y: number, z: number, roll = 0) => {
    const indexed = new THREE.BoxGeometry(width, height, depth);
    const geo = indexed.toNonIndexed(); indexed.dispose();
    if (roll) geo.rotateZ(roll);
    geo.translate(x, y, z); parts[kind].push(geo);
  };
  const arch = (kind: keyof typeof mats, width: number, height: number, x: number, y: number, z: number, yaw = 0) => {
    const geo = new THREE.ExtrudeGeometry(archShape(width, height), { depth: .035, bevelEnabled: false, curveSegments: 10 });
    geo.rotateY(yaw); geo.translate(x, y, z); parts[kind].push(geo);
  };
  const archFrame = (width: number, height: number, x: number, y: number, z: number, yaw = 0) => {
    const shape = archShape(width + .36 * s, height + .19 * s);
    const hole = archShape(width, height); shape.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: .11, bevelEnabled: false, curveSegments: 10 });
    geo.rotateY(yaw); geo.translate(x, y, z); parts.ashlar.push(geo);
  };
  // Raised footing and string courses have only a shallow projection into walkable space.
  box('ashlar', w + .2, .45 * s, d + .2, 0, .225 * s, 0);
  box('ashlar', w + .16, .2 * s, d + .16, 0, 3.65 * s, 0);
  box('ashlar', w + .22, .22 * s, d + .22, 0, wallHeight - .08 * s, 0);
  // Quoins alternate proportions, breaking up broad walls without increasing the footprint.
  for (let row = 0; row * .72 * s < wallHeight - .45 * s; row++) {
    const bh = .62 * s, wide = (row % 2 ? .45 : .62) * s;
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      box('ashlar', wide, bh, .43 * s, sx * (w / 2 - wide / 2 + .035), .7 * s + row * .72 * s, sz * (d / 2 - .215 * s + .035));
  }
  // Reinforced stone piers on the side walls, inset at the base rather than obstacles outside.
  for (const side of [-1, 1]) for (const z of [-d * .33, d * .33]) {
    box('ashlar', .3 * s, 3.3 * s, .44 * s, side * (w / 2 - .15 * s + .1), 1.8 * s, z);
    box('ashlar', .36 * s, .2 * s, .5 * s, side * (w / 2 - .18 * s + .1), 3.5 * s, z);
  }
  const doorWidth = (profile === 'forge' ? 1.95 : 1.65) * s, doorHeight = 3.1 * s;
  root.userData.doorHeight = doorHeight;
  arch('shadow', doorWidth + .12 * s, doorHeight + .1 * s, 0, .22 * s, d / 2 + .012);
  arch('door', doorWidth - .12 * s, doorHeight - .14 * s, 0, .26 * s, d / 2 + .04);
  archFrame(doorWidth, doorHeight, 0, .22 * s, d / 2 + .035);
  // Functional-looking iron straps and paired pulls give the entry human scale.
  for (const y of [.82, 1.72, 2.5]) box('iron', doorWidth * .88, .115 * s, .035, 0, y * s, d / 2 + .09);
  box('iron', .06 * s, 2.3 * s, .04, 0, 1.5 * s, d / 2 + .09);
  for (const x of [-.18, .18]) box('iron', .065 * s, .24 * s, .05, x * s, 1.56 * s, d / 2 + .09);

  // Narrow, deeply bordered round-headed windows on both storeys and all four faces.
  const window = (x: number, y: number, z: number, yaw: number, lit: boolean) => {
    const width = .57 * s, height = 1.35 * s;
    arch('shadow', width + .12 * s, height + .1 * s, x, y, z, yaw);
    const normalX = Math.sin(yaw), normalZ = Math.cos(yaw);
    arch(lit ? 'amber' : 'shadow', width - .12 * s, height - .14 * s, x + normalX * .022, y + .06 * s, z + normalZ * .022, yaw);
    archFrame(width + .08 * s, height + .02 * s, x, y, z, yaw);
    if (Math.abs(normalX) > .5) box('iron', .035, 1.1 * s, .055 * s, x + normalX * .09, y + .58 * s, z);
    else box('iron', .055 * s, 1.1 * s, .035, x, y + .58 * s, z + normalZ * .09);
  };
  for (const side of [-1, 1]) {
    window(side * w * .32, 1.25 * s, d / 2 + .015, 0, side > 0);
    window(side * w * .29, 4.15 * s, d / 2 + .015, 0, side < 0);
    window(side * (w / 2 + .015), 4.05 * s, 0, side * Math.PI / 2, false);
    window(side * w * .27, 4.05 * s, -d / 2 - .015, Math.PI, false);
  }
  box('banner', .72 * s, 1.6 * s, .035, 0, 4.8 * s, d / 2 + .065);
  box('iron', .9 * s, .09 * s, .06, 0, 5.68 * s, d / 2 + .09);

  const crenellations = (width: number, depth: number, base: number) => {
    for (const sign of [-1, 1]) {
      box('ashlar', width + .16, .5 * s, .27 * s, 0, base + .25 * s, sign * (depth / 2 - .135 * s));
      box('ashlar', .27 * s, .5 * s, depth, sign * (width / 2 - .135 * s), base + .25 * s, 0);
      const nx = Math.max(3, Math.round(width / (1.1 * s))), nz = Math.max(3, Math.round(depth / (1.1 * s)));
      for (let i = 0; i < nx; i++) box('ashlar', .5 * s, .64 * s, .34 * s, -width / 2 + .27 * s + i * (width - .54 * s) / (nx - 1), base + .77 * s, sign * (depth / 2 - .17 * s));
      for (let i = 1; i < nz - 1; i++) box('ashlar', .34 * s, .64 * s, .5 * s, sign * (width / 2 - .17 * s), base + .77 * s, -depth / 2 + .27 * s + i * (depth - .54 * s) / (nz - 1));
    }
  };
  if (profile === 'garrison' || profile === 'keep') {
    box('slate', w, .16 * s, d, 0, wallHeight + .08 * s, 0);
    crenellations(w, d, wallHeight);
    if (profile === 'keep') {
      const upperW = w * .62, upperD = d * .58, upperH = 2.15 * s;
      box('wall', upperW, upperH, upperD, 0, wallHeight + upperH / 2, -.12 * d);
      // Tower is wholly within the original footprint; the raised silhouette marks the keep.
      const top = wallHeight + upperH;
      box('ashlar', upperW + .18, .2 * s, upperD + .18, 0, top, -.12 * d);
      // Upper tower battlements are baked with their local offset.
      const start = parts.ashlar.length; crenellations(upperW, upperD, top);
      for (let i = start; i < parts.ashlar.length; i++) parts.ashlar[i].translate(0, 0, -.12 * d);
      window(0, wallHeight + .35 * s, upperD / 2 - .12 * d + .015, 0, true);
    }
  } else {
    // A true pitched slate roof: long ridge, two slopes and vertical stone gable ends.
    const rise = (profile === 'forge' ? 1.65 : 2.05) * s;
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, wallHeight); shape.lineTo(w / 2, wallHeight); shape.lineTo(0, wallHeight + rise); shape.closePath();
    const pediment = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
    pediment.translate(0, 0, -d / 2); parts.wall.push(pediment);
    const slope = Math.hypot(w / 2 + .25, rise), angle = Math.atan2(rise, w / 2 + .25);
    for (const side of [-1, 1]) box('slate', slope, .18 * s, d + .5, side * (w / 4 + .125), wallHeight + rise / 2, 0, -side * angle);
    box('iron', .22 * s, .16 * s, d + .52, 0, wallHeight + rise + .05 * s, 0);
  }
  const chimney = { x: -w * .3, y: wallHeight + (profile === 'garrison' ? 1.7 : 2.5) * s, z: -d * .23 };
  box('wall', .72 * s, 2.25 * s, .8 * s, chimney.x, chimney.y - 1.125 * s, chimney.z);
  box('ashlar', .91 * s, .22 * s, .99 * s, chimney.x, chimney.y - .11 * s, chimney.z);
  box('shadow', .58 * s, .035, .65 * s, chimney.x, chimney.y + .006, chimney.z);
  // Eight material batches plus the first-child body; materials are shared across all nine buildings.
  for (const kind of Object.keys(parts) as Array<keyof typeof mats>) {
    if (!parts[kind].length) continue;
    const geometry = mergeGeometries(parts[kind])!;
    parts[kind].forEach(part => part.dispose());
    const mesh = new THREE.Mesh(geometry, mats[kind]);
    mesh.name = 'fortress-' + kind;
    // Roofs overhang overhead; all stonework, openings and joinery stay close to the footprint.
    mesh.userData.facade = kind !== 'slate' && kind !== 'iron';
    mesh.castShadow = true; mesh.receiveShadow = true; root.add(mesh);
  }
  return { root, chimney };
}
