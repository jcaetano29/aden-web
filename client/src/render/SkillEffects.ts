import * as THREE from "three";
import { getSkill } from "@aden/shared";
import { boltGeometry, glowSprite, groundGlyph, hot, lightPillar, slashArc, type GlyphStyle } from "./effectShapes.js";
import { flashLight } from "./WorldLights.js";
import { softSprite } from "./worldShading.js";

const FIRE = new Set(["fireball", "meteor", "tome_meteorite", "tome_hellfire", "tome_flame"]);
const ICE = new Set(["frost_nova", "ice_lance", "tome_ice"]);

interface Vec3 { x: number; y?: number; z: number; }

interface Effect {
  /** avanza el efecto; devuelve false cuando terminó (se limpia). */
  update(dt: number): boolean;
  dispose(): void;
}

/**
 * Efectos visuales de skills (Etapa 17): proyectiles, impactos, chispas de curación,
 * auras de buff y nubes de veneno — procedurales (sin assets). Se disparan por el
 * evento `SkillCast` del server, así se ven en TODOS los clientes. Puramente presentación.
 */
export class SkillEffects {
  private readonly effects: Effect[] = [];

  constructor(private readonly scene: THREE.Scene) {}

  /**
   * Reproduce el VFX de una skill. `caster` = posición del que lanza; `target` =
   * posición del objetivo (o null para heal/buff sobre uno mismo).
   */
  cast(skillId: string, caster: Vec3, target: Vec3 | null, destination?: Vec3): void {
    let skill;
    try { skill = getSkill(skillId); } catch { return; }
    const color = skill.vfxColor ?? 0xffffff;
    const from = new THREE.Vector3(caster.x, 1.2, caster.z);

    // Destello de casteo bajo los pies del lanzador (feedback siempre presente).
    this.push(this.glyph("runa", caster, color, 1.5, 1.7, .6));

    if (skill.dash && destination) {
      this.push(this.streak(caster, destination, color));
      this.push(this.ring(destination, color, .2, 1.8, .6));
      this.push(this.sparkles(destination, color));
    }
    if (skill.type === "dash") {
      this.push(this.sparkles(caster, color));
      return;
    }

    if (skill.type === "heal") {
      const healed = target ?? destination ?? caster;
      this.push(this.sparkles(healed, color, 26));
      this.push(this.pillar(healed, color, 1.1, 3.4, .95));
      flashLight(healed.x, 1.6, healed.z, color, 32, .7);
      return;
    }
    if (skill.type === "buff") {
      if (skill.allyTarget && target) {
        this.push(this.glyph("runa", target, color, 2, 2.2, .8));
        this.push(this.sparkles(target, color));
      }
      this.push(this.glyph("runa", destination ?? caster, color, 2, 2.2, .8));
      this.push(this.pillar(destination ?? caster, color, 1.2, 2.4, .7));
      this.push(this.sparkles(destination ?? caster, color));
      return;
    }
    const to = target ? new THREE.Vector3(target.x, 1.2, target.z) : from;
    if (!target) return;
    if (skillId === "meteor" || skillId === "tome_meteorite") {
      this.push(this.ring(target, color, .4, 1.5, .5));
      this.push(this.projectile(new THREE.Vector3(to.x, 9, to.z), to, color, () => this.hitBurst(target, color, "quemadura", 1.8), "meteor"));
    } else if (skillId === "tome_lightning") {
      this.push(this.lightning(target, color));
      this.hitBurst(target, color);
    } else if (skillId === "frost_nova" || skillId === "tome_twister" || skillId === "tome_hellfire" || skillId === "tome_flame") {
      this.push(this.elementColumn(target, color, skillId));
      this.hitBurst(target, color, FIRE.has(skillId) ? "quemadura" : ICE.has(skillId) ? "escarcha" : undefined, 1.35);
    } else if (skillId === "tome_power_wave") {
      this.push(this.streak(caster, target, color));
      this.push(this.ring(target, color, .2, 1.8, .5));
    } else if (skill.projectile) {
      const shape = ["aimed_shot", "snaring_shot", "piercing_shot", "item_volley"].includes(skillId) ? "arrow"
        : ["ice_lance", "tome_ice"].includes(skillId) ? "ice"
        : skillId === "tome_evil_spirit" ? "spirit" : "orb";
      this.push(this.projectile(from, to, color, () => this.hitBurst(target, color,
        FIRE.has(skillId) ? "quemadura" : ICE.has(skillId) ? "escarcha" : undefined), shape));
    } else if (skill.type === "dot" && target) {
      this.push(this.impact(target, color, 1.3));
      this.push(this.burst(target, color, 8));
    } else if (target) {
      this.push(this.slash(destination ?? caster, target, color, skillId));
      this.hitBurst(target, color);
    }
  }

