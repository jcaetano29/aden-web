import * as THREE from 'three';
import { surfaceMaps } from './materialAtlas.js';
import { RELIEF_GLSL } from './worldShading.js';

/**
 * Un solo material para toda la criatura esculpida: el color y la oclusión vienen
 * en los vértices y `uv.x` dice de qué está hecha cada pieza (0 piel, 1 tela,
 * 2 hueso, 3 metal, 4 luz). Así cada enemigo cuesta una llamada de dibujo.
 */
export class MonsterMaterial extends THREE.MeshStandardMaterial {
  override customProgramCacheKey(): string { return 'aden-monster-v1'; }

  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    const skin = surfaceMaps('leather'), cloth = surfaceMaps('cloth'), bone = surfaceMaps('bone'), metal = surfaceMaps('metal');
    if (!skin || !cloth || !bone || !metal) return;
    Object.assign(shader.uniforms, { adenSkin: { value: skin.color }, adenCloth: { value: cloth.color }, adenBone: { value: bone.color }, adenMetal: { value: metal.color } });
    shader.vertexShader = 'varying vec3 adenAt; varying vec3 adenN; varying float adenKind;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nadenAt = position; adenN = normal; adenKind = uv.x;');
    shader.fragmentShader = `varying vec3 adenAt; varying vec3 adenN; varying float adenKind;
      uniform sampler2D adenSkin; uniform sampler2D adenCloth; uniform sampler2D adenBone; uniform sampler2D adenMetal;
      ${RELIEF_GLSL}
      float adenLuma(sampler2D map, float scale) {
        vec3 w = pow(abs(normalize(adenN)), vec3(4.)); w /= dot(w, vec3(1.)); vec3 p = adenAt * scale;
        vec3 c = texture2D(map, p.zy).rgb * w.x + texture2D(map, p.xz).rgb * w.y + texture2D(map, p.xy).rgb * w.z;
        return dot(c, vec3(.3, .59, .11));
      }
    ` + shader.fragmentShader
      .replace('#include <map_fragment>', `
        float adenIsSkin = 1. - step(.5, adenKind), adenIsCloth = step(.5, adenKind) * (1. - step(1.5, adenKind));
        float adenIsBone = step(1.5, adenKind) * (1. - step(2.5, adenKind)), adenIsMetal = step(2.5, adenKind) * (1. - step(3.5, adenKind));
        float adenIsGlow = step(3.5, adenKind);
        /* Grano relativo a la media de cada textura: detalla sin cambiar el tono. */
        float adenGrain = (.4 + adenLuma(adenSkin, 2.2) / .075) * adenIsSkin + (.55 + adenLuma(adenCloth, 7.) / .8) * adenIsCloth
          + adenLuma(adenBone, 2.4) / .47 * adenIsBone + adenLuma(adenMetal, 2.) / .16 * adenIsMetal + adenIsGlow;
        adenGrain = clamp(adenGrain, .3, 2.2);`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(1., adenGrain, .55 - adenIsGlow * .55) * mix(1.3, 1., adenIsGlow);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = .74 * adenIsSkin + .96 * adenIsCloth + .7 * adenIsBone + clamp(.62 - adenGrain * .14, .28, .6) * adenIsMetal + adenIsGlow;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = .72 * adenIsMetal;')
      .replace('#include <normal_fragment_maps>', 'normal = adenRelief(-vViewPosition, normal, adenGrain * .008 * (1. - adenIsGlow - adenIsCloth * .6), .5, faceDirection);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        /* Borde frío extra: el enemigo se lee aunque el mapa sea oscuro. */
        float adenEdge = pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 2.2);
        totalEmissiveRadiance += (diffuseColor.rgb * .14 + adenEdge * vec3(.07, .08, .1)) * (1. - adenIsGlow);
        totalEmissiveRadiance += diffuseColor.rgb * adenIsGlow * 3.2;
        /* Las venas de lava viajan en el color: brillan solas en la penumbra. */
        totalEmissiveRadiance += vec3(1., .24, .04) * smoothstep(.45, .85, vColor.r - vColor.b * 2.) * step(.2, vColor.g) * adenIsSkin * 1.1;`);
  }
}
