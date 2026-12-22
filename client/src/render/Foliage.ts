import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { worldUniforms } from './worldShading.js';

/** Vegetación hecha con tarjetas recortadas: siluetas irregulares y luz de copa. */

function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function cutout(paint: (ctx: CanvasRenderingContext2D, rng: () => number, size: number) => void, seed: number): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const size = 256, cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d')!;
  paint(ctx, seeded(seed), size);
  // Extender el color debajo del recorte evita el halo negro en los mipmaps.
  const image = ctx.getImageData(0, 0, size, size), data = image.data;
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 200) { r += data[i]; g += data[i + 1]; b += data[i + 2]; n++; }
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] < 8) { data[i] = r / n; data[i + 1] = g / n; data[i + 2] = b / n; data[i + 3] = 1; }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(cv);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function paintLeaves(ctx: CanvasRenderingContext2D, rng: () => number, size: number): void {
  for (let i = 0; i < 120; i++) {
    const angle = rng() * Math.PI * 2, radius = Math.sqrt(rng()) * size * .4;
    const depth = i / 120, length = size * (.075 + rng() * .05);
    ctx.save();
    ctx.translate(size / 2 + Math.cos(angle) * radius, size / 2 + Math.sin(angle) * radius);
    ctx.rotate(angle + (rng() - .5) * 1.8);
    const light = 34 + depth * 34 + rng() * 14;
    ctx.fillStyle = `hsl(${74 + rng() * 26}, ${34 + rng() * 14}%, ${light}%)`;
    ctx.beginPath(); ctx.moveTo(-length, 0);
    ctx.quadraticCurveTo(0, -length * .62, length, 0); ctx.quadraticCurveTo(0, length * .62, -length, 0); ctx.fill();
    ctx.strokeStyle = `hsla(72, 30%, ${light + 14}%, .7)`; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-length, 0); ctx.lineTo(length * .8, 0); ctx.stroke();
    ctx.restore();
  }
}

function paintNeedles(ctx: CanvasRenderingContext2D, rng: () => number, size: number): void {
  // Rama que nace arriba (v=1) y cae hacia abajo, con ramitas a los lados.
  ctx.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const t = i / 26, y = t * size * .94, reach = size * .47 * Math.sin(Math.min(1, t * 1.5 + .22) * Math.PI * .62) * (1 - Math.max(0, t - .62) * 1.9);
    for (const side of [-1, 1]) {
      const x1 = size / 2 + side * reach * (.8 + rng() * .3), y1 = y + reach * .5;
      for (let k = 0; k < 15; k++) {
        const u = k / 14, px = size / 2 + (x1 - size / 2) * u, py = y + (y1 - y) * u, l = size * .055;
        ctx.strokeStyle = `hsl(${96 + rng() * 30}, ${20 + rng() * 12}%, ${22 + t * 16 + u * 20 + rng() * 10}%)`;
        ctx.lineWidth = 2.1;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + side * l * .7, py + l * (.5 + rng() * .6)); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + side * l * .9, py - l * .25); ctx.stroke();
      }
    }
  }
}

/** Hoja con viento en el shader; las normales apuntan hacia afuera de la copa. */
class LeafMaterial extends THREE.MeshStandardMaterial {
  override customProgramCacheKey(): string { return 'aden-leaf-v1'; }
  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    shader.uniforms.adenTime = worldUniforms.adenTime;
    shader.vertexShader = 'uniform float adenTime;\nvarying float adenTone;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      mat4 adenLeafMatrix = modelMatrix;
      #ifdef USE_INSTANCING
        adenLeafMatrix = modelMatrix * instanceMatrix;
      #endif
      vec3 adenRoot = adenLeafMatrix[3].xyz;
      adenTone = fract(sin(dot(adenRoot.xz, vec2(12.9898, 78.233))) * 43758.5453);
      float adenGust = sin(adenTime * 1.3 + adenRoot.x * .16 + adenRoot.z * .11) * .6 + .4;
      transformed.x += sin(adenTime * 2.6 + position.y * 3. + position.z * 4. + adenRoot.x) * .035 * adenGust;
      transformed.y += sin(adenTime * 3.1 + position.x * 5. + adenRoot.z) * .025 * adenGust;
    `);
    shader.fragmentShader = 'varying float adenTone;\n' + shader.fragmentShader
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= mix(vec3(.72, .86, .80), vec3(1.2, 1.02, .74), adenTone);`)
      // Transluce apenas cuando la luz viene del otro lado.
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * .05;');
  }
}

