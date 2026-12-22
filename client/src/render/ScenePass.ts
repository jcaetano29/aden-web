import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

/**
 * Dibuja la escena con MSAA y le suma oclusión ambiental calculada desde la
 * profundidad (a media resolución, sin volver a dibujar la geometría): apoya
 * personajes, árboles y muros en el suelo.
 */
export class ScenePass extends Pass {
  private readonly target: THREE.WebGLRenderTarget;
  private readonly occlusion: THREE.WebGLRenderTarget;
  private readonly aoQuad: FullScreenQuad;
  private readonly mixQuad: FullScreenQuad;
  private readonly aoMaterial: THREE.ShaderMaterial;
  private readonly mixMaterial: THREE.ShaderMaterial;
  ambientOcclusion = true;
  get sceneTarget(): THREE.WebGLRenderTarget { return this.target; }

  constructor(private readonly scene: THREE.Scene, private readonly camera: THREE.PerspectiveCamera, samples: number) {
    super();
    this.needsSwap = true;
    this.target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples });
    this.target.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    this.occlusion = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
    this.aoMaterial = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: {
        tDepth: { value: this.target.depthTexture }, texel: { value: new THREE.Vector2() },
        // x,y: tangente del medio campo · z,w: near, far
        lens: { value: new THREE.Vector4() },
      },
      vertexShader: VERTEX,
      fragmentShader: `
        uniform sampler2D tDepth; uniform vec2 texel; uniform vec4 lens; varying vec2 vUv;
        vec3 at(vec2 uv) {
          /* Al centro exacto del texel: si no, la media resolución dibuja bandas en el suelo. */
          uv = (floor(uv / texel) + .5) * texel;
          float d = texture2D(tDepth, uv).x;
          float z = lens.z * lens.w / (lens.w - d * (lens.w - lens.z));
          return vec3((uv * 2. - 1.) * lens.xy * z, -z);
        }
        void main() {
          vec3 p = at(vUv);
          if (-p.z > 95.) { gl_FragColor = vec4(1.); return; }
          vec3 r = at(vUv + vec2(texel.x, 0.)) - p, l = p - at(vUv - vec2(texel.x, 0.));
          vec3 u = at(vUv + vec2(0., texel.y)) - p, b = p - at(vUv - vec2(0., texel.y));
          vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b));
          float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832;
          float radius = 1.5, sum = 0.;
          vec2 reach = radius / (-p.z * lens.xy) * .5;
          for (int i = 0; i < 12; i++) {
            float k = (float(i) + .5) / 12., a = spin + float(i) * 2.39996;
            vec3 v = at(vUv + vec2(cos(a), sin(a)) * reach * k) - p;
            float d2 = dot(v, v);
            sum += max(dot(v, n) - .035 - .0012 * -p.z, 0.) / (d2 + .06) * smoothstep(radius * radius * 1.6, 0., d2);
          }
          float ao = clamp(1. - sum * .17, 0., 1.);
          gl_FragColor = vec4(vec3(mix(ao, 1., smoothstep(55., 95., -p.z))), 1.);
        }`,
    });
    this.mixMaterial = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: { tColor: { value: this.target.texture }, tAo: { value: this.occlusion.texture }, texel: { value: new THREE.Vector2() }, amount: { value: 1 } },
      vertexShader: VERTEX,
      fragmentShader: `
        uniform sampler2D tColor; uniform sampler2D tAo; uniform vec2 texel; uniform float amount; varying vec2 vUv;
        void main() {
          vec4 color = texture2D(tColor, vUv);
          /* Un píxel inválido se propagaría a toda la pantalla con el bloom. */
          if (!(dot(color.rgb, vec3(1.)) < 1e5)) color.rgb = vec3(0.);
          float ao = 0.;
          for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) ao += texture2D(tAo, vUv + (vec2(x, y) - 1.5) * texel).r;
          ao = mix(1., ao / 16., amount);
          /* Lo que emite luz (fuego, magia, runas) no se ensucia. */
          ao = mix(ao, 1., smoothstep(.9, 1.8, max(color.r, max(color.g, color.b))));
          gl_FragColor = vec4(min(color.rgb * mix(vec3(ao), vec3(1.), .18 * (1. - ao)), vec3(40.)), 1.);
        }`,
    });
    this.aoQuad = new FullScreenQuad(this.aoMaterial);
    this.mixQuad = new FullScreenQuad(this.mixMaterial);
  }

  override setSize(width: number, height: number): void {
    this.target.setSize(width, height);
    const w = Math.max(1, width >> 1), h = Math.max(1, height >> 1);
    this.occlusion.setSize(w, h);
    this.aoMaterial.uniforms.texel.value.set(1 / width, 1 / height);
    this.mixMaterial.uniforms.texel.value.set(1 / w, 1 / h);
  }

  override render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget): void {
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    if (this.ambientOcclusion) {
      const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
      this.aoMaterial.uniforms.lens.value.set(tan * this.camera.aspect, tan, this.camera.near, this.camera.far);
      renderer.setRenderTarget(this.occlusion);
      this.aoQuad.render(renderer);
    }
    this.mixMaterial.uniforms.amount.value = this.ambientOcclusion ? 1 : 0;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.mixQuad.render(renderer);
  }

  setSamples(samples: number): void {
    if (this.target.samples === samples) return;
    this.target.samples = samples;
    this.target.dispose();
  }

  override dispose(): void {
    this.target.dispose(); this.occlusion.dispose();
    this.aoMaterial.dispose(); this.mixMaterial.dispose(); this.aoQuad.dispose(); this.mixQuad.dispose();
  }
}

/** Revelado final sobre la imagen ya tone-mapeada: color por zona, viñeta y tramado. */
export const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    saturation: { value: 1 },
    shadowTint: { value: new THREE.Color(1, 1, 1) },
    lightTint: { value: new THREE.Color(1, 1, 1) },
    texel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
  },
  vertexShader: VERTEX,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float saturation; uniform vec3 shadowTint; uniform vec3 lightTint; uniform vec2 texel;
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      /* Enfoque leve: devuelve el grano de la piedra que suaviza el MSAA. */
      vec3 around = (texture2D(tDiffuse, vUv + vec2(texel.x, 0.)).rgb + texture2D(tDiffuse, vUv - vec2(texel.x, 0.)).rgb
        + texture2D(tDiffuse, vUv + vec2(0., texel.y)).rgb + texture2D(tDiffuse, vUv - vec2(0., texel.y)).rgb) * .25;
      c = clamp(c + clamp((c - around) * .35, -.06, .06), 0., 1.);
      float l = dot(c, vec3(.2126, .7152, .0722));
      c = mix(vec3(l), c, saturation);
      c *= mix(shadowTint, lightTint, smoothstep(.05, .7, l));
      c = mix(c, c * c * (3. - 2. * c), .22);
      vec2 q = vUv - .5;
      c *= 1. - smoothstep(.28, .95, dot(q, q) * 1.9) * .42;
      float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
      gl_FragColor = vec4(c + (grain - .5) / 255., 1.);
    }`,
};
