import * as THREE from 'three';

/** Broad, world-anchored colour variation breaks up repeated ground swatches.
 * Keep this on the prototype: Three's material.clone() preserves subclasses,
 * but does not copy instance onBeforeCompile callbacks. */
export class TerrainMaterial extends THREE.MeshStandardMaterial {
  override customProgramCacheKey(): string { return 'aden-terrain-detail-v1'; }

  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    shader.vertexShader = 'varying vec2 adenGroundPosition;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      vec4 adenGroundVertex = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        adenGroundVertex = instanceMatrix * adenGroundVertex;
      #endif
      adenGroundPosition = (modelMatrix * adenGroundVertex).xz;
    `);
    shader.fragmentShader = 'varying vec2 adenGroundPosition;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      // Smooth intersecting waves need no extra textures or WebGL2-only features.
      float adenGroundVariation = 0.5
        + 0.25 * sin(dot(adenGroundPosition, vec2(0.13, 0.08)))
        + 0.15 * sin(dot(adenGroundPosition, vec2(-0.21, 0.17)) + 1.7)
        + 0.10 * sin(dot(adenGroundPosition, vec2(0.31, 0.27)) + 4.1);
      diffuseColor.rgb *= mix(0.93, 1.07, adenGroundVariation);
    `);
  }
}
