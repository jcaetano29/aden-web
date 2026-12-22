import * as THREE from 'three';
import { NOISE_GLSL, worldUniforms } from './worldShading.js';

export interface FireSource {
  mapId: string; x: number; y: number; z: number;
  /** Alto de la llama; 0 = sólo resplandor (faroles, lava, runas). */
  flame: number;
  /** Radio del halo. */
  halo: number;
  color: number;
  /** Candelas de la luz real y su alcance; 0 = decorativo. */
  power: number; range: number;
}

const POOL = 6;
export interface Flash { position: THREE.Vector3; color: THREE.Color; power: number; age: number; life: number }
const flashes: Flash[] = [];

/** Destello breve de una habilidad: ilumina de verdad el suelo y los personajes. */
export function flashLight(x: number, y: number, z: number, color: number, power = 60, life = .35): Flash {
  if (flashes.length > 8) flashes.shift();
  const flash: Flash = { position: new THREE.Vector3(x, y, z), color: new THREE.Color(color), power, age: 0, life };
  flashes.push(flash);
  return flash;
}

const sources: FireSource[] = [];
/**
 * Declara una fuente de luz. El objeto devuelto se puede mover, teñir o apagar
 * (`power = 0`) en cualquier momento; `removeLight` la da de baja.
 */
export function addLight(source: FireSource): FireSource { sources.push(source); return source; }
export function removeLight(source: FireSource): void {
  const index = sources.indexOf(source);
  if (index >= 0) sources.splice(index, 1);
}

/**
 * Todos los fuegos del mundo comparten seis luces reales que se asignan a las
 * fuentes más cercanas al jugador. La cantidad de luces nunca cambia, así que
 * viajar o lanzar habilidades no recompila shaders.
 */
export class WorldLights {
  private readonly sources: FireSource[] = [];
  private readonly meshes = new Map<string, THREE.Mesh>();
  private readonly pool: { light: THREE.PointLight; source: FireSource | null; level: number }[] = [];
  private readonly material: THREE.ShaderMaterial;
  private time = 0;

