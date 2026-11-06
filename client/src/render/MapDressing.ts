export { dressingLayout } from "@aden/shared";
import * as THREE from "three";
import { ZONES, WORLD_OBJECTS, STRUCTURE_BOXES, STRUCTURE_SIZE, dressingLayout, type Zone } from "@aden/shared";
import { woodMat, foliageMat, crackedStoneMat, stoneMat, clothMat, metalMat, texturedMaterial } from "./textures.js";


function instances(scene: THREE.Scene, name: string, geometry: THREE.BufferGeometry,
  material: THREE.Material, poses: Array<{x:number;y:number;z:number;sx:number;sy:number;sz:number;yaw:number}>, shadow=true) {
  if (!poses.length) { geometry.dispose(); return; }
  const mesh = new THREE.InstancedMesh(geometry,material,poses.length);
  const transform=new THREE.Object3D();
  poses.forEach((p,i)=>{
    transform.position.set(p.x,p.y,p.z);transform.rotation.set(0,p.yaw,0);transform.scale.set(p.sx,p.sy,p.sz);
    transform.updateMatrix();mesh.setMatrixAt(i,transform.matrix);
  });
  mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
  mesh.name=name;mesh.castShadow=shadow;mesh.receiveShadow=true;
  mesh.userData.dressing=true;mesh.userData.noCastShadow=!shadow;
  scene.add(mesh);
  return mesh;
}

/** Dense scenery uses batches per zone, not one draw call per decoration. */
export function addMapDressing(scene: THREE.Scene): void {
  for (const zone of ZONES) {
    if (zone.id === "cripta" || zone.id === 'monasterio') continue; // Authored chambers have a separate, clear layout.
    const layout=dressingLayout(zone);
    const forest=zone.id==="bosque" || zone.id==='marismas' || zone.safe;
    const burnt=zone.id==="yermo";
    const trees=layout.filter(p=>p.kind==="tree");
    const rocks=layout.filter(p=>p.kind==="rock");
    const shrubs=layout.filter(p=>p.kind==="shrub");
    const stone=crackedStoneMat(burnt?0x504b48:0x909186,[1,1]);
    instances(scene,`${zone.id}-grove-trunks`,new THREE.CylinderGeometry(forest||burnt?0.18:0.55,forest||burnt?0.34:STRUCTURE_SIZE.dressingColumnRadius,1,7),
      forest||burnt?woodMat(0x63513b,[1,3]):stone,
      trees.map(p=>({x:p.x,z:p.z,y:p.scale*2.5,sx:p.scale,sy:p.scale*5,sz:p.scale,yaw:p.yaw})));
    if (forest) {
      // Broad, layered crowns break up the original cone-only silhouettes.
      const crowns=trees.flatMap(p=>[0,1,2].map(layer=>({x:p.x+Math.sin(p.yaw+layer)*0.7,z:p.z+Math.cos(p.yaw+layer)*0.7,
        y:p.scale*(4+layer*1.2),sx:p.scale*(2.3-layer*0.3),sy:p.scale*1.7,sz:p.scale*(2-layer*0.25),yaw:p.yaw+layer})));
      instances(scene,`${zone.id}-tree-crowns`,new THREE.IcosahedronGeometry(1,1),foliageMat(0x768353,[2,2]),crowns);
    } else if (burnt) {
      instances(scene,`${zone.id}-charred-spikes`,new THREE.ConeGeometry(0.65,1,5),stone,
        trees.map(p=>({x:p.x+0.6,z:p.z,y:p.scale*1.8,sx:p.scale,sy:p.scale*3.6,sz:p.scale,yaw:p.yaw})));
    } else {
      instances(scene,`${zone.id}-broken-capitals`,new THREE.BoxGeometry(1.5,0.4,1.5),stone,
        trees.map(p=>({x:p.x,z:p.z,y:p.scale*5,sx:p.scale,sy:p.scale,sz:p.scale,yaw:p.yaw})));
    }
    instances(scene,`${zone.id}-rock-clusters`,new THREE.IcosahedronGeometry(1,1),stone,
      rocks.map(p=>({x:p.x,z:p.z,y:p.scale*0.35,sx:p.scale*1.3,sy:p.scale*0.7,sz:p.scale,yaw:p.yaw})),false);
    instances(scene,`${zone.id}-undergrowth`,forest?new THREE.IcosahedronGeometry(1,0):new THREE.DodecahedronGeometry(1,0),
      forest?foliageMat(0x8b8953):stone,
      shrubs.map(p=>({x:p.x,z:p.z,y:p.scale*0.25,sx:p.scale*0.8,sy:p.scale*(forest?0.55:0.28),sz:p.scale*0.7,yaw:p.yaw})),false);
    if (forest) groundCover(scene, zone, [...trees, ...shrubs]);
    if (!zone.safe) {
      trails(scene,zone);
      landmarks(scene,zone);
    }
  }
}

