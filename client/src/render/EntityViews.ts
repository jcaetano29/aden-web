import {appearanceFromSave,appearanceKey,type CharacterAppearanceV1} from '@aden/shared';
import * as THREE from "three";
import { CharacterFactory } from "./CharacterFactory.js";
import { MonsterMaterial } from "./MonsterMaterial.js";
import { CharacterView, type ServerState } from "./CharacterView.js";
import { Nameplates } from "./Nameplates.js";
import { HealthBar } from "./HealthBar.js";
import { isBoss, isMiniBoss, scaleForTemplate, getTemplate, tintForTemplate, ATTACK_RANGE } from "@aden/shared";
import type { PlayerSnapshot, MobSnapshot } from "../net/NetworkClient.js";

const MOB_HP_BAR_Y = 2.2; // altura aprox. de la cabeza, para posicionar los damage numbers
const PLAYER_HP_BAR_Y = 2.2; // misma altura aprox. (modelos KayKit de escala similar)

// Shared RingGeometry para los telegraphs: reutilizado entre todos los mobs
const TELEGRAPH_RING_GEOMETRY = new THREE.RingGeometry(ATTACK_RANGE * 0.82, ATTACK_RANGE, 32);

/** Texto del nameplate de un jugador: "[TAG] Nombre" si tiene guildTag, si no sólo "Nombre". */
function nameplateText(name: string, guildTag?: string): string {
  return guildTag ? `[${guildTag}] ${name}` : name;
}

/**
 * Aplica un tinte (multiply, hex) a TODOS los materiales de un modelo, dándole
 * identidad de variante de zona sin modelos nuevos (Etapa 11). Los materiales se
 * CLONAN por instancia antes de mutar: `cloneSkeleton` comparte materiales entre
 * clones, así que mutar el original repintaría a todas las demás instancias (y al
 * modelo base). Cada canal de color se multiplica por el tinte.
 */
function applyTint(root: THREE.Object3D, tint: number): void {
  // Los dragones ya traen una paleta por criatura.
  if (root.userData.ownPalette) return;
  const c = new THREE.Color(tint);
  // Las criaturas esculpidas tienen valores realistas: el tinte cambia el matiz sin
  // oscurecerlas (los valores originales eran para modelos mucho más claros).
  const hue = c.clone().multiplyScalar(1 / Math.max(c.r, c.g, c.b, .001)).lerp(new THREE.Color(0xffffff), .5);
  const tintOne = (m: THREE.Material): THREE.Material => {
    const cloned = m.clone() as THREE.MeshStandardMaterial;
    if (cloned.color) cloned.color.multiply(cloned instanceof MonsterMaterial ? hue : c);
    return cloned;
  };
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    mesh.material = Array.isArray(mesh.material)
      ? mesh.material.map(tintOne)
      : tintOne(mesh.material);
  });
}

