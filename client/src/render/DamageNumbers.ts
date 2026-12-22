import * as THREE from "three";
import { CSS2DObject } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import { FONT_DISPLAY } from "./theme.js";
import type { DamagePerspective } from './combatFeedback.js';
import { reducedMotionPreference } from './motionPreference.js';

const LIFETIME_MS = 1000;
const MAX_LABELS = 48;
const POP_MS = 150;

interface ActiveNumber {
  obj: CSS2DObject;
  content: HTMLDivElement;
  bornAt: number;
  baseY: number;
  anchor: THREE.Vector3;
  quiet: boolean;
}

export interface DamageNumberOptions {
  perspective?: DamagePerspective;
  periodic?: boolean;
}

/** CSS2D owns the anchor transform; impact animation belongs to its child. */
export class DamageNumbers {
  private readonly active: ActiveNumber[] = [];
  private readonly reducedMotion = reducedMotionPreference();

  constructor(private readonly scene: THREE.Scene) {}

  private place(content: HTMLDivElement, worldPos: THREE.Vector3, quiet = false): void {
    if (this.active.length >= MAX_LABELS) {
      // Crowds must not evict the player's meaningful impacts with ambient ticks.
      if (quiet) return;
      const quietIndex = this.active.findIndex(label => label.quiet);
      this.scene.remove(this.active.splice(quietIndex < 0 ? 0 : quietIndex, 1)[0].obj);
    }
    const nearby = this.active.filter(n => n.anchor.distanceToSquared(worldPos) < 1).length;
    const anchor = document.createElement('div');
    anchor.style.pointerEvents = 'none';
    anchor.appendChild(content);
    const obj = new CSS2DObject(anchor);
    obj.position.copy(worldPos);
    obj.position.x += ((nearby % 3) - 1) * .42;
    obj.position.y += (nearby % 5) * .28;
    content.style.transform = `scale(${this.reducedMotion.matches || quiet ? 1 : 1.35})`;
    this.scene.add(obj);
    this.active.push({ obj, content, bornAt: performance.now(), baseY: obj.position.y, anchor: worldPos.clone(), quiet });
  }

  spawn(worldPos: THREE.Vector3, amount: number, options: DamageNumberOptions = {}): void {
    if (!Number.isFinite(amount) || amount <= 0) return;
    const n = Math.max(1, Math.round(amount));
    const perspective = options.perspective ?? 'outgoing';
    const quiet = options.periodic === true || perspective === 'nearby';
    const heavy = n >= 40 && !quiet;
    const incoming = perspective === 'incoming';
    const size = quiet ? 16 : heavy ? 34 : 25;
    const color = incoming ? '#ff8b83' : perspective === 'nearby' ? '#d5d9dc' : heavy ? '#fff0b8' : '#f7d979';
    const glow = quiet ? '' : `,0 0 ${heavy ? 12 : 7}px ${incoming ? '#ae302b99' : '#c38b3577'}`;
    const content = document.createElement('div');
    content.textContent = `${incoming ? '−' : ''}${n}`;
    content.style.cssText = `color:${color};font-family:${FONT_DISPLAY};font-weight:700;font-size:${size}px;` +
      `text-shadow:0 2px 3px #000,0 0 3px #000${glow};white-space:nowrap;transform-origin:center;`;
    this.place(content, worldPos, quiet);
  }

  /** Muestra un texto personalizado (ej: "¡Esquivado!") en una posición. */
  spawnText(worldPos: THREE.Vector3, text: string, color: string) {
    const el = document.createElement("div");
    el.textContent = text;
    el.style.cssText =
      `color:${color};font-family:${FONT_DISPLAY};font-weight:700;font-size:17px;` +
      "text-shadow:0 2px 3px #000,0 0 4px #000;pointer-events:none;white-space:nowrap;transform-origin:center;";
    this.place(el, worldPos);
  }

  /** Anima la subida/desvanecido y auto-remueve los números vencidos. Llamar en el render loop. */
  update(_dt: number) {
    if (this.active.length === 0) return;
    const now = performance.now();
    for (let i = this.active.length - 1; i >= 0; i--) {
      const n = this.active[i];
      const t = (now - n.bornAt) / LIFETIME_MS;
      if (t >= 1) {
        this.scene.remove(n.obj);
        this.active.splice(i, 1);
        continue;
      }
      const still = this.reducedMotion.matches;
      n.obj.position.y = n.baseY + (still ? 0 : (n.quiet ? .7 : 1.35) * t);
      // Hold legibility before fading; ordinary impacts need no continuous pulse.
      n.content.style.opacity = String((n.quiet ? .82 : 1) * (1 - Math.max(0, (t - .35) / .65)));
      const age = now - n.bornAt;
      const scale = still || n.quiet || age >= POP_MS ? 1 : 1.35 - .35 * age / POP_MS;
      n.content.style.transform = `scale(${scale})`;
    }
  }
}
