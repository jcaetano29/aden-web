import * as THREE from 'three';
import { surfaceMaps, type SurfaceKind } from './materialAtlas.js';
import { NOISE_GLSL, RELIEF_GLSL, worldUniforms } from './worldShading.js';

/** Datos planos: `Material.copy/clone` los conserva dentro de userData. */
export interface TerrainFinish {
  base: SurfaceKind;
  /** Segunda capa que crece por manchas (pasto, tierra, ceniza…). */
  over?: SurfaceKind;
  /** 0–1: cuánto cubre la segunda capa. */
  cover?: number;
  /** Tamaño en unidades del mundo de una repetición. */
  size?: number;
  baseTint?: [number, number, number];
  overTint?: [number, number, number];
  relief?: number;
  /** Charcos/humedad 0–1. */
  wet?: number;
}

/** Suelo anclado al mundo: mezcla dos superficies, rompe la repetición de la
 * textura y come los bordes de caminos y plazas (cuando hay alphaMap).
 * El shader vive en el prototipo porque clone() no copia onBeforeCompile. */
export class TerrainMaterial extends THREE.MeshStandardMaterial {
  private get finish(): TerrainFinish | undefined { return this.userData.terrain as TerrainFinish | undefined; }

  override customProgramCacheKey(): string { return `aden-terrain-v2-${this.finish ? 1 : 0}`; }

  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    const finish = this.finish;
    const base = finish && surfaceMaps(finish.base)?.color;
    const over = finish && (surfaceMaps(finish.over ?? finish.base)?.color);
    const layered = !!(base && over);
    shader.uniforms.adenTime = worldUniforms.adenTime;
    shader.uniforms.adenClouds = worldUniforms.adenClouds;
    if (layered) {
      shader.uniforms.adenBase = { value: base };
      shader.uniforms.adenOver = { value: over };
      shader.uniforms.adenBaseTint = { value: new THREE.Vector3(...(finish.baseTint ?? [1, 1, 1])) };
      shader.uniforms.adenOverTint = { value: new THREE.Vector3(...(finish.overTint ?? [1, 1, 1])) };
      // x: escala · y: cobertura · z: relieve · w: humedad
      shader.uniforms.adenGround = { value: new THREE.Vector4(1 / (finish.size ?? 5), finish.over ? finish.cover ?? .5 : -1,
        (finish.relief ?? .22) * .7, finish.wet ?? 0) };
    }
    shader.vertexShader = 'varying vec2 adenGroundPosition;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      vec4 adenGroundVertex = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        adenGroundVertex = instanceMatrix * adenGroundVertex;
      #endif
      adenGroundPosition = (modelMatrix * adenGroundVertex).xz;
    `);
    shader.fragmentShader = `varying vec2 adenGroundPosition;
      uniform float adenTime; uniform float adenClouds;
      ${NOISE_GLSL}
      ${layered ? `uniform sampler2D adenBase; uniform sampler2D adenOver;
      uniform vec3 adenBaseTint; uniform vec3 adenOverTint; uniform vec4 adenGround;
      ${RELIEF_GLSL}
      /* Dos lecturas desplazadas y fundidas por ruido: la baldosa deja de verse. */
      vec3 adenUntiled(sampler2D map, vec2 uv, float k) {
        vec2 dx = dFdx(uv), dy = dFdy(uv);
        float l = k * 8., i = floor(l), f = fract(l);
        vec3 a = textureGrad(map, uv + sin(vec2(3., 7.) * i), dx, dy).rgb;
        vec3 b = textureGrad(map, uv + sin(vec2(3., 7.) * (i + 1.)), dx, dy).rgb;
        return mix(a, b, smoothstep(.2, .8, f - .1 * dot(a - b, vec3(1.))));
      }` : ''}
    ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      float adenGroundVariation = adenFbm(adenGroundPosition * .045);
      float adenHeight = 0., adenWet = 0.;
      ${layered ? `
      vec2 adenUv = adenGroundPosition * adenGround.x;
      float adenPick = adenNoise(adenGroundPosition * .19 + 7.);
      vec3 adenA = adenUntiled(adenBase, adenUv, adenPick);
      float adenHa = dot(adenA, vec3(.3, .59, .11));
      vec3 adenSurface = adenA * adenBaseTint;
      adenHeight = adenHa;
      if (adenGround.y >= 0.) {
        vec3 adenB = adenUntiled(adenOver, adenUv * .83 + 3.7, adenPick);
        float adenHb = dot(adenB, vec3(.3, .59, .11));
        float adenCoverage = adenGrassCover(adenGroundPosition, adenGround.y);
        /* La capa de arriba entra primero por las juntas y los huecos. */
        adenCoverage = clamp(adenCoverage + (adenCoverage * (1. - adenCoverage)) * (adenHb - adenHa) * 6., 0., 1.);
        adenSurface = mix(adenSurface, adenB * adenOverTint, adenCoverage);
        adenHeight = mix(adenHa, adenHb, adenCoverage);
      }
      diffuseColor.rgb = diffuse * adenSurface;
      if (adenGround.w > 0.) {
        adenWet = smoothstep(.56, .74, adenFbm(adenGroundPosition * .16 + 90.)) * adenGround.w;
        diffuseColor.rgb *= 1. - adenWet * .45;
      }` : ''}
      diffuseColor.rgb *= mix(0.80, 1.16, adenGroundVariation) * adenCloudShade(adenGroundPosition, adenTime, adenClouds);
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <alphamap_fragment>', `
      #ifdef USE_ALPHAMAP
        float adenEdge = texture2D(alphaMap, vAlphaMapUv).g;
        float adenChew = (adenFbm(adenGroundPosition * .9) - .5) * .85 + (adenHeight - .35) * .3;
        diffuseColor.a *= smoothstep(.30, .56, adenEdge + adenChew * (1. - adenEdge));
      #endif
    `);
    if (layered) {
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(clamp(1.02 - adenHeight * .35, .55, 1.), .12, adenWet);')
        .replace('#include <normal_fragment_maps>', 'normal = adenRelief(-vViewPosition, normal, adenHeight * (1. - adenWet), adenGround.z, faceDirection);');
    }
  }
}
