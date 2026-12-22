import * as THREE from 'three';
import { NOISE_GLSL, softSprite } from './worldShading.js';

/** Color pasado de 1.0 a propósito: el bloom recoge sólo lo que realmente brilla. */
export function hot(color: number, power: number, white = 0): THREE.Color {
  return new THREE.Color(color).lerp(new THREE.Color(0xffffff), white).multiplyScalar(power);
}

export function glowSprite(color: number, size: number, power = 2, white = .25): THREE.Sprite {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: softSprite(), color: hot(color, power, white),
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  sprite.scale.setScalar(size);
  sprite.raycast = () => {};
  return sprite;
}

export type GlyphStyle = 'onda' | 'runa' | 'quemadura' | 'escarcha';
const STYLES: Record<GlyphStyle, number> = { onda: 0, runa: 1, quemadura: 2, escarcha: 3 };

/** Dibujo plano sobre el suelo: onda expansiva, círculo rúnico, quemadura o escarcha. */
export function groundGlyph(style: GlyphStyle, color: number): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const dark = style === 'quemadura';
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: dark ? THREE.NormalBlending : THREE.AdditiveBlending,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { color: { value: new THREE.Color(color) }, life: { value: 0 }, look: { value: STYLES[style] }, seed: { value: Math.random() * 50 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      uniform vec3 color; uniform float life; uniform float look; uniform float seed; varying vec2 vUv;
      ${NOISE_GLSL}
      float band(float r, float at, float w) { return smoothstep(w, 0., abs(r - at)); }
      void main() {
        float r = length(vUv), a = atan(vUv.y, vUv.x);
        if (r > 1.) discard;
        if (look < .5) {
          float edge = .93 - .05 * adenNoise(vec2(a * 3., seed));
          float wave = smoothstep(.35, edge, r) * smoothstep(1., edge, r);
          gl_FragColor = vec4(color * (wave * wave * 1.6 + band(r, edge, .035) * 2.2) * (1. - life), 1.);
        } else if (look < 1.5) {
          float spin = a + life * 2.2, back = a - life * 1.4;
          float g = band(r, .95, .022) + band(r, .80, .016) + band(r, .46, .014);
          g += step(.80, r) * step(r, .95) * smoothstep(.55, .85, sin(spin * 24.) * sin(spin * 7. + 1.) + .35) * .8;
          vec2 p = vec2(cos(back) * r, sin(back) * r);
          for (int i = 0; i < 6; i++) {
            float t = float(i) * 1.0472;
            g += smoothstep(.013, 0., abs(dot(p, vec2(cos(t), sin(t))) - .40)) * step(r, .80) * .8;
          }
          float grow = smoothstep(0., .22, life) * smoothstep(1., .6, life);
          gl_FragColor = vec4(color * (g * 1.7 + (1. - r) * .22) * grow, 1.);
        } else if (look < 2.5) {
          float n = adenFbm(vUv * 3.2 + seed), body = smoothstep(.95, .35, r + (n - .5) * .7);
          float ember = smoothstep(.56, .7, adenFbm(vUv * 6. + seed)) * (1. - smoothstep(.0, .55, life));
          gl_FragColor = vec4(vec3(.018, .013, .01) + color * ember * 2.4, body * .78 * smoothstep(1., .65, life));
        } else {
          float n = adenFbm(vUv * 4. + seed);
          float rays = pow(abs(sin(a * 9. + n * 3.)), 7.) * smoothstep(1., .1, r);
          float body = smoothstep(1., .55, r + (n - .5) * .5) * (.22 + n * .3);
          gl_FragColor = vec4(color * (rays * .8 + body) * smoothstep(1., .5, life), 1.);
        }
      }`,
  }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = dark ? -5 : 3;
  mesh.raycast = () => {};
  return mesh;
}

/** Tajo en arco con filo claro y cola que se afina. */
export function slashArc(color: number): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { color: { value: new THREE.Color(color) }, life: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      uniform vec3 color; uniform float life; varying vec2 vUv;
      void main() {
        float r = length(vUv), a = atan(vUv.y, vUv.x);
        /* El arco barre de -115° a +115°; la cola se apaga detrás del filo. */
        float head = mix(-2., 2., smoothstep(0., .55, life)), tail = (head - a) / 2.6;
        float body = step(0., tail) * smoothstep(1., 0., tail);
        float inner = mix(.90, .52, body * smoothstep(2.1, .4, abs(a)));
        float blade = smoothstep(inner - .1, .93, r) * smoothstep(1., .94, r) * body;
        float edge = smoothstep(.86, .93, r) * smoothstep(1., .94, r) * body;
        gl_FragColor = vec4((color * blade * 1.5 + mix(color, vec3(1.), .7) * edge * 2.4) * smoothstep(1., .55, life), 1.);
      }`,
  }));
  mesh.raycast = () => {};
  return mesh;
}

/** Columna de luz que se desvanece hacia arriba (curas, subidas, rayos). */
export function lightPillar(color: number, radius: number, height: number): THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial> {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius * .82, radius, height, 24, 1, true).translate(0, height / 2, 0), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { color: { value: new THREE.Color(color) }, life: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      uniform vec3 color; uniform float life; varying vec2 vUv;
      ${NOISE_GLSL}
      void main() {
        float streak = adenNoise(vec2(vUv.x * 26., vUv.y * 1.6 - life * 5.));
        float a = pow(clamp(1. - vUv.y, 0., 1.), 1.7) * (.25 + streak * .9) * smoothstep(0., .15, life) * smoothstep(1., .45, life);
        gl_FragColor = vec4(color * a * 1.1, 1.);
      }`,
  }));
  mesh.raycast = () => {};
  return mesh;
}

/** Rayo quebrado con ramas; cada llamada genera uno distinto. */
export function boltGeometry(height: number, radius: number): THREE.BufferGeometry {
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= 11; i++) {
    const t = i / 11, spread = (1 - t) * .5 + .12;
    points.push(new THREE.Vector3(i === 11 ? 0 : (Math.random() - .5) * 2 * spread, height * (1 - t), i === 11 ? 0 : (Math.random() - .5) * 2 * spread));
  }
  const path = new THREE.CurvePath<THREE.Vector3>();
  for (let i = 1; i < points.length; i++) path.add(new THREE.LineCurve3(points[i - 1], points[i]));
  return new THREE.TubeGeometry(path as unknown as THREE.Curve<THREE.Vector3>, 33, radius, 5, false);
}