/** A few broad tapered blades read as grass at play distance, without alpha overdraw. */
function tuftGeometry(): THREE.BufferGeometry {
  const vertices: number[] = [];
  for (let blade = 0; blade < 5; blade++) {
    const angle = blade * 2.39996, width = .13;
    const x = Math.cos(angle), z = Math.sin(angle);
    vertices.push(-z * width, 0, x * width, z * width, 0, -x * width,
      x * .24, .36 + blade % 3 * .11, z * .24);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function groundCover(scene: THREE.Scene, zone: Zone, anchors: ReturnType<typeof dressingLayout>): void {
  type Pose = { x: number; y: number; z: number; sx: number; sy: number; sz: number; yaw: number };
  const tufts: Pose[] = [], flowers: Pose[] = [];
  const objects = WORLD_OBJECTS.filter(object => object.mapId === zone.id);
  for (let i = 0; i < anchors.length; i++) {
    const anchor = anchors[i];
    for (let j = 0; j < 6; j++) {
      const angle = anchor.yaw + j * 2.39996;
      const radius = .5 + (j % 3) * .45;
      const x = anchor.x + Math.cos(angle) * radius, z = anchor.z + Math.sin(angle) * radius;
      // Keep both crossing roads, arrivals and all interaction areas visibly open.
      if (Math.abs(x - zone.center.x) < 5 || Math.abs(z - zone.center.z) < 4.5 ||
        Math.hypot(x - zone.spawn.x, z - zone.spawn.z) < 9 ||
        x < zone.bounds.minX + 1 || x > zone.bounds.maxX - 1 ||
        z < zone.bounds.minZ + 1 || z > zone.bounds.maxZ - 1 ||
        objects.some(object => Math.hypot(x - object.x, z - object.z) < 4.5)) continue;
      const scale = .8 + ((i * 7 + j * 3) % 11) * .06;
      tufts.push({ x, y: .075, z, sx: scale, sy: scale, sz: scale, yaw: angle });
      if (i % 4 === 0 && j % 2 === 0)
        flowers.push({ x: x + .05, y: .42 * scale, z, sx: .16, sy: .1, sz: .16, yaw: angle });
    }
  }
  const grass = new THREE.MeshStandardMaterial({ color: 0x879b52, roughness: .95, side: THREE.DoubleSide });
  const batch = instances(scene, `${zone.id}-ground-tufts`, tuftGeometry(), grass, tufts, false);
  if (batch) {
    const color = new THREE.Color();
    for (let i = 0; i < tufts.length; i++) {
      color.setHSL(.19 + i % 5 * .012, .3, .65 + i % 3 * .09);
      batch.setColorAt(i, color);
    }
  }
  const blooms = instances(scene, `${zone.id}-wildflowers`, new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .85 }), flowers, false);
  if (blooms) {
    const color = new THREE.Color();
    const palette = [0xe8d7a0, 0xbca2cc, 0xd5cc70];
    for (let i = 0; i < flowers.length; i++) blooms.setColorAt(i, color.setHex(palette[i % palette.length]));
  }
}

function trails(scene: THREE.Scene, zone: Zone): void {
  const material=texturedMaterial(zone.id==="bosque"?"gravel":"cobble",{color:0xada18d,tint:zone.id==="bosque"?0x8d795c:0xffffff,repeat:[2,18],roughness:1,bumpScale:0.035});
  function feather(mat: THREE.MeshStandardMaterial, horizontal=false) {
    if(typeof document==='undefined')return;
    const cv=document.createElement('canvas');cv.width=cv.height=64;
    const ctx=cv.getContext('2d')!;
    const gradient=ctx.createLinearGradient(0,0,horizontal?0:64,horizontal?64:0);
    gradient.addColorStop(0,'black');gradient.addColorStop(0.2,'white');gradient.addColorStop(0.8,'white');gradient.addColorStop(1,'black');
    ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);
    mat.alphaMap=new THREE.CanvasTexture(cv);mat.transparent=true;mat.depthWrite=false;
  }
  feather(material);
  const northSouth=new THREE.Mesh(new THREE.PlaneGeometry(6,114),material);
  northSouth.rotation.x=-Math.PI/2;northSouth.position.set(zone.center.x,0.04,zone.center.z);
  northSouth.receiveShadow=true;northSouth.userData.ground=true;scene.add(northSouth);
  const crossMaterial=texturedMaterial("gravel",{color:0x8f8678,tint:zone.id==="bosque"?0x8d795c:0xffffff,repeat:[16,1],roughness:1,bumpScale:0.035});
  feather(crossMaterial,true);
  const eastWest=new THREE.Mesh(new THREE.PlaneGeometry(100,4),crossMaterial);
  eastWest.rotation.x=-Math.PI/2;eastWest.position.set(zone.center.x,0.065,zone.center.z);
  eastWest.receiveShadow=true;eastWest.userData.ground=true;scene.add(eastWest);
}

function landmarks(scene: THREE.Scene, zone: Zone): void {
  const stone=stoneMat(zone.id==="yermo"?0x615450:0x8b8890,[2,1]);
  const timber=woodMat(0x63503c,[2,1]);
  const cloth=clothMat(zone.id==="bosque"?0x65764a:zone.id==="trono"?0x812e39:0x58436e);
  const iron=metalMat(0x85837b);
  const materials={stone,timber,cloth,iron};
  for(const p of STRUCTURE_BOXES.filter(p=>p.mapId===zone.id)) {
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(p.width,p.height,p.depth),materials[p.material as keyof typeof materials]);
    mesh.position.set(p.x,p.y,p.z);mesh.rotation.y=p.rotation;
    if(p.solid)mesh.userData.structureId=p.id;
    mesh.name=zone.id+'-landmark';scene.add(mesh);
  }
}
