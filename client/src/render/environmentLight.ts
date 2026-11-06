import * as THREE from 'three';

/** A small, prefiltered outdoor light probe. Reflections give metal and wet stone
 * a readable finish without a new light/shadow render on every frame. */
export function createEnvironmentLight(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const width = 128, height = 64;
  const pixels = new Uint8Array(width * height * 4);
  const sky = new THREE.Color(0x8baccb), horizon = new THREE.Color(0xc6bca4);
  const ground = new THREE.Color(0x39382f), color = new THREE.Color();
  for (let y = 0; y < height; y++) {
    const latitude = y / (height - 1);
    if (latitude < .5) color.copy(ground).lerp(horizon, (latitude * 2) ** 2);
    else color.copy(horizon).lerp(sky, (latitude - .5) * 2);
    // Dim radiance keeps the existing biome lights in charge of the mood.
    color.multiplyScalar(.48).convertLinearToSRGB();
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      pixels[i] = Math.round(color.r * 255);
      pixels[i + 1] = Math.round(color.g * 255);
      pixels[i + 2] = Math.round(color.b * 255);
      pixels[i + 3] = 255;
    }
  }
  const source = new THREE.DataTexture(pixels, width, height);
  source.colorSpace = THREE.SRGBColorSpace;
  source.mapping = THREE.EquirectangularReflectionMapping;
  source.needsUpdate = true;
  const generator = new THREE.PMREMGenerator(renderer);
  const environment = generator.fromEquirectangular(source);
  source.dispose();
  generator.dispose();
  return environment;
}
