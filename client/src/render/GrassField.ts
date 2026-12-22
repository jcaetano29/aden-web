import * as THREE from 'three';
import { getZone, obstaclesForMap, WORLD_OBJECTS, WILDERNESS_CAMPS, VEIL_POOLS } from '@aden/shared';
import { NOISE_GLSL, worldUniforms } from './worldShading.js';
import { TERRAIN_FINISH } from './textures.js';

export interface PathStrip { x0: number; z0: number; x1: number; z1: number; width: number }
interface GrassLook { root: number; tip: number; height: number }
const LOOKS: Record<string, GrassLook> = {
  pueblo: { root: 0x35491a, tip: 0x93a64a, height: .85 },
  bosque: { root: 0x2a4018, tip: 0x7e9a42, height: 1.15 },
  ruinas: { root: 0x4a4530, tip: 0xa99a68, height: 1 },
  marismas: { root: 0x243c28, tip: 0x7f9c62, height: 1.3 },
  monasterio: { root: 0x364420, tip: 0x92a058, height: .7 },
};
const AREA = 76, COUNT = 26000, MASK = 512;

function bladeTuft(): THREE.BufferGeometry {
  const vertices: number[] = [], index: number[] = [];
  for (let blade = 0; blade < 4; blade++) {
    const angle = blade * 2.39996 + .4, c = Math.cos(angle), s = Math.sin(angle);
    const height = .36 + (blade * 7 % 4) * .07, lean = .1 + blade * .035, ox = c * .09, oz = s * .09, base = vertices.length / 3;
    for (const [t, w] of [[0, .046], [.55, .036]] as const) for (const side of [-1, 1])
      vertices.push(ox + c * lean * t * t - s * w * side, height * t, oz + s * lean * t * t + c * w * side);
    vertices.push(ox + c * lean, height, oz + s * lean);
    index.push(base, base + 1, base + 2, base + 2, base + 1, base + 3, base + 2, base + 3, base + 4);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(vertices.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  geometry.setIndex(index);
  return geometry;
}

class GrassMaterial extends THREE.MeshStandardMaterial {
  readonly shared = {
    adenMask: { value: null as THREE.Texture | null },
    adenBounds: { value: new THREE.Vector4() },
    adenGrass: { value: new THREE.Vector2(.5, 1) },
    adenRoot: { value: new THREE.Color() }, adenTip: { value: new THREE.Color() },
  };
  override customProgramCacheKey(): string { return 'aden-grass-v1'; }
  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    Object.assign(shader.uniforms, this.shared, worldUniforms);
    shader.vertexShader = `attribute vec4 grassSeed;
      uniform float adenTime; uniform vec2 adenFocus; uniform sampler2D adenMask; uniform vec4 adenBounds; uniform vec2 adenGrass;
      varying vec3 vGrass; varying vec2 vGrassAt;
      ${NOISE_GLSL}
    ` + shader.vertexShader.replace('#include <begin_vertex>', `
      /* El campo se envuelve alrededor del jugador: las matas no se mueven, se reciclan. */
      vec2 center = adenFocus + vec2(0., -13.);
      vec2 at = grassSeed.xy * ${AREA.toFixed(1)};
      at += ${AREA.toFixed(1)} * floor((center - at) / ${AREA.toFixed(1)} + .5);
      float allow = texture2D(adenMask, (at - adenBounds.xy) / adenBounds.zw).r;
      float cover = adenGrassCover(at, adenGrass.x) * allow;
      float edge = 1. - smoothstep(.27, .49, max(abs(at.x - center.x), abs(at.y - center.y)) / ${AREA.toFixed(1)});
      float size = smoothstep(.35, .75, cover) * edge * (.62 + grassSeed.z * .75) * adenGrass.y;
      float yaw = grassSeed.w * 6.2832, cy = cos(yaw), sy = sin(yaw);
      vec3 blade = position * size;
      blade.xz = mat2(cy, -sy, sy, cy) * blade.xz;
      float bend = position.y * position.y * size;
      float gust = adenNoise(at * .12 - vec2(adenTime * .9, adenTime * .35));
      blade.xz += vec2(.9, .35) * (gust - .25 + .18 * sin(adenTime * 3.2 + at.x * 1.7 + at.y)) * bend * 1.6;
      vec2 away = at - adenFocus; float near = length(away);
      float press = 1. - smoothstep(.35, 1.25, near);
      blade.xz += away / max(near, .05) * press * bend * 2.4; blade.y *= 1. - press * .55;
      vec3 transformed = vec3(at.x + blade.x, blade.y, at.y + blade.z);
      vGrass = vec3(position.y / .57, grassSeed.z, adenNoise(at * .22)); vGrassAt = at;
    `);
    shader.fragmentShader = `uniform vec3 adenRoot; uniform vec3 adenTip; uniform float adenTime; uniform float adenClouds;
      varying vec3 vGrass; varying vec2 vGrassAt;
      ${NOISE_GLSL}
    ` + shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec3 grassTip = mix(adenTip, adenTip * vec3(1.35, 1.12, .7), smoothstep(.45, .85, vGrass.z));
        diffuseColor.rgb = mix(adenRoot, grassTip, smoothstep(0., 1., vGrass.x)) * (.8 + vGrass.y * .4) * adenCloudShade(vGrassAt, adenTime, adenClouds);`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
  }
}

/** Alfombra de pasto continua: un solo draw call que acompaña al jugador. */
export class GrassField {
  private readonly mesh: THREE.InstancedMesh | THREE.Mesh;
  private readonly geometry = new THREE.InstancedBufferGeometry();
  private readonly material = new GrassMaterial({ roughness: .95, side: THREE.DoubleSide, envMapIntensity: .35 });
  private readonly masks = new Map<string, THREE.DataTexture>();
  private mapId = '';

  constructor(scene: THREE.Scene, private readonly townPaths: readonly PathStrip[], private readonly plaza: ReadonlyArray<readonly [number, number]>) {
    const tuft = bladeTuft();
    this.geometry.index = tuft.index;
    this.geometry.setAttribute('position', tuft.getAttribute('position'));
    this.geometry.setAttribute('normal', tuft.getAttribute('normal'));
    const seeds = new Float32Array(COUNT * 4);
    // Sucesión R2: reparto parejo aunque la calidad recorte la cantidad.
    for (let i = 0; i < COUNT; i++) {
      seeds[i * 4] = (i * .7548776662) % 1; seeds[i * 4 + 1] = (i * .5698402910) % 1;
      seeds[i * 4 + 2] = (i * .6180339887) % 1; seeds[i * 4 + 3] = (i * .3819660113 * 7) % 1;
    }
    this.geometry.setAttribute('grassSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    this.geometry.instanceCount = COUNT;
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.name = 'grass-field'; this.mesh.frustumCulled = false; this.mesh.visible = false;
    this.mesh.receiveShadow = true; this.mesh.userData.noCastShadow = true;
    this.mesh.raycast = () => {};
    scene.add(this.mesh);
  }

  update(mapId: string, density: number): void {
    this.geometry.instanceCount = Math.round(COUNT * density);
    if (mapId === this.mapId) return;
    this.mapId = mapId;
    const look = LOOKS[mapId];
    this.mesh.visible = !!look;
    if (!look) return;
    const { bounds } = getZone(mapId), shared = this.material.shared;
    shared.adenBounds.value.set(bounds.minX, bounds.minZ, bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ);
    shared.adenGrass.value.set(TERRAIN_FINISH[mapId]?.cover ?? .5, look.height);
    shared.adenRoot.value.setHex(look.root); shared.adenTip.value.setHex(look.tip);
    let mask = this.masks.get(mapId);
    if (!mask) { mask = this.paintMask(mapId); this.masks.set(mapId, mask); }
    shared.adenMask.value = mask;
  }

  /** Dónde NO crece pasto: caminos, plaza, construcciones, agua y objetos. */
  private paintMask(mapId: string): THREE.DataTexture {
    const zone = getZone(mapId), { minX, minZ, maxX, maxZ } = zone.bounds, w = maxX - minX, d = maxZ - minZ;
    const data = new Uint8Array(MASK * MASK).fill(255);
    const clear = (cx: number, cz: number, width: number, depth: number, rotation = 0) => {
      const reach = Math.hypot(width, depth) / 2, c = Math.cos(rotation), s = Math.sin(rotation);
      const i0 = Math.max(0, Math.floor((cx - reach - minX) / w * MASK)), i1 = Math.min(MASK - 1, Math.ceil((cx + reach - minX) / w * MASK));
      const j0 = Math.max(0, Math.floor((cz - reach - minZ) / d * MASK)), j1 = Math.min(MASK - 1, Math.ceil((cz + reach - minZ) / d * MASK));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const dx = minX + (i + .5) / MASK * w - cx, dz = minZ + (j + .5) / MASK * d - cz;
        if (Math.abs(dx * c - dz * s) <= width / 2 && Math.abs(dx * s + dz * c) <= depth / 2) data[j * MASK + i] = 0;
      }
    };
    for (const o of obstaclesForMap(mapId)) clear(o.x, o.z, o.width + .5, o.depth + .5, o.rotation);
    for (const o of WORLD_OBJECTS) if (o.mapId === mapId) clear(o.x, o.z, 2.4, 2.4);
    if (mapId === 'pueblo') {
      for (const p of this.townPaths) clear((p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2, p.width - .5, Math.hypot(p.x1 - p.x0, p.z1 - p.z0) - .4, Math.atan2(p.x1 - p.x0, p.z1 - p.z0));
      for (let j = 0; j < MASK; j++) for (let i = 0; i < MASK; i++) {
        const x = minX + (i + .5) / MASK * w, z = minZ + (j + .5) / MASK * d;
        if (Math.abs(x) > 17 || Math.abs(z) > 18) continue;
        let inside = false;
        for (let a = 0, b = this.plaza.length - 1; a < this.plaza.length; b = a++) {
          const [xa, za] = this.plaza[a], [xb, zb] = this.plaza[b];
          if (za > z !== zb > z && x < (xb - xa) * (z - za) / (zb - za) + xa) inside = !inside;
        }
        if (inside) data[j * MASK + i] = 0;
      }
    } else if (mapId === 'monasterio') {
      clear(zone.center.x, zone.center.z, 9, 102); clear(1200, 460, 65, 9); clear(1180, 434, 36, 7); clear(1200, 401, 36, 23);
    } else {
      const { x, z } = zone.center;
      clear(x, z, 4.6, 244); clear(x, z, 244, 3);
      for (const camp of WILDERNESS_CAMPS) if (camp.mapId === mapId) clear((camp.centerX + x) / 2, camp.centerZ, Math.abs(camp.centerX - x), 2.2);
      if (mapId === 'marismas') for (const p of VEIL_POOLS) clear(p.x, p.z, p.width - 2, p.depth - 2);
      if (mapId === 'ruinas') clear(0, 300, 30, 20);
    }
    const mask = new THREE.DataTexture(data, MASK, MASK, THREE.RedFormat);
    mask.magFilter = mask.minFilter = THREE.LinearFilter; mask.needsUpdate = true;
    return mask;
  }
}
