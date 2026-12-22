import * as THREE from 'three';

/**
 * Estado y GLSL compartidos por el mundo: un solo reloj de viento/agua, la
 * posición del jugador y las funciones de ruido que usan terreno, pasto y agua.
 * Los materiales guardan la REFERENCIA al uniform, así un valor actualiza todo.
 */
export const worldUniforms = {
  adenTime: { value: 0 },
  adenFocus: { value: new THREE.Vector2() },
  /** Sombra de nubes (0 en interiores y mazmorras). */
  adenClouds: { value: 0 },
};

/** Valores de imagen final que Environment interpola por zona y Renderer aplica. */
export const imageMood = {
  exposure: 1,
  saturation: 1,
  shadowTint: new THREE.Color(1, 1, 1),
  lightTint: new THREE.Color(1, 1, 1),
};

export const NOISE_GLSL = `
  float adenHash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * .1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float adenNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(adenHash(i), adenHash(i + vec2(1., 0.)), f.x),
      mix(adenHash(i + vec2(0., 1.)), adenHash(i + vec2(1., 1.)), f.x), f.y);
  }
  float adenFbm(vec2 p) {
    return adenNoise(p) * .55 + adenNoise(p * 2.13 + 17.) * .29 + adenNoise(p * 4.31 + 41.) * .16;
  }
  /* Cobertura de pasto: la usan el suelo Y las matas, para que coincidan. */
  float adenGrassCover(vec2 p, float cover) {
    float n = clamp((adenFbm(p * .085) - .5) * 1.9 + .5, 0., 1.) * .78 + adenNoise(p * .7) * .22;
    return smoothstep(1. - cover - .13, 1. - cover + .13, n);
  }
  float adenCloudShade(vec2 p, float time, float amount) {
    float n = adenFbm(p * .021 + vec2(time * .012, time * .007));
    return 1. - amount * smoothstep(.46, .68, n);
  }
`;

/** Relieve a partir de la altura ya mezclada en pantalla (sirve con cualquier mapeo). */
export const RELIEF_GLSL = `
  vec3 adenRelief(vec3 pos, vec3 n, float height, float strength, float facing) {
    vec3 dx = dFdx(pos), dy = dFdy(pos);
    vec3 r1 = cross(dy, n), r2 = cross(n, dx);
    float det = dot(dx, r1) * facing;
    vec3 grad = sign(det) * (dFdx(height) * r1 + dFdy(height) * r2);
    return normalize(abs(det) * n - strength * grad);
  }
`;

let fogInstalled = false;
/** Niebla con altura: se acumula sobre el suelo lejano y se entibia hacia el sol. */
export function installAtmosphericFog(sun: THREE.Vector3): void {
  if (fogInstalled) return;
  fogInstalled = true;
  const chunk = THREE.ShaderChunk;
  chunk.fog_pars_vertex = `#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vAdenFog;\n#endif`;
  chunk.fog_vertex = `#ifdef USE_FOG\n vFogDepth = -mvPosition.z; vAdenFog = mvPosition.xyz * mat3(viewMatrix);\n#endif`;
  chunk.fog_pars_fragment = `#ifdef USE_FOG
    uniform vec3 fogColor; varying float vFogDepth; varying vec3 vAdenFog;
    #ifdef FOG_EXP2
      uniform float fogDensity;
    #else
      uniform float fogNear; uniform float fogFar;
    #endif
  #endif`;
  const dir = `vec3(${sun.x.toFixed(4)}, ${sun.y.toFixed(4)}, ${sun.z.toFixed(4)})`;
  chunk.fog_fragment = `#ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogFactor = 1. - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
      float adenLow = exp(-max(vAdenFog.y + cameraPosition.y, 0.) * .16);
      fogFactor = max(fogFactor, adenLow * smoothstep(fogNear * .75, fogFar * .85, vFogDepth) * .8);
    #endif
    float adenGlow = pow(max(dot(normalize(vAdenFog), ${dir}), 0.), 4.);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * mix(vec3(1.), vec3(1.35, 1.12, .86), adenGlow), fogFactor);
  #endif`;
}

let actorInstalled = false;
/**
 * Luz de contorno para todo lo que tiene esqueleto (héroes, NPC, enemigos): se
 * despegan del suelo a la distancia de juego sin agregar luces. Los props
 * comparten el mismo shader con el término en cero.
 */
export function installActorRim(): void {
  if (actorInstalled) return;
  actorInstalled = true;
  const chunk = THREE.ShaderChunk;
  chunk.skinning_pars_vertex = 'varying float vAdenActor;\n' + chunk.skinning_pars_vertex;
  chunk.skinning_vertex = `
    #ifdef USE_SKINNING
      vAdenActor = 1.;
    #else
      vAdenActor = 0.;
    #endif
  ` + chunk.skinning_vertex;
  chunk.emissivemap_pars_fragment = 'varying float vAdenActor;\n' + chunk.emissivemap_pars_fragment;
  chunk.emissivemap_fragment += `
    if (vAdenActor > .5) {
      float adenRim = pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 2.6);
      float adenSkyward = clamp((vec4(normal, 0.) * viewMatrix).y * .6 + .5, 0., 1.);
      totalEmissiveRadiance += diffuseColor.rgb * .13 + adenRim * adenSkyward * (diffuseColor.rgb * 1.1 + vec3(.16, .18, .22));
    }`;
}

let sprite: THREE.DataTexture | undefined;
/** Punto suave compartido: ninguna partícula vuelve a verse como un cuadrado. */
export function softSprite(): THREE.DataTexture {
  if (sprite) return sprite;
  const size = 64, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    const r = Math.hypot((x + .5) / size * 2 - 1, (y + .5) / size * 2 - 1);
    data[i] = data[i + 1] = data[i + 2] = 255;
    data[i + 3] = Math.round(255 * Math.max(0, 1 - r) ** 2.2);
  }
  sprite = new THREE.DataTexture(data, size, size);
  sprite.magFilter = sprite.minFilter = THREE.LinearFilter;
  sprite.needsUpdate = true;
  return sprite;
}
