import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { StoneMaterial } from './StoneMaterial.js';

/**
 * Agrupado de mallas: el costo de una escena está en la cantidad de llamadas de
 * dibujo, no en los triángulos. El color de cada pieza pasa a los vértices y la
 * repetición de la textura a las UV, así piezas distintas comparten material.
 */

const plainTextures = new Map<string, THREE.Texture>();
function untiled(texture: THREE.Texture | null): THREE.Texture | null {
  if (!texture || (texture.repeat.x === 1 && texture.repeat.y === 1)) return texture;
  const key = `${texture.source.uuid}:${texture.colorSpace}`;
  let plain = plainTextures.get(key);
  if (!plain) { plain = texture.clone(); plain.repeat.set(1, 1); plain.needsUpdate = true; plainTextures.set(key, plain); }
  return plain;
}
const source = (texture: THREE.Texture | null) => texture ? `${texture.source.uuid}${texture.colorSpace}` : '-';

/** Las clases con shader propio que dependen de la posición local no se tocan. */
function batchable(material: THREE.Material | THREE.Material[]): material is THREE.MeshStandardMaterial {
  if (Array.isArray(material) || material.transparent || material.alphaTest > 0 || !material.visible) return false;
  if (material.constructor !== THREE.MeshStandardMaterial && !(material instanceof StoneMaterial)) return false;
  const m = material as THREE.MeshStandardMaterial;
  if (m.normalMap || m.emissiveMap || m.aoMap || m.alphaMap || m.displacementMap || m.lightMap) return false;
  // Algunos héroes ajustan el shader por instancia (iris, marcas).
  if (Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile')) return false;
  const maps = [m.map, m.bumpMap, m.roughnessMap, m.metalnessMap].filter(Boolean) as THREE.Texture[];
  return maps.every(t => t.rotation === 0 && t.offset.x === 0 && t.offset.y === 0 && t.repeat.equals(maps[0].repeat));
}

function finishKey(m: THREE.MeshStandardMaterial): string {
  return [m.type, m instanceof StoneMaterial ? JSON.stringify(m.userData.stone) : '', source(m.map), source(m.bumpMap), source(m.roughnessMap), source(m.metalnessMap),
    m.roughness, m.metalness, m.bumpScale, m.side, m.flatShading, m.emissive.getHex() && m.emissiveIntensity ? `${m.emissive.getHex()}*${m.emissiveIntensity}` : 0, m.envMapIntensity].join('|');
}

function sharedMaterial(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const material = m.clone() as THREE.MeshStandardMaterial;
  material.color.set(0xffffff); material.vertexColors = true;
  material.map = untiled(m.map); material.bumpMap = untiled(m.bumpMap);
  material.roughnessMap = untiled(m.roughnessMap); material.metalnessMap = untiled(m.metalnessMap);
  if (m instanceof StoneMaterial) material.defines = { ...material.defines, ADEN_STONE_BAKED: '' };
  return material;
}

/** Copia con posición transformada, color en vértices, UV repetidas e índice. */
function bake(mesh: THREE.Mesh, material: THREE.MeshStandardMaterial, matrix: THREE.Matrix4): THREE.BufferGeometry {
  const from = mesh.geometry, position = from.getAttribute('position'), count = position.count;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(floats(position, 3), 3));
  if (from.getAttribute('normal')) geometry.setAttribute('normal', new THREE.BufferAttribute(floats(from.getAttribute('normal'), 3), 3));
  const index = from.index ? Array.from(from.index.array) : Array.from({ length: count }, (_, i) => i);
  // Una escala espejada invierte las caras.
  if (matrix.determinant() < 0) for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
  geometry.setIndex(index);
  if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
  if (material instanceof StoneMaterial) {
    // El triplanar necesita los ejes propios de cada pieza, no los del mundo.
    const e = matrix.elements, sx = Math.hypot(e[0], e[1], e[2]), sy = Math.hypot(e[4], e[5], e[6]), sz = Math.hypot(e[8], e[9], e[10]);
    const at = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      at[i * 3] = position.getX(i) * sx + e[12]; at[i * 3 + 1] = position.getY(i) * sy + e[13]; at[i * 3 + 2] = position.getZ(i) * sz + e[14];
    }
    geometry.setAttribute('stoneAt', new THREE.BufferAttribute(at, 3));
    geometry.setAttribute('stoneNormal', geometry.getAttribute('normal').clone());
  }
  const uv = from.getAttribute('uv'), uvs = uv ? floats(uv, 2) : new Float32Array(count * 2);
  const repeat = (material.map ?? material.bumpMap ?? material.roughnessMap)?.repeat;
  if (repeat) for (let i = 0; i < count; i++) { uvs[i * 2] *= repeat.x; uvs[i * 2 + 1] *= repeat.y; }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  const colors = new Float32Array(count * 3), own = material.vertexColors ? from.getAttribute('color') : undefined, { r, g, b } = material.color;
  for (let i = 0; i < count; i++) {
    colors[i * 3] = r * (own ? own.getX(i) : 1); colors[i * 3 + 1] = g * (own ? own.getY(i) : 1); colors[i * 3 + 2] = b * (own ? own.getZ(i) : 1);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry.applyMatrix4(matrix);
}
/** Lee también atributos intercalados o normalizados de los GLB. */
function floats(attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, size: 2 | 3): Float32Array {
  const out = new Float32Array(attribute.count * size);
  for (let i = 0; i < attribute.count; i++) {
    out[i * size] = attribute.getX(i); out[i * size + 1] = attribute.getY(i);
    if (size === 3) out[i * size + 2] = attribute.getZ(i);
  }
  return out;
}
function join(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = parts.length === 1 ? parts[0] : mergeGeometries(parts)!;
  if (parts.length > 1) parts.forEach(part => part.dispose());
  return merged;
}