/** Mantiene sincronizadas las vistas de personajes con el mapa de jugadores del estado. */
export class EntityViews {
  private readonly views = new Map<string, CharacterView>();
  private selfLevel = 1;
  private readonly mobDefinitions = new Map<string, {name:string; level:number; rank:string}>();
  setSelfLevel(level: number): void {
    if (this.selfLevel === level) return;
    this.selfLevel = level;
    for (const [id, mob] of this.mobDefinitions) this.nameplates.setEnemy(id, mob.name, mob.level, mob.rank, level);
  }
  private readonly mobViews = new Map<string, CharacterView>();
  /** root Object3D del mob -> mobId, para resolver hits de raycast (R-E2b1-5). */
  private readonly mobRootToId = new Map<THREE.Object3D, string>();
  /** root Object3D del jugador -> sessionId, para resolver hits de raycast al targetear otro jugador (PvP). */
  private readonly playerRootToId = new Map<THREE.Object3D, string>();
  /** mobId -> ¿muerto? (del snapshot sincronizado); usado para excluir corpses del targeting. */
  private readonly mobDead = new Map<string, boolean>();
  /** mobId -> barra de HP (CSS2D) flotando sobre el mob. */
  private readonly mobHealthBars = new Map<string, HealthBar>();
  /** mobId -> anillo de telegraph (viento-up). */
  private readonly mobTelegraphRings = new Map<string, THREE.Mesh>();
  /** playerId -> ¿muerto? (del snapshot sincronizado); detecta la transición dead->false (respawn) para salir de la pose de muerte. */
  private readonly playerDead = new Map<string, boolean>();
  /** playerId -> guildTag actual (del snapshot sincronizado); detecta cambios para refrescar el texto del nameplate. */
  private readonly playerGuildTag = new Map<string, string>();
  /** playerId -> título lucido actual; detecta cambios para refrescar la línea de título. */
  private readonly playerTitle = new Map<string, string>();
  /** Base class model and currently rendered model for equipment-driven appearances. */
  private readonly playerIdentity = new Map<string,{className:string;appearance:CharacterAppearanceV1}>();
  private readonly playerVisualModel = new Map<string, string>();
  private currentTargetId: string | null = null;
  private selfId: string | null = null;
  private telegraphT = 0;
  /** Mapa actual del jugador local: sólo se renderizan/targetean entidades de este mapa (Etapa 15). */
  private currentMapId = "pueblo";
  private readonly playerMap = new Map<string, string>();
  private readonly mobMap = new Map<string, string>();

  constructor(
    private readonly scene: THREE.Scene,
    private readonly factory: CharacterFactory,
    private readonly nameplates: Nameplates,
  ) {}

  add(id: string, isSelf: boolean, modelName: string, snap: PlayerSnapshot) {
    const visualModel=this.visualKey(id,snap,modelName);
    const identity=this.playerIdentity.get(id)!;
    const view=new CharacterView(snap.appearanceModel?this.factory.create(snap.appearanceModel):this.factory.createHero(identity.className,identity.appearance));
    view.initializeState(snap);
    view.setEquipment(snap.equipment??{});
    this.scene.add(view.object);
    this.views.set(id, view);
    this.playerRootToId.set(view.object, id);
    this.nameplates.add(id, nameplateText(snap.name, snap.guildTag), view.object, undefined, snap.title ?? "");
    this.playerDead.set(id, snap.dead);
    this.playerGuildTag.set(id, snap.guildTag ?? "");
    this.playerTitle.set(id, snap.title ?? "");
    this.playerVisualModel.set(id, visualModel);
    this.playerMap.set(id, snap.mapId ?? "");
    view.object.visible = (snap.mapId ?? "") === this.currentMapId || isSelf;
    if (isSelf) {
      this.selfId = id;
      view.addSelfRing();
    }
  }

  update(id: string, state: PlayerSnapshot) {
    if(!this.views.has(id))return;
    const desiredModel=this.visualKey(id,state);
    if (desiredModel && desiredModel !== this.playerVisualModel.get(id)) this.replacePlayerVisual(id, desiredModel, state);
    this.views.get(id)?.setServerState(state);
    this.views.get(id)?.setEquipment(state.equipment??{});
    // Respawn (dead vuelve a false): restaurar la pose de idle/walk clavada
    // por playOnce("death") (mismo enfoque que updateMob para los mobs).
    const wasDead = this.playerDead.get(id) ?? false;
    this.playerDead.set(id, state.dead);
    if (wasDead && !state.dead) {
      this.views.get(id)?.respawn(state);
      if(this.currentTargetId===id)this.views.get(id)?.addTargetRing();
    }
    // Refrescar el texto del nameplate si cambió el guildTag (crear/unirse/salir de guild).
    const prevTag = this.playerGuildTag.get(id) ?? "";
    const newTag = state.guildTag ?? "";
    if (prevTag !== newTag) {
      this.playerGuildTag.set(id, newTag);
      this.nameplates.setText(id, nameplateText(state.name, newTag));
    }
    // Refrescar la línea de título si cambió (equipar/ganar un logro).
    const prevTitle = this.playerTitle.get(id) ?? "";
    const newTitle = state.title ?? "";
    if (prevTitle !== newTitle) {
      this.playerTitle.set(id, newTitle);
      this.nameplates.setTitle(id, newTitle);
    }
    // Etapa 15: visibilidad por mapa (el self siempre visible).
    const newMap = state.mapId ?? "";
    this.playerMap.set(id, newMap);
    this.views.get(id)?.object && (this.views.get(id)!.object.visible = newMap === this.currentMapId || id === this.selfId);
  }