  /** Impacto completo: destello con luz real, onda, chispas y marca en el suelo. */
  private hitBurst(pos: Vec3, color: number, mark?: GlyphStyle, scale = 1): void {
    this.push(this.impact(pos, color, 1.8 * scale));
    this.push(this.glyph("onda", pos, color, .3, 2.3 * scale, .42));
    this.push(this.burst(pos, color, Math.round(16 * scale), scale));
    if (mark) this.push(this.glyph(mark, pos, color, 1.35 * scale, 1.5 * scale, mark === "quemadura" ? 3.2 : 1.6));
    flashLight(pos.x, (pos.y ?? 1.2) + .5, pos.z, color, 75 * scale, .38);
  }

  update(dt: number): void {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      if (!this.effects[i].update(dt)) {
        this.effects[i].dispose();
        this.effects.splice(i, 1);
      }
    }
  }

  private push(e: Effect): void { this.effects.push(e); }

  // ── Factories ──────────────────────────────────────────────────────────────

  /** Destello en dos capas: núcleo casi blanco y halo del color de la skill. */
  private impact(pos: Vec3, color: number, scaleMax = 1.8): Effect {
    const group = new THREE.Group();
    const halo = glowSprite(color, 1, 1.7, 0), core = glowSprite(color, 1, 4, .75);
    group.add(halo, core);
    group.position.set(pos.x, pos.y ?? 1.2, pos.z);
    this.scene.add(group);
    const dur = 0.34; let t = 0;
    return {
      update: (dt) => {
        t += dt; const k = Math.min(1, t / dur), out = 1 - (1 - k) ** 3;
        halo.scale.setScalar((1 + out * 1.5) * scaleMax);
        core.scale.setScalar((.9 + out * .5) * scaleMax * .55 * (1 - k * .6));
        halo.material.opacity = (1 - k) ** 1.4; core.material.opacity = (1 - k) ** 2.4;
        return t < dur;
      },
      dispose: () => { this.scene.remove(group); halo.material.dispose(); core.material.dispose(); },
    };
  }

  /** Dibujo sobre el suelo que crece de r0 a r1 mientras vive. */
  private glyph(style: GlyphStyle, pos: Vec3, color: number, r0: number, r1: number, dur: number): Effect {
    const mesh = groundGlyph(style, color);
    mesh.position.set(pos.x, style === "quemadura" ? .1 : .13, pos.z);
    mesh.scale.setScalar(r0);
    this.scene.add(mesh);
    let t = 0;
    return {
      update: (dt) => {
        t += dt; const k = Math.min(1, t / dur);
        mesh.material.uniforms.life.value = k;
        mesh.scale.setScalar(r0 + (r1 - r0) * (1 - (1 - k) ** 3));
        return t < dur;
      },
      dispose: () => { this.scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); },
    };
  }

  private pillar(pos: Vec3, color: number, radius: number, height: number, dur: number): Effect {
    const mesh = lightPillar(color, radius, height);
    mesh.position.set(pos.x, .05, pos.z);
    return this.animateMesh(mesh, dur, k => { mesh.material.uniforms.life.value = k; mesh.rotation.y = k * .8; });
  }

  /** Proyectil con núcleo, halo, estela de partículas y una luz que viaja con él. */
  private projectile(from: THREE.Vector3, to: THREE.Vector3, color: number, onArrive: () => void, shape = "orb"): Effect {
    const group = new THREE.Group(), big = shape === "meteor";
    const mat = new THREE.MeshBasicMaterial({ color: hot(color, shape === "arrow" ? 1.6 : 3, .45), fog: false });
    const geometry = shape === "arrow" ? new THREE.ConeGeometry(.07, 1.3, 6)
      : shape === "ice" ? new THREE.OctahedronGeometry(.24)
      : big ? new THREE.IcosahedronGeometry(.55, 1) : new THREE.SphereGeometry(.17, 12, 10);
    const mesh = new THREE.Mesh(geometry, mat);
    if (shape === "arrow") mesh.rotation.x = Math.PI / 2;
    if (shape === "ice") mesh.scale.z = 3.4;
    const halo = glowSprite(color, big ? 4 : shape === "arrow" ? 1.1 : 2, 1.5, .05);
    group.add(mesh, halo);
    group.position.copy(from);
    group.lookAt(to);
    this.scene.add(group);

    const count = big ? 46 : 26, positions = new Float32Array(count * 3).fill(-99), colors = new Float32Array(count * 3);
    const ages = new Float32Array(count).fill(1), drift = new Float32Array(count * 3);
    const trailGeometry = new THREE.BufferGeometry();
    trailGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    trailGeometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const trailMaterial = new THREE.PointsMaterial({ size: big ? 1.5 : .75, map: softSprite(), vertexColors: true, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const trail = new THREE.Points(trailGeometry, trailMaterial);
    trail.frustumCulled = false; trail.raycast = () => {};
    this.scene.add(trail);
    const tint = hot(color, 1.5, .1), light = flashLight(from.x, from.y, from.z, color, big ? 95 : 42, .3);
    const previous = from.clone();

    const dist = from.distanceTo(to);
    const dur = Math.max(0.12, dist / (big ? 20 : 34)), fade = .3; let t = 0; let arrived = false;
    let pulse = 0, next = 0;
    return {
      update: (dt) => {
        t += dt; const k = Math.min(1, t / dur);
        previous.copy(group.position);
        group.position.lerpVectors(from, to, k);
        pulse += dt * 12;
        halo.material.rotation = pulse * .2;
        halo.material.opacity = .85 + Math.sin(pulse * 2.3) * .15;
        if (big) mesh.rotation.x += dt * 7;
        if (shape === "spirit") mesh.position.x = halo.position.x = Math.sin(pulse) * .3;
        if (!arrived) {
          light.position.copy(group.position); light.age = 0;
          for (let i = 0; i < 4; i++) {
            const n = next++ % count, u = i / 4;
            positions[n * 3] = previous.x + (group.position.x - previous.x) * u;
            positions[n * 3 + 1] = previous.y + (group.position.y - previous.y) * u;
            positions[n * 3 + 2] = previous.z + (group.position.z - previous.z) * u;
            for (let c = 0; c < 3; c++) drift[n * 3 + c] = (Math.random() - .5) * (big ? 2.4 : 1.1);
            ages[n] = 0;
          }
        }
        for (let n = 0; n < count; n++) {
          ages[n] = Math.min(1, ages[n] + dt / fade);
          const glow = (1 - ages[n]) ** 2;
          colors[n * 3] = tint.r * glow; colors[n * 3 + 1] = tint.g * glow; colors[n * 3 + 2] = tint.b * glow;
          for (let c = 0; c < 3; c++) positions[n * 3 + c] += drift[n * 3 + c] * dt;
        }
        trailGeometry.getAttribute("position").needsUpdate = trailGeometry.getAttribute("color").needsUpdate = true;
        if (k >= 1 && !arrived) { arrived = true; group.visible = false; onArrive(); }
        return t < dur + fade;
      },
      dispose: () => {
        this.scene.remove(group, trail); mesh.geometry.dispose(); mat.dispose(); halo.material.dispose();
        trailGeometry.dispose(); trailMaterial.dispose();
      },
    };
  }

  private animateMesh(mesh: THREE.Mesh, duration: number, animate: (k: number) => void): Effect {
    this.scene.add(mesh);
    let age = 0;
    return {
      update: dt => { age += dt; const k = Math.min(1, age / duration); animate(k); return k < 1; },
      dispose: () => { this.scene.remove(mesh); mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); },
    };
  }

  private material(color: number): THREE.MeshBasicMaterial {
    return new THREE.MeshBasicMaterial({ color: hot(color, 1.8, .15), fog: false, transparent: true, opacity: .8, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
  }

  private slash(caster: Vec3, target: Vec3, color: number, id: string): Effect {
    const stab = ["backstab", "assassinate", "shadowstep"].includes(id);
    const shield = id === "shield_bash" || id === "shield_charge";
    const angle = Math.atan2(target.z - caster.z, target.x - caster.x);
    if (stab) return this.streak(caster, target, color);
    if (shield) {
      const mesh = groundGlyph("onda", color);
      mesh.rotation.set(0, Math.PI / 2 - angle, 0);
      return this.animateMesh(mesh, .35, k => {
        mesh.position.set(caster.x + (target.x - caster.x) * k, 1.2, caster.z + (target.z - caster.z) * k);
        mesh.scale.setScalar(.6 + k * .9); mesh.material.uniforms.life.value = k;
      });
    }
    // El arco queda entre los dos y barre en dirección al golpe, apenas inclinado.
    const mesh = slashArc(color);
    const reach = Math.min(1.1, Math.hypot(target.x - caster.x, target.z - caster.z) * .5);
    mesh.position.set(caster.x + Math.cos(angle) * reach, 1.15, caster.z + Math.sin(angle) * reach);
    mesh.rotation.set(-Math.PI / 2, .22, -angle, "YXZ");
    mesh.scale.y = Math.random() < .5 ? 1 : -1;
    return this.animateMesh(mesh, .34, k => { mesh.material.uniforms.life.value = k; });
  }

  private streak(from: Vec3, to: Vec3, color: number): Effect {
    const a = new THREE.Vector3(from.x, .8, from.z), b = new THREE.Vector3(to.x, .8, to.z);
    const mat = this.material(color);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(.08, .3, Math.max(.1, a.distanceTo(b)), 8), mat);
    mesh.position.copy(a).add(b).multiplyScalar(.5);
    const direction = b.clone().sub(a);
    if (direction.lengthSq() > 0) mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    return this.animateMesh(mesh, .45, k => { mat.opacity = (1 - k) * .8; mesh.scale.x = mesh.scale.z = 1 + k; });
  }

  private lightning(pos: Vec3, color: number): Effect {
    const core = new THREE.MeshBasicMaterial({ color: hot(color, 5, .7), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const mesh = new THREE.Mesh(boltGeometry(9, .055), core);
    const branch = new THREE.Mesh(boltGeometry(5, .025), core);
    branch.position.set(.5, 0, .2); branch.rotation.z = .28;
    const ground = glowSprite(color, 3.4, 2.4, .3); ground.position.y = .4;
    mesh.add(branch, ground);
    mesh.position.set(pos.x, 0, pos.z);
    let redraw = 0;
    const effect = this.animateMesh(mesh, .42, k => {
      // Dos descargas más con otra forma antes de apagarse.
      if (k > (redraw + 1) * .28 && redraw < 2) { redraw++; mesh.geometry.dispose(); mesh.geometry = boltGeometry(9, .045); mesh.rotation.y = redraw * 2; }
      core.opacity = (1 - k) * (.45 + .55 * Math.abs(Math.sin(k * 34))); ground.material.opacity = 1 - k;
    });
    return { update: effect.update, dispose: () => { effect.dispose(); branch.geometry.dispose(); ground.material.dispose(); } };
  }

  private elementColumn(pos: Vec3, color: number, id: string): Effect {
    if (id === "frost_nova") return this.iceSpikes(pos, color);
    if (id !== "tome_twister") return this.fireColumn(pos, color);
    const mat = this.material(color);
    const points = Array.from({ length: 65 }, (_, i) => {
      const t = i / 64, angle = t * Math.PI * 8, r = .3 + t * .95;
      return new THREE.Vector3(Math.cos(angle) * r, t * 3.2, Math.sin(angle) * r);
    });
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 90, .07, 5, false), mat);
    mesh.position.set(pos.x, 0, pos.z);
    this.push(this.pillar(pos, color, 1.1, 3.4, .8));
    return this.animateMesh(mesh, .8, k => {
      mesh.rotation.y = -k * Math.PI * 5;
      mesh.scale.setScalar(Math.sin(Math.min(1, k * 1.4) * Math.PI / 2) * .95 + .05);
      mat.opacity = (1 - k) * .7;
    });
  }

  /** Corona de cristales que brota del suelo y se quiebra. */
  private iceSpikes(pos: Vec3, color: number): Effect {
    const material = new THREE.MeshStandardMaterial({ color: 0x9fd2ee, emissive: new THREE.Color(color), emissiveIntensity: .22, roughness: .16,
      transparent: true, opacity: .92, flatShading: true });
    const spikes = new THREE.InstancedMesh(new THREE.ConeGeometry(.24, 1.7, 5).translate(0, .85, 0), material, 13);
    spikes.position.set(pos.x, 0, pos.z); spikes.frustumCulled = false; spikes.castShadow = true;
    const pose = new THREE.Object3D(), seeds = Array.from({ length: 13 }, () => Math.random());
    const effect = this.animateMesh(spikes, .95, k => {
      const rise = 1 - (1 - Math.min(1, k * 5)) ** 3, sink = Math.max(0, k - .72) / .28;
      seeds.forEach((seed, i) => {
        const angle = i * 2.39996 + seed * .5, radius = i === 0 ? 0 : .45 + (i % 3) * .42;
        pose.position.set(Math.cos(angle) * radius, -sink * 1.4, Math.sin(angle) * radius);
        pose.rotation.set(Math.sin(angle) * radius * .42, angle, -Math.cos(angle) * radius * .42);
        const size = (i === 0 ? 1.35 : .55 + seed * .5) * Math.max(.001, rise);
        pose.scale.set(size, size, size); pose.updateMatrix(); spikes.setMatrixAt(i, pose.matrix);
      });
      spikes.instanceMatrix.needsUpdate = true; material.opacity = .92 * (1 - sink);
    });
    return { update: effect.update, dispose: () => { effect.dispose(); spikes.dispose(); } };
  }

  /** Llamarada: partículas que suben, se achican y se enfrían. */
  private fireColumn(pos: Vec3, color: number): Effect {
    const count = 44, positions = new Float32Array(count * 3), colors = new Float32Array(count * 3);
    const seeds = Array.from({ length: count }, () => ({ a: Math.random() * 6.283, r: Math.sqrt(Math.random()) * .95, delay: Math.random() * .35, rise: 2.2 + Math.random() * 2.4 }));
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const material = new THREE.PointsMaterial({ size: 1.35, map: softSprite(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const points = new THREE.Points(geometry, material);
    points.position.set(pos.x, .1, pos.z); points.frustumCulled = false; points.raycast = () => {};
    this.scene.add(points);
    const young = hot(color, 1.5, .45), old = hot(color, .5); const tint = new THREE.Color();
    const dur = .95; let t = 0;
    const step = (dt: number) => {
      t += dt;
      seeds.forEach((s, i) => {
        const k = THREE.MathUtils.clamp((t / dur - s.delay) / .6, 0, 1), pull = 1 - k * .7;
        positions[i * 3] = Math.cos(s.a + k * 1.8) * s.r * pull; positions[i * 3 + 1] = k * s.rise; positions[i * 3 + 2] = Math.sin(s.a + k * 1.8) * s.r * pull;
        tint.copy(young).lerp(old, k).multiplyScalar(k <= 0 ? 0 : (1 - k) * .8);
        tint.toArray(colors, i * 3);
      });
      geometry.getAttribute("position").needsUpdate = geometry.getAttribute("color").needsUpdate = true;
      return t < dur;
    };
    step(0);
    return { update: step, dispose: () => { this.scene.remove(points); geometry.dispose(); material.dispose(); } };
  }

  /** Chispas que salen disparadas hacia afuera con gravedad (impacto de golpe). */
  private burst(pos: Vec3, color: number, n: number, scale = 1): Effect {
    const positions = new Float32Array(n * 3);
    const vx = new Float32Array(n), vy = new Float32Array(n), vz = new Float32Array(n);
    const cy = pos.y ?? 1.2;
    for (let i = 0; i < n; i++) {
      positions[i * 3] = pos.x; positions[i * 3 + 1] = cy; positions[i * 3 + 2] = pos.z;
      const a = Math.random() * Math.PI * 2; const sp = (2.5 + Math.random() * 3.5) * scale;
      vx[i] = Math.cos(a) * sp; vy[i] = 1.5 + Math.random() * 3; vz[i] = Math.sin(a) * sp;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color: hot(color, 2.6, .3), map: softSprite(), fog: false, size: 0.42, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false });
    const pts = new THREE.Points(geo, mat);
    this.scene.add(pts);
    const dur = 0.55; let t = 0;
    const attr = geo.getAttribute("position") as THREE.BufferAttribute;
    return {
      update: (dt) => {
        t += dt;
        for (let i = 0; i < n; i++) {
          vy[i] -= 9 * dt; // gravedad
          attr.setX(i, attr.getX(i) + vx[i] * dt);
          attr.setY(i, Math.max(0.05, attr.getY(i) + vy[i] * dt));
          attr.setZ(i, attr.getZ(i) + vz[i] * dt);
        }
        attr.needsUpdate = true;
        mat.opacity = Math.max(0, 1 - t / dur);
        return t < dur;
      },
      dispose: () => { this.scene.remove(pts); geo.dispose(); mat.dispose(); },
    };
  }

  /** Onda plana que se expande y se desvanece. */
  private ring(pos: Vec3, color: number, r0: number, r1: number, dur: number): Effect {
    return this.glyph("onda", pos, color, r0, r1, dur);
  }

  /** Chispas que ascienden (curación / buff). */
  private sparkles(pos: Vec3, color: number, N = 18): Effect {
    const positions = new Float32Array(N * 3);
    const vel = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = Math.random() * Math.PI * 2; const r = Math.random() * 0.8;
      positions[i * 3] = pos.x + Math.cos(a) * r;
      positions[i * 3 + 1] = 0.3 + Math.random() * 0.5;
      positions[i * 3 + 2] = pos.z + Math.sin(a) * r;
      vel[i] = 1.5 + Math.random() * 1.5;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color: hot(color, 2.2, .25), map: softSprite(), fog: false, size: 0.5, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false });
    const pts = new THREE.Points(geo, mat);
    this.scene.add(pts);
    const dur = 0.7; let t = 0;
    const attr = geo.getAttribute("position") as THREE.BufferAttribute;
    return {
      update: (dt) => {
        t += dt;
        for (let i = 0; i < N; i++) attr.setY(i, attr.getY(i) + vel[i] * dt);
        attr.needsUpdate = true;
        mat.opacity = 1 - t / dur;
        return t < dur;
      },
      dispose: () => { this.scene.remove(pts); geo.dispose(); mat.dispose(); },
    };
  }
}
