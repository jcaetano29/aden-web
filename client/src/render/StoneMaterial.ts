import * as THREE from 'three';
import { surfaceMaps, type SurfaceKind } from './materialAtlas.js';
import { NOISE_GLSL, RELIEF_GLSL } from './worldShading.js';

/** Datos planos: sobreviven a clone(). */
export interface StoneFinish { kind: SurfaceKind; size: number; moss: number }

/**
 * Piedra triplanar en espacio del objeto (con su escala aplicada): los bloques
 * miden lo mismo en una torre, una columna o una roca y nunca se estiran.
 * Suma musgo en las caras que miran al cielo y suciedad contra el suelo.
 */
export class StoneMaterial extends THREE.MeshStandardMaterial {
  override customProgramCacheKey(): string { return 'aden-stone-v1'; }

  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    const finish = this.userData.stone as StoneFinish | undefined;
    const map = finish && surfaceMaps(finish.kind)?.color;
    if (!finish || !map) return;
    shader.uniforms.adenStone = { value: map };
    shader.uniforms.adenStoneInfo = { value: new THREE.Vector2(1 / finish.size, finish.moss) };
    shader.vertexShader = '#ifdef ADEN_STONE_BAKED\nattribute vec3 stoneAt; attribute vec3 stoneNormal;\n#endif\nvarying vec3 adenStoneAt; varying vec3 adenStoneN; varying vec3 adenStoneWorld; varying float adenStoneUp;\n' + shader.vertexShader
      .replace('#include <project_vertex>', `
        #include <project_vertex>
        mat4 adenStoneMatrix = modelMatrix;
        #ifdef USE_INSTANCING
          adenStoneMatrix = modelMatrix * instanceMatrix;
        #endif
        adenStoneAt = position * vec3(length(adenStoneMatrix[0].xyz), length(adenStoneMatrix[1].xyz), length(adenStoneMatrix[2].xyz)) + adenStoneMatrix[3].xyz;
        adenStoneN = normal;
        #ifdef ADEN_STONE_BAKED
          adenStoneAt = stoneAt; adenStoneN = stoneNormal;
        #endif
        adenStoneUp = normalize(mat3(adenStoneMatrix) * normal).y;
        adenStoneWorld = (adenStoneMatrix * vec4(transformed, 1.)).xyz;
      `);
    shader.fragmentShader = `varying vec3 adenStoneAt; varying vec3 adenStoneN; varying vec3 adenStoneWorld; varying float adenStoneUp;
      uniform sampler2D adenStone; uniform vec2 adenStoneInfo;
      ${NOISE_GLSL}${RELIEF_GLSL}
    ` + shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec3 adenW = pow(abs(normalize(adenStoneN)), vec3(5.));
        adenW /= max(dot(adenW, vec3(1.)), .001);
        vec3 adenP = adenStoneAt * adenStoneInfo.x;
        vec3 adenRock = texture2D(adenStone, adenP.zy).rgb * adenW.x + texture2D(adenStone, adenP.xz).rgb * adenW.y
          + texture2D(adenStone, adenP.xy).rgb * adenW.z;
        float adenHeight = dot(adenRock, vec3(.3, .59, .11));
        float adenPatch = adenFbm(adenStoneWorld.xz * .55 + adenStoneWorld.y * .4);
        adenRock *= mix(1.25, 1.85, adenFbm(adenStoneWorld.xz * .13 + adenStoneWorld.y * .19));
        float adenMoss = adenStoneInfo.y * smoothstep(.35, .85, adenStoneUp + (adenPatch - .5) * .9);
        adenRock = mix(adenRock, vec3(.085, .115, .035) * (.6 + adenHeight * 2.2), adenMoss * .8);
        diffuseColor.rgb *= adenRock * mix(.62, 1., smoothstep(-.1, 1.3, adenStoneWorld.y + (adenPatch - .5)));
      `)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * mix(1., .8, adenHeight);')
      .replace('#include <normal_fragment_maps>', 'normal = adenRelief(-vViewPosition, normal, adenHeight, .11, faceDirection);');
  }
}
