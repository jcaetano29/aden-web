import * as THREE from 'three';
import { NOISE_GLSL, worldUniforms } from './worldShading.js';

/** Agua con oleaje, orilla irregular y espuma. `wear` come el borde del plano (en unidades). */
export class WaterMaterial extends THREE.MeshStandardMaterial {
  constructor(color = 0x2f6f70, size: [number, number] = [0, 0], shore = 0xa9c7ae) {
    super({ color, roughness: .09, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 1.6 });
    this.userData.water = { size, shore };
  }
  override customProgramCacheKey(): string { return 'aden-water-v1'; }
  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    const { size, shore } = this.userData.water as { size: [number, number]; shore: number };
    shader.uniforms.adenTime = worldUniforms.adenTime;
    shader.uniforms.adenPool = { value: new THREE.Vector2(...size) };
    shader.uniforms.adenShore = { value: new THREE.Color(shore) };
    shader.vertexShader = 'varying vec2 adenWater; varying vec2 adenPoolUv;\n' + shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nadenWater = (modelMatrix * vec4(transformed, 1.)).xz; adenPoolUv = uv;');
    shader.fragmentShader = `varying vec2 adenWater; varying vec2 adenPoolUv;
      uniform float adenTime; uniform vec2 adenPool; uniform vec3 adenShore;
      ${NOISE_GLSL}
      float adenWave(vec2 p) {
        return adenNoise(p * .9 + vec2(adenTime * .35, adenTime * .2)) * .6 + adenNoise(p * 2.3 - vec2(adenTime * .5, -adenTime * .3)) * .3
          + adenNoise(p * 5.1 + adenTime * .7) * .1;
      }
    ` + shader.fragmentShader
      .replace('#include <map_fragment>', `
        #include <map_fragment>
        float adenDepth = 1.;
        if (adenPool.x > 0.) {
          vec2 e = min(adenPoolUv, 1. - adenPoolUv) * adenPool;
          /* Esquinas redondeadas y orilla mordida por ruido. */
          float edge = min(e.x, e.y) - max(0., 3. - length(min(e, 3.))) * .0;
          edge = min(edge, length(min(e, vec2(5.))) - 2.2);
          edge -= (adenFbm(adenWater * .42) - .28) * 2.1;
          diffuseColor.a *= smoothstep(-.05, .3, edge) * .94;
          adenDepth = smoothstep(0., 3.6, edge);
          float foam = smoothstep(.62, .2, abs(edge - .28 - .16 * sin(adenTime * .8 + adenFbm(adenWater) * 7.)) * 3.) * adenNoise(adenWater * 3.2 + adenTime * .3);
          diffuseColor.rgb = mix(diffuseColor.rgb, adenShore, foam * .55);
        }
        diffuseColor.rgb *= mix(1.45, .55, adenDepth) * (.85 + .3 * adenFbm(adenWater * .12));`)
      .replace('#include <normal_fragment_maps>', `
        vec2 h = vec2(.09, 0.);
        float w0 = adenWave(adenWater);
        vec3 adenSlope = vec3(w0 - adenWave(adenWater + h.xy), .34, w0 - adenWave(adenWater + h.yx));
        normal = normalize((viewMatrix * vec4(normalize(adenSlope), 0.)).xyz);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float adenFacing = 1. - max(dot(normalize(vViewPosition), normal), 0.);
        totalEmissiveRadiance += fogColorSafe * pow(adenFacing, 4.) * .55;`)
      .replace('void main() {', `#ifdef USE_FOG\n#define fogColorSafe fogColor\n#else\n#define fogColorSafe vec3(.5, .6, .65)\n#endif\nvoid main() {`);
  }
}

/** Lava: costra oscura que se desplaza sobre venas incandescentes. */
export class LavaMaterial extends THREE.MeshStandardMaterial {
  constructor() { super({ color: 0x1c0f0b, emissive: 0xff5a14, emissiveIntensity: 1, roughness: .85 }); }
  override customProgramCacheKey(): string { return 'aden-lava-v1'; }
  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    shader.uniforms.adenTime = worldUniforms.adenTime;
    shader.vertexShader = 'varying vec2 adenLava;\n' + shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nadenLava = (modelMatrix * vec4(transformed, 1.)).xz;');
    shader.fragmentShader = `varying vec2 adenLava; uniform float adenTime;
      ${NOISE_GLSL}
    ` + shader.fragmentShader.replace('#include <emissivemap_fragment>', `
        vec2 q = adenLava * .5 + vec2(adenTime * .05, 0.);
        vec2 warp = vec2(adenFbm(q + adenTime * .03), adenFbm(q + 9.));
        float vein = abs(adenFbm(q * 1.3 + warp * 2.2) - .5) * 2.;
        float heat = pow(clamp(1. - vein * 1.75, 0., 1.), 2.2);
        heat = max(heat, smoothstep(.56, .8, adenFbm(q * .8 - warp + adenTime * .02)) * .75);
        heat *= .85 + .15 * sin(adenTime * 1.4 + warp.x * 12.);
        totalEmissiveRadiance = mix(vec3(.13, .012, .004), mix(vec3(1.5, .2, .025), vec3(2.6, 1.15, .22), smoothstep(.45, 1., heat)), smoothstep(.04, .7, heat));
        diffuseColor.rgb *= 1. - heat;`);
  }
}