  constructor(private readonly scene: THREE.Scene) {
    for (let i = 0; i < POOL; i++) {
      const light = new THREE.PointLight(0xffffff, 0, 18, 1.8);
      light.name = 'world-light'; light.position.y = -50;
      scene.add(light);
      this.pool.push({ light, source: null, level: 0 });
    }
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { adenTime: worldUniforms.adenTime },
      vertexShader: `
        attribute vec4 fireAt; attribute vec4 fireLook; attribute float fireKind;
        uniform float adenTime;
        varying vec2 vUv; varying vec3 vColor; varying float vKind; varying float vSeed;
        void main() {
          vUv = uv; vColor = fireLook.rgb; vKind = fireKind; vSeed = fract(fireAt.x * .37 + fireAt.z * .73);
          vec4 center = viewMatrix * vec4(fireAt.xyz, 1.);
          if (fireKind > .5) {
            /* Llama: gira hacia la cámara pero se mantiene vertical. */
            vec3 up = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz + vec3(0., .35, 0.));
            center.xyz += vec3(position.x * fireAt.w * .78, 0., 0.) + up * (position.y + .42) * fireAt.w;
          } else {
            float flicker = .94 + .06 * sin(adenTime * 9. + vSeed * 40.) * sin(adenTime * 5.3 + vSeed * 17.);
            center.xyz += vec3(position.xy * fireAt.w * 2. * flicker, .35);
          }
          gl_Position = projectionMatrix * center;
        }`,
      fragmentShader: `
        uniform float adenTime; varying vec2 vUv; varying vec3 vColor; varying float vKind; varying float vSeed;
        ${NOISE_GLSL}
        void main() {
          vec2 q = vUv * 2. - 1.;
          if (vKind < .5) {
            float g = max(0., 1. - length(q));
            gl_FragColor = vec4(vColor * (g * g * g * .55 + pow(g, 9.) * .7), 1.);
            return;
          }
          float h = clamp(vUv.y, 0., 1.), t = adenTime * 1.7 + vSeed * 31.;
          float sway = (adenNoise(vec2(h * 2.6 - t * 1.4, vSeed * 9.)) - .5) * .7 * h;
          float lick = adenFbm(vec2(q.x * 2.4 + vSeed * 7., h * 2.1 - t * 1.9));
          float body = 1. - abs(q.x + sway) / mix(.62, .06, pow(h, .8));
          float shape = body + (lick - .5) * 1.5 * (h + .15) - h * .35;
          float flame = smoothstep(.02, .42, shape) * smoothstep(0., .09, h) * smoothstep(1., .72, h);
          float core = smoothstep(.45, 1.05, shape) * (1. - h * .75);
          vec3 color = mix(vColor * vec3(1., .5, .28), vColor * 1.25, smoothstep(.1, .6, shape));
          color = mix(color, mix(vColor, vec3(1., .93, .72), .72) * 1.9, core);
          gl_FragColor = vec4(color * flame * 1.55, 1.);
        }`,
    });
  }

  add(source: FireSource): void { this.sources.push(source); }

  /** Un solo draw call por mapa para todas sus llamas y halos. */
  build(): void {
    const byMap = new Map<string, FireSource[]>();
    for (const source of this.sources) byMap.set(source.mapId, [...(byMap.get(source.mapId) ?? []), source]);
    for (const [mapId, list] of byMap) {
      const at: number[] = [], look: number[] = [], kind: number[] = [], color = new THREE.Color();
      for (const s of list) {
        color.setHex(s.color);
        if (s.halo > 0) { at.push(s.x, s.y + s.flame * .35, s.z, s.halo); look.push(color.r, color.g, color.b, 1); kind.push(0); }
        if (s.flame > 0) { at.push(s.x, s.y, s.z, s.flame); look.push(color.r, color.g, color.b, 1); kind.push(1); }
      }
      const quad = new THREE.PlaneGeometry(1, 1), geometry = new THREE.InstancedBufferGeometry();
      geometry.index = quad.index;
      geometry.setAttribute('position', quad.getAttribute('position'));
      geometry.setAttribute('uv', quad.getAttribute('uv'));
      geometry.setAttribute('fireAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 4));
      geometry.setAttribute('fireLook', new THREE.InstancedBufferAttribute(new Float32Array(look), 4));
      geometry.setAttribute('fireKind', new THREE.InstancedBufferAttribute(new Float32Array(kind), 1));
      geometry.instanceCount = kind.length;
      const mesh = new THREE.Mesh(geometry, this.material);
      mesh.name = `${mapId}-fires`; mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 4; mesh.userData.noCastShadow = true;
      mesh.raycast = () => {};
      this.scene.add(mesh);
      this.meshes.set(mapId, mesh);
    }
  }

  update(dt: number, mapId: string, x: number, z: number): void {
    this.time = (this.time + dt) % 4096;
    for (const [id, mesh] of this.meshes) mesh.visible = id === mapId;
    for (let i = flashes.length - 1; i >= 0; i--) if ((flashes[i].age += dt) >= flashes[i].life) flashes.splice(i, 1);
    const near = [...this.sources, ...sources].filter(s => s.mapId === mapId && s.power > 0)
      .map(s => ({ s, d: Math.hypot(s.x - x, s.z - z + 4) })).filter(e => e.d < 46)
      .sort((a, b) => a.d - b.d).slice(0, POOL).map(e => e.s);
    const waiting = near.filter(s => !this.pool.some(slot => slot.source === s));
    this.pool.forEach((slot, index) => {
      const flash = flashes[flashes.length - 1 - (POOL - 1 - index)];
      const wanted = !!slot.source && near.includes(slot.source);
      slot.level = THREE.MathUtils.clamp(slot.level + dt * (wanted ? 2.5 : -4), 0, 1);
      if (!wanted && slot.level === 0) slot.source = waiting.shift() ?? null;
      const { light, source } = slot;
      if (flash) {
        // Las últimas luces del grupo se prestan a los destellos de combate.
        const k = 1 - flash.age / flash.life;
        light.position.copy(flash.position); light.color.copy(flash.color);
        light.intensity = flash.power * k * k; light.distance = 16;
        return;
      }
      if (!source) { light.intensity = 0; return; }
      const flicker = .9 + .1 * Math.sin(this.time * 11 + index * 7) * Math.sin(this.time * 6.1 + index * 3);
      light.position.set(source.x, source.y + source.flame * .5 + .35, source.z);
      light.color.setHex(source.color); light.distance = source.range;
      light.intensity = source.power * slot.level * flicker;
    });
  }
}