let leafMap: THREE.Texture | null | undefined, needleMap: THREE.Texture | null | undefined;
export function leafMat(color: number): THREE.MeshStandardMaterial {
  if (leafMap === undefined) leafMap = cutout(paintLeaves, 91);
  return new LeafMaterial({ color, map: leafMap, alphaTest: .42, side: THREE.DoubleSide, roughness: .86, vertexColors: true, envMapIntensity: .5 });
}
export function needleMat(color: number): THREE.MeshStandardMaterial {
  if (needleMap === undefined) needleMap = cutout(paintNeedles, 37);
  return new LeafMaterial({ color, map: needleMap, alphaTest: .4, side: THREE.DoubleSide, roughness: .9, vertexColors: true, envMapIntensity: .5 });
}

function card(width: number, height: number, matrix: THREE.Matrix4, center: THREE.Vector3, shade: (p: THREE.Vector3) => number): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(width, height).applyMatrix4(matrix);
  const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal');
  const colors = new Float32Array(position.count * 3), p = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    n.copy(p).sub(center).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
    colors.fill(shade(p), i * 3, i * 3 + 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

const crownCache = new Map<number, THREE.BufferGeometry>();
/** Copa de radio 1 formada por ramilletes orientados hacia afuera. */
export function crownGeometry(cards = 46): THREE.BufferGeometry {
  let geometry = crownCache.get(cards);
  if (geometry) return geometry;
  const rng = seeded(cards * 7919), parts: THREE.BufferGeometry[] = [];
  const at = new THREE.Vector3(), up = new THREE.Vector3(), look = new THREE.Matrix4(), center = new THREE.Vector3(0, -.25, 0);
  for (let i = 0; i < cards; i++) {
    const y = 1 - (i + .5) / cards * 1.72, ring = Math.sqrt(Math.max(0, 1 - y * y)), angle = i * 2.39996;
    at.set(Math.cos(angle) * ring, y, Math.sin(angle) * ring);
    up.set(rng() - .5, rng() - .5, rng() - .5).normalize();
    const facing = at.clone().add(new THREE.Vector3(rng() - .5, rng() * .7, rng() - .5).multiplyScalar(1.1));
    look.lookAt(facing, new THREE.Vector3(), up).setPosition(at.multiplyScalar(.62 + rng() * .18));
    const size = .95 + rng() * .35;
    parts.push(card(size, size, look, center, p => .42 + .62 * THREE.MathUtils.smoothstep(p.y + p.length() * .35, -.7, 1.1)));
  }
  geometry = mergeGeometries(parts)!;
  parts.forEach(part => part.dispose());
  crownCache.set(cards, geometry);
  return geometry;
}

let pine: THREE.BufferGeometry | undefined;
/** Conífera de ~5.4 de alto: pisos de ramas caídas que se afinan hacia la punta. */
export function pineGeometry(): THREE.BufferGeometry {
  if (pine) return pine;
  const rng = seeded(1207), parts: THREE.BufferGeometry[] = [], tiers = 8;
  for (let tier = 0; tier < tiers; tier++) {
    const t = tier / (tiers - 1), y = 1.35 + t * 3.75, radius = 1.75 * (1 - t) ** .85 + .22, count = Math.round(9 - t * 4);
    for (let i = 0; i < count; i++) {
      const angle = (i + rng() * .5 + tier * .37) / count * Math.PI * 2;
      const width = radius * .95 + .22, length = radius * 1.25 + .2;
      // La tarjeta cuelga desde el tronco: borde superior en el eje, punta afuera y abajo.
      const matrix = new THREE.Matrix4().makeRotationY(angle)
        .multiply(new THREE.Matrix4().makeTranslation(0, y + .16, 0))
        .multiply(new THREE.Matrix4().makeRotationX(-(1.05 - t * .5 + rng() * .16)))
        .multiply(new THREE.Matrix4().makeTranslation(0, -length / 2, 0));
      parts.push(card(width, length, matrix, new THREE.Vector3(0, y - 1.1, 0),
        p => .38 + .66 * THREE.MathUtils.clamp(Math.hypot(p.x, p.z) / (radius * 1.1), 0, 1)));
    }
  }
  pine = mergeGeometries(parts)!;
  parts.forEach(part => part.dispose());
  return pine;
}

/** Tronco con raíces abiertas y leve torcedura. Altura 1, radio de base ≤ `base`. */
export function trunkGeometry(top: number, base: number, height = 1): THREE.BufferGeometry {
  const geometry = new THREE.CylinderGeometry(top, base * .62, height, 9, 6);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const t = position.getY(i) / height + .5, angle = Math.atan2(position.getZ(i), position.getX(i));
    const flare = 1 + .52 * (1 - THREE.MathUtils.smoothstep(t, 0, .2)) * (.72 + .28 * Math.sin(angle * 5));
    const bend = Math.sin(t * 3.4) * top * .55;
    position.setX(i, position.getX(i) * flare + bend * t); position.setZ(i, position.getZ(i) * flare);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Árbol muerto ramificado, de altura 1 y copa de radio ~0.45. */
export function deadTreeGeometry(seed = 5): THREE.BufferGeometry {
  const rng = seeded(seed * 1013), parts: THREE.BufferGeometry[] = [];
  const grow = (from: THREE.Vector3, direction: THREE.Vector3, length: number, radius: number, depth: number) => {
    const to = from.clone().addScaledVector(direction, length);
    const limb = new THREE.CylinderGeometry(radius * .58, radius, length, depth ? 5 : 7);
    limb.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction));
    limb.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
    parts.push(limb);
    if (depth >= 3) return;
    const forks = depth === 0 ? 4 : 2;
    for (let i = 0; i < forks; i++) {
      const start = from.clone().addScaledVector(direction, length * (depth === 0 ? .5 + i * .16 : .62 + i * .36));
      const turn = rng() * Math.PI * 2, bend = .55 + rng() * .5;
      const next = direction.clone().add(new THREE.Vector3(Math.cos(turn) * bend, .1 + rng() * .25, Math.sin(turn) * bend)).normalize();
      grow(start, next, length * (.42 + rng() * .16), radius * .5, depth + 1);
    }
  };
  grow(new THREE.Vector3(), new THREE.Vector3(.06, 1, .03).normalize(), .62, .052, 0);
  const merged = mergeGeometries(parts)!;
  parts.forEach(part => part.dispose());
  return merged;
}

/** Roca erosionada: facetas grandes, base plana y normales duras. */
export function boulderGeometry(seed = 3, detail = 2): THREE.BufferGeometry {
  const rng = seeded(seed * 7717);
  const planes = Array.from({ length: 11 }, () => {
    const v = new THREE.Vector3(rng() * 2 - 1, rng() * 1.6 - .5, rng() * 2 - 1).normalize();
    return { v, d: .66 + rng() * .24 };
  });
  const geometry = new THREE.IcosahedronGeometry(1, detail + 1);
  const position = geometry.getAttribute('position'), p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    // Cortar la esfera con planos da caras quebradas, no ruido uniforme.
    for (const { v, d } of planes) { const over = p.dot(v) - d; if (over > 0) p.addScaledVector(v, -over); }
    p.multiplyScalar(1 + .035 * Math.sin(p.x * 9 + seed) * Math.sin(p.z * 8 + p.y * 7));
    position.setXYZ(i, p.x, p.y, p.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}