  remove(id: string) {
    const view = this.views.get(id);
    if (view) {
      this.nameplates.remove(id);
      this.scene.remove(view.object);
      this.playerRootToId.delete(view.object);
      view.dispose();
      this.views.delete(id);
    }
    this.playerDead.delete(id);
    this.playerGuildTag.delete(id);
    this.playerTitle.delete(id);
    this.playerIdentity.delete(id);
    this.playerVisualModel.delete(id);
    this.playerMap.delete(id);
    if (this.currentTargetId === id) this.currentTargetId = null;
  }

  private visualKey(id:string,state:PlayerSnapshot,modelName?:string):string {
    const previous=this.playerIdentity.get(id),className=state.className??previous?.className??modelName?.replace('_Female','').toLowerCase()??'knight';
    const saved=state.appearance??(previous?.appearance?{...previous.appearance,...(state.gender?{gender:state.gender}:{})}:undefined);
    const appearance=appearanceFromSave(saved,className,state.gender??(modelName?.endsWith('_Female')?'female':'male'));
    this.playerIdentity.set(id,{className,appearance});return state.appearanceModel?`transform:${state.appearanceModel}`:`hero:${className}:${appearanceKey(appearance)}`;
  }
  private replacePlayerVisual(id: string, modelName: string, state: PlayerSnapshot): void {
    const previous = this.views.get(id);
    if (!previous) return;
    const wasSelf = id === this.selfId;
    const wasTarget = id === this.currentTargetId;
    const identity=this.playerIdentity.get(id)!;
    const next=new CharacterView(state.appearanceModel?this.factory.create(state.appearanceModel):this.factory.createHero(identity.className,identity.appearance));
    next.initializeState(state,previous.object.rotation,previous.elapsedDeathTime);next.setEquipment(state.equipment??{});
    this.nameplates.remove(id);
    this.scene.remove(previous.object);
    this.playerRootToId.delete(previous.object);
    previous.dispose();


    next.object.visible = (state.mapId ?? "") === this.currentMapId || wasSelf;
    this.scene.add(next.object);
    this.views.set(id, next);
    this.playerRootToId.set(next.object, id);
    if (wasSelf) next.addSelfRing();
    if (wasTarget && !state.dead) next.addTargetRing();
    this.nameplates.add(id, nameplateText(state.name, state.guildTag), next.object, undefined, state.title ?? "");
    this.playerVisualModel.set(id, modelName);
  }