// ── Escenografía quieta ─────────────────────────────────────────────────────

export interface StaticEntry { object: THREE.Object3D; mapId: string }
const CELL = 44;

/**
 * Fusiona las mallas inmóviles por mapa, sector y acabado, y convierte en
 * instancias las repetidas de geometría pesada. Devuelve los objetos nuevos.
 */
export function batchStatic(scene: THREE.Scene, entries: readonly StaticEntry[], skip: ReadonlySet<THREE.Object3D>): StaticEntry[] {
  scene.updateMatrixWorld(true);
  type Item = { mesh: THREE.Mesh; mapId: string };
  const meshes: Item[] = [];
  const visit = (object: THREE.Object3D, mapId: string) => {
    if (skip.has(object) || !object.visible) return;
    if (object instanceof THREE.Mesh && !(object instanceof THREE.InstancedMesh) && !(object instanceof THREE.SkinnedMesh)
      && !(object.geometry instanceof THREE.InstancedBufferGeometry) && !Array.isArray(object.material)) meshes.push({ mesh: object, mapId });
    for (const child of object.children) visit(child, mapId);
  };
  for (const { object, mapId } of entries) visit(object, mapId);

  const created: StaticEntry[] = [], removed = new Set<THREE.Mesh>();
  const add = (mesh: THREE.Mesh, like: THREE.Mesh, mapId: string, name: string) => {
    mesh.name = `${mapId}-${name}`; mesh.castShadow = like.castShadow; mesh.receiveShadow = like.receiveShadow;
    mesh.renderOrder = like.renderOrder; mesh.matrixAutoUpdate = false; mesh.raycast = () => {};
    scene.add(mesh); created.push({ object: mesh, mapId });
  };
  const flags = (m: THREE.Mesh) => `${m.castShadow}${m.receiveShadow}${m.renderOrder}`;

  const twins = new Map<string, Item[]>();
  for (const item of meshes) {
    const material = item.mesh.material as THREE.Material, leafy = material.alphaTest > 0;
    if (material.transparent || (!leafy && item.mesh.geometry.getAttribute('position').count < 400)) continue;
    const key = `${item.mapId}|${item.mesh.geometry.uuid}|${material.uuid}|${flags(item.mesh)}`;
    twins.set(key, [...(twins.get(key) ?? []), item]);
  }
  for (const group of twins.values()) {
    if (group.length < 3) continue;
    const { mesh: like, mapId } = group[0], batch = new THREE.InstancedMesh(like.geometry, like.material, group.length);
    group.forEach(({ mesh }, i) => { batch.setMatrixAt(i, mesh.matrixWorld); removed.add(mesh); });
    batch.instanceMatrix.needsUpdate = true; batch.computeBoundingSphere();
    add(batch, like, mapId, 'instances');
  }

  const groups = new Map<string, Item[]>(), at = new THREE.Vector3();
  for (const item of meshes) {
    if (removed.has(item.mesh) || !batchable(item.mesh.material)) continue;
    at.setFromMatrixPosition(item.mesh.matrixWorld);
    const key = `${item.mapId}|${Math.floor(at.x / CELL)}|${Math.floor(at.z / CELL)}|${flags(item.mesh)}|${finishKey(item.mesh.material)}`;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const { mesh: like, mapId } = group[0];
    const geometry = join(group.map(({ mesh }) => { removed.add(mesh); return bake(mesh, mesh.material as THREE.MeshStandardMaterial, mesh.matrixWorld); }));
    geometry.computeBoundingSphere();
    add(new THREE.Mesh(geometry, sharedMaterial(like.material as THREE.MeshStandardMaterial)), like, mapId, 'batch');
  }
  for (const mesh of removed) {
    // Conserva los hijos vivos (humo, agua) colgando del mismo lugar.
    for (const child of [...mesh.children]) if (!(child instanceof THREE.Mesh && removed.has(child))) mesh.parent?.attach(child);
    mesh.removeFromParent();
  }
  // Nada de esto se mueve: no recalcular miles de matrices por frame.
  for (const { object } of [...entries, ...created]) {
    let alive = false;
    object.traverse(child => { if (skip.has(child)) alive = true; });
    if (alive || skip.has(object)) continue;
    object.updateMatrixWorld(true); object.matrixWorldAutoUpdate = false;
  }
  return created;
}