  addMob(id: string, modelName: string, templateId: string, snap: MobSnapshot) {
    const view = new CharacterView(this.factory.createMob(modelName,templateId));
    view.snapTo(snap.x, snap.z);
    view.setServerState(snap);
    view.object.scale.setScalar(scaleForTemplate(templateId));
    // Etapa 11: tinte por variante de zona (musgoso/cripta/ceniza) sobre el modelo base.
    const tint = tintForTemplate(templateId);
    if (tint !== undefined && !isBoss(templateId)) applyTint(view.object, tint);
    this.scene.add(view.object);
    this.mobViews.set(id, view);
    this.mobRootToId.set(view.object, id);
    this.mobDead.set(id, snap.dead);
    this.mobMap.set(id, snap.mapId ?? "");
    if (snap.dead) view.playOnce("death");
    view.object.visible = (snap.mapId ?? "") === this.currentMapId;

    const def = getTemplate(templateId);
    const details = {name:def.name, level:snap.level ?? def.level, rank:snap.rank ?? def.rank};
    this.mobDefinitions.set(id, details);
    this.nameplates.add(id, def.name, view.object);
    this.nameplates.setEnemy(id, details.name, details.level, details.rank, this.selfLevel);

    const bar = new HealthBar();
    bar.attach(view.object);
    bar.update(snap.hp, snap.maxHp);
    bar.setVisible(!snap.dead);
    this.mobHealthBars.set(id, bar);

    // Telegraph ring (wind-up visual): glow rojo aditivo que avisa el golpe inminente.
    const ring = new THREE.Mesh(
      TELEGRAPH_RING_GEOMETRY,
      new THREE.MeshBasicMaterial({
        color: 0xff3020,
        transparent: true,
        opacity: 0.6,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    ring.renderOrder = 2;
    ring.visible = false;
    view.object.add(ring);
    this.mobTelegraphRings.set(id, ring);
  }

  updateMob(id: string, snap: MobSnapshot) {
    const details = this.mobDefinitions.get(id);
    if (details) this.nameplates.setEnemy(id, details.name, details.level, details.rank, this.selfLevel);
    if (snap.channeling && !snap.dead) this.nameplates.setTitle(id, 'Canalizando · activá un anclaje o escapá');
    this.mobViews.get(id)?.setServerState(snap);
    this.mobHealthBars.get(id)?.update(snap.hp, snap.maxHp);
    const wasDead = this.mobDead.get(id) ?? false;
    this.mobDead.set(id, snap.dead);
    // State patches also drive death (e.g. joining after the Death event).
    if (snap.dead) {
      this.mobViews.get(id)?.playOnce("death");
      this.mobHealthBars.get(id)?.setVisible(false);
    }
    // Si el mob objetivo acaba de morir, el server ya no aceptará/mantendrá
    // este target: limpiamos el resaltado de inmediato en vez de esperar al
    // evento Death (que además puede no estar cableado aún, ver Task 6).
    if (!wasDead && snap.dead && this.currentTargetId === id) {
      this.setTargetHighlight(null);
    }
    // Respawn (hp vuelve, dead pasa a false): restaurar barra y salir de la
    // pose de muerte clavada por playOnce("death").
    if (wasDead && !snap.dead) {
      this.mobHealthBars.get(id)?.setVisible(true);
      this.mobViews.get(id)?.respawn(snap);
    }
    // Telegraph ring: mostrar si hay wind-up activo
    const ring = this.mobTelegraphRings.get(id);
    if (ring) {
      ring.visible = !snap.dead && snap.windupMs > 0;
    }
  }

  removeMob(id: string) {
    this.mobDefinitions.delete(id);
    const view = this.mobViews.get(id);
    if (view) {
      this.scene.remove(view.object);
      this.mobRootToId.delete(view.object);
      view.dispose();
      this.mobViews.delete(id);
    }
    this.nameplates.remove(id);
    this.mobHealthBars.get(id)?.remove();
    this.mobHealthBars.delete(id);
    // Telegraph ring cleanup (dispose material only; geometry is shared)
    const ring = this.mobTelegraphRings.get(id);
    if (ring) {
      const material = ring.material;
      if (material instanceof THREE.Material) {
        material.dispose();
      }
      ring.removeFromParent();
      this.mobTelegraphRings.delete(id);
    }
    this.mobDead.delete(id);
    this.mobMap.delete(id);
    if (this.currentTargetId === id) this.currentTargetId = null;
  }

  /** Feedback visual de un hit de daño sobre un mob: animación "hit" en el mob. */
  onMobDamage(mobId: string) {
    this.mobViews.get(mobId)?.playOnce("hit");
  }

  /** Animación de muerte + ocultar la barra de HP (el mob sigue en `mobViews` hasta el respawn). */
  onMobDeath(mobId: string) {
    this.mobViews.get(mobId)?.playOnce("death");
    this.mobHealthBars.get(mobId)?.setVisible(false);
    this.mobDead.set(mobId, true);
    const ring = this.mobTelegraphRings.get(mobId);
    if (ring) ring.visible = false;
    if (this.currentTargetId === mobId) this.setTargetHighlight(null);
  }

  /** Posición de mundo aprox. de la cabeza del mob, para anclar damage numbers. */
  mobWorldPosition(mobId: string): THREE.Vector3 | null {
    const view = this.mobViews.get(mobId);
    if (!view || !view.object.visible) return null;
    const p = view.object.position;
    return new THREE.Vector3(p.x, p.y + (view.object.userData.visualHeight ?? MOB_HP_BAR_Y) * view.object.scale.y + 0.2, p.z);
  }

  /** ¿Existe una vista de mob con este id? (para rutear Damage/Death: mob vs. jugador). */
  hasMob(id: string): boolean {
    return this.mobViews.has(id);
  }

  /** ¿Existe una vista de jugador con este id? (para rutear Damage/Death: mob vs. jugador). */
  hasPlayer(id: string): boolean {
    return this.views.has(id);
  }

  /** Feedback visual de un hit de daño sobre un jugador (propio u otro): animación "hit". */
  onPlayerDamage(playerId: string) {
    this.views.get(playerId)?.playOnce("hit");
  }

  /** Animación de muerte de un jugador (propio u otro). El respawn (dead->false) restaura idle en `update`. */
  onPlayerDeath(playerId: string) {
    this.views.get(playerId)?.playOnce("death");
    if (this.currentTargetId === playerId) this.setTargetHighlight(null);
  }

  /** Posición de mundo aprox. de la cabeza del jugador, para anclar damage numbers. */
  playerWorldPosition(playerId: string): THREE.Vector3 | null {
    const view = this.views.get(playerId);
    if (!view || !view.object.visible) return null;
    const p = view.object.position;
    return new THREE.Vector3(p.x, p.y + (view.object.userData.visualHeight ?? PLAYER_HP_BAR_Y) * view.object.scale.y + 0.2, p.z);
  }

  /**
   * Reproduce la animación "attack" en la vista del atacante de un evento
   * Damage, resolviendo `attackerId` contra mobs y jugadores (puede ser
   * cualquiera de los dos: un mob atacando al jugador, o el jugador/otro
   * jugador atacando a un mob). No-op si falta el id o no hay vista.
   */
  playAttackerAnim(attackerId?: string) {
    if (!attackerId) return;
    const mobView = this.mobViews.get(attackerId);
    if (mobView) {
      mobView.playOnce("attack");
      return;
    }
    this.views.get(attackerId)?.playOnce("attack");
  }

  /**
   * Objetos raycasteables de mobs (roots) y resolutor hit->mobId. Excluye
   * mobs muertos: quedan en `mobViews` durante toda la ventana de respawn
   * (el server no los borra del estado, sólo pone `dead=true`), así que sin
   * este filtro un click sobre un cadáver dispararía `onPickMob` con un id
   * que el server va a rechazar (su handler exige `!mob.dead`), dejando el
   * resaltado del cliente desincronizado del `targetId` real del server.
   * `idOf` sube por `.parent` desde el objeto golpeado (p.ej. una SkinnedMesh
   * hija) hasta encontrar el root registrado en `mobRootToId` (ver R-E2b1-5),
   * y también descarta el id si resulta estar muerto (defensa adicional).
   */
  raycastTargets(): { objects: THREE.Object3D[]; idOf: (o: THREE.Object3D) => string | null } {
    const objects = [...this.mobViews.entries()]
      .filter(([id]) => !this.mobDead.get(id) && (this.mobMap.get(id) ?? "") === this.currentMapId)
      .map(([, v]) => v.object);
    const idOf = (o: THREE.Object3D): string | null => {
      let cur: THREE.Object3D | null = o;
      while (cur) {
        const id = this.mobRootToId.get(cur);
        if (id) return (this.mobDead.get(id) || (this.mobMap.get(id) ?? "") !== this.currentMapId) ? null : id;
        cur = cur.parent;
      }
      return null;
    };
    return { objects, idOf };
  }

  /**
   * Objetos raycasteables de OTROS jugadores (root) y resolutor hit->sessionId,
   * para permitir targetear jugadores en PvP (mismo patrón que raycastTargets()
   * para mobs). Excluye al propio jugador (self) y a jugadores muertos: el
   * server rechaza SetTarget contra sí mismo o contra un jugador muerto
   * (`msg.targetId !== client.sessionId && !!other && !other.dead`), así que
   * un click sobre uno de esos casos no debe ni intentarlo.
   */
  raycastPlayerTargets(): { objects: THREE.Object3D[]; idOf: (o: THREE.Object3D) => string | null } {
    const objects = [...this.views.entries()]
      .filter(([id]) => id !== this.selfId && !this.playerDead.get(id) && (this.playerMap.get(id) ?? "") === this.currentMapId)
      .map(([, v]) => v.object);
    const idOf = (o: THREE.Object3D): string | null => {
      let cur: THREE.Object3D | null = o;
      while (cur) {
        const id = this.playerRootToId.get(cur);
        if (id) return (id === this.selfId || this.playerDead.get(id) || (this.playerMap.get(id) ?? "") !== this.currentMapId) ? null : id;
        cur = cur.parent;
      }
      return null;
    };
    return { objects, idOf };
  }

  /**
   * Resalta (anillo rojo) el objetivo actual —mob o jugador (PvP)— y quita el
   * resaltado del anterior. El id puede resolver en `mobViews` o en `views`
   * (namespaces distintos: mobId vs. sessionId nunca colisionan), así que se
   * intenta en ambos mapas sin necesidad de que el llamador distinga el tipo.
   */
  setTargetHighlight(id: string | null) {
    if (this.currentTargetId && this.currentTargetId !== id) {
      this.mobViews.get(this.currentTargetId)?.removeTargetRing();
      this.views.get(this.currentTargetId)?.removeTargetRing();
    }
    this.currentTargetId = id;
    if (id) {
      this.mobViews.get(id)?.addTargetRing();
      this.views.get(id)?.addTargetRing();
    }
  }

  /**
   * Etapa 15: fija el mapa actual del jugador local. Muestra sólo las entidades de
   * ese mapa (el resto se ocultan) — al warpear con M, revela el nuevo mapa. El self
   * siempre queda visible. Limpia el target si quedó en otro mapa.
   */
  setCurrentMap(mapId: string) {
    if (mapId === this.currentMapId) return;
    this.currentMapId = mapId;
    this.views.forEach((v, id) => {
      v.object.visible = (this.playerMap.get(id) ?? "") === mapId || id === this.selfId;
    });
    this.mobViews.forEach((v, id) => {
      v.object.visible = (this.mobMap.get(id) ?? "") === mapId;
    });
    // Si el objetivo quedó en otro mapa, soltar el resaltado.
    if (this.currentTargetId) {
      const tm = this.mobMap.get(this.currentTargetId) ?? this.playerMap.get(this.currentTargetId);
      if (tm !== undefined && tm !== mapId) this.setTargetHighlight(null);
    }
  }

  /** Movimiento predicho del jugador propio (ver MovementPredictor): reemplaza la posición del server en la vista. */
  setSelfMotion(motion: ServerState) {
    if (this.selfId) this.views.get(this.selfId)?.setServerState(motion);
  }

  updateAll(dt: number) {
    this.views.forEach((v) => v.update(dt));
    this.mobViews.forEach((v) => v.update(dt));
    // Pulso de los anillos de telegraph visibles (aviso de ataque más "vivo").
    this.telegraphT += dt;
    const pulse = 0.45 + Math.abs(Math.sin(this.telegraphT * 6)) * 0.4;
    this.mobTelegraphRings.forEach((ring) => {
      if (ring.visible) (ring.material as THREE.MeshBasicMaterial).opacity = pulse;
    });
  }

  selfPosition(): { x: number; z: number } | null {
    if (!this.selfId) return null;
    return this.views.get(this.selfId)?.position ?? null;
  }

  entries(): Array<[string, CharacterView]> {
    return [...this.views.entries()];
  }
}