// ── Personajes ──────────────────────────────────────────────────────────────

interface RigBatch { parts: { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }[]; bones: string[]; inverses: THREE.Matrix4[]; height: number }
export type RigCache = Map<string, RigBatch>;

function owner(object: THREE.Object3D): THREE.Bone | undefined {
  for (let o = object.parent; o; o = o.parent) if (o instanceof THREE.Bone) return o;
  return undefined;
}

/**
 * Funde las piezas rígidas que cuelgan de los huesos en una malla con esqueleto
 * por acabado: un aldeano pasa de ~32 dibujos a ~6 y se anima igual. Con `cache`,
 * los personajes del mismo modelo comparten geometría.
 */
export function batchRig(root: THREE.Object3D, cache?: RigCache, key = ''): THREE.SkinnedMesh[] {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const pieces: { mesh: THREE.Mesh; bone: THREE.Bone }[] = [], hidden: THREE.Mesh[] = [];
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh) || object instanceof THREE.SkinnedMesh || object.children.length) return;
    const bone = owner(object);
    if (!bone) return;
    if (!object.visible) hidden.push(object);
    else if (batchable(object.material)) pieces.push({ mesh: object, bone });
  });
  if (pieces.length < 2) return [];
  let batch = cache?.get(key);
  if (!batch) {
    const bones: THREE.Bone[] = [], groups = new Map<string, typeof pieces>();
    for (const piece of pieces) {
      if (!bones.includes(piece.bone)) bones.push(piece.bone);
      const finish = finishKey(piece.mesh.material as THREE.MeshStandardMaterial);
      groups.set(finish, [...(groups.get(finish) ?? []), piece]);
    }
    const parts = [...groups.values()].map(group => ({
      material: sharedMaterial(group[0].mesh.material as THREE.MeshStandardMaterial),
      geometry: join(group.map(({ mesh, bone }) => {
        const geometry = bake(mesh, mesh.material as THREE.MeshStandardMaterial, toRoot.clone().multiply(mesh.matrixWorld));
        const count = geometry.getAttribute('position').count, index = new Uint16Array(count * 4), weight = new Float32Array(count * 4);
        for (let i = 0; i < count; i++) { index[i * 4] = bones.indexOf(bone); weight[i * 4] = 1; }
        geometry.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4)); geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
        return geometry;
      })),
    }));
    batch = { parts, bones: bones.map(bone => bone.name), inverses: bones.map(bone => toRoot.clone().multiply(bone.matrixWorld).invert()),
      height: Number(root.userData.visualHeight) || 2.5 };
    cache?.set(key, batch);
  }
  const bones = batch.bones.map(name => root.getObjectByName(name) as THREE.Bone);
  if (bones.some(bone => !bone)) return [];
  const skeleton = new THREE.Skeleton(bones, batch.inverses.map(matrix => matrix.clone()));
  const result = batch.parts.map(({ geometry, material }) => {
    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.name = `rig_${material.name || 'plain'}`; mesh.castShadow = true;
    mesh.bind(skeleton, new THREE.Matrix4());
    // Esfera fija holgada: evita recorrer los vértices para recortar por cámara.
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, batch!.height / 2, 0), batch!.height);
    root.add(mesh);
    return mesh;
  });
  for (const { mesh } of pieces) mesh.removeFromParent();
  for (const mesh of hidden) mesh.removeFromParent();
  return result;
}

/** Une por acabado las mallas simples que cuelgan directamente de `parent`. */
export function batchChildren(parent: THREE.Object3D, keep: readonly THREE.Object3D[] = []): THREE.Mesh[] {
  const groups = new Map<string, THREE.Mesh[]>();
  for (const child of parent.children) {
    if (!(child instanceof THREE.Mesh) || keep.includes(child) || child.children.length || !batchable(child.material)) continue;
    const key = finishKey(child.material);
    groups.set(key, [...(groups.get(key) ?? []), child]);
  }
  const created: THREE.Mesh[] = [];
  for (const meshes of groups.values()) {
    if (meshes.length < 2) continue;
    const parts = meshes.map(mesh => { mesh.updateMatrix(); return bake(mesh, mesh.material as THREE.MeshStandardMaterial, mesh.matrix); });
    const merged = new THREE.Mesh(join(parts), sharedMaterial(meshes[0].material as THREE.MeshStandardMaterial));
    merged.name = meshes[0].name; merged.castShadow = meshes[0].castShadow; merged.receiveShadow = meshes[0].receiveShadow;
    meshes.forEach(mesh => { mesh.removeFromParent(); mesh.geometry.dispose(); });
    parent.add(merged); created.push(merged);
  }
  return created;
}
