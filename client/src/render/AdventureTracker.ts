import { cryptStory, dungeonObjective, getQuest, getZone, getWorldObject, getNpc, CRYPT_ROOMS, CRYPT_SEALS, CRYPT_BOSS } from "@aden/shared";
import { chapterAfter, chapterForComplete, getTemplate, SIDE_CHAINS, sideChainStep } from '@aden/shared';
import { BeginnerGuide, type BeginnerState } from './BeginnerGuide.js';

export interface AdventureState {
  questId: string; questProgress: number; mapId: string;
  dungeonStage?: number; dungeonKills?: number;
  sideChains?: Record<string, { id: string; progress: number }>;
}
export interface ObjectiveMarker { x: number; z: number; label: string; }

export function adventureGuide(state: AdventureState): { title: string; hint: string; story?: string; marker?: ObjectiveMarker } {
  if (state.mapId === "cripta") {
    const stage = state.dungeonStage ?? 0;
    const locations = [
      { ...CRYPT_ROOMS[1], label: "Cámara del Despertar" }, { ...CRYPT_SEALS[0], label: "Primera llama" },
      { ...CRYPT_ROOMS[2], label: "Fragua de las Bestias" }, { ...CRYPT_SEALS[1], label: "Segunda llama" },
      { ...CRYPT_BOSS, label: "Custodio" },
    ];
    return {
      title: stage >= 5 ? "Cripta conquistada" : `Cripta · paso ${stage + 1} de 5`,
      hint: dungeonObjective(stage, state.dungeonKills ?? 0) + (stage === 2 || stage === 4 ? " Salí del círculo rojo antes del impacto." : "") +
        (stage >= 5 ? " Abrí M para volver al pueblo. Se abre una nueva expedición cuando todos salen." : " Los enemigos derrotados no reaparecen. El avance es compartido; sólo se reinicia cuando no queda nadie dentro. Al morir volvés al pueblo; podés reingresar y sumarte al avance actual."),
      marker: locations[stage],
      story: state.questId === 'q_crypt' ? cryptStory(stage) : undefined,
    };
  }
  const done = chapterForComplete(state.questId);
  if (done) {
    const next = chapterAfter(state.questId);
    if (!next?.start) return { title: done.completeTitle, hint: done.completeText };
    const starter = getNpc(next.start.npcId), mapId = starter.mapId ?? 'pueblo';
    return { title: done.completeTitle,
      hint: `${done.completeText} Hablá con ${starter.name} en ${getZone(mapId).name} para iniciar la próxima expedición (nivel ${next.start.minLevel}).`,
      marker: state.mapId === mapId ? { ...starter, label: 'Nueva expedición' } : undefined };
  }
  if (!state.questId) return { title: "Tu aventura empieza aquí", hint: "Hablá con el Anciano en la plaza para aceptar tu primera misión.", marker: state.mapId === "pueblo" ? { ...getNpc("elder"), label: "Anciano" } : undefined };
  try {
    const q = getQuest(state.questId);
    const receiver = getNpc(q.returnNpcId ?? 'elder');
    if (state.questProgress >= q.amount) return { title: "Recompensa disponible", hint: `Volvé con ${receiver.name} en ${getZone(receiver.mapId ?? 'pueblo').name} para entregar tu misión. Usá M para viajar.`, marker: state.mapId === receiver.mapId ? { ...receiver, label: "Entregar" } : undefined };
    const zone = q.mapId ? getZone(q.mapId) : undefined;
    let marker: ObjectiveMarker | undefined;
    if (q.mapId === state.mapId && q.targetId && q.objective === "interact") {
      try { const object = getWorldObject(q.targetId); marker = { x: object.x, z: object.z, label: "Objetivo" }; } catch { /* Optional target isn't a world object. */ }
    }
    if (!marker && zone?.id === state.mapId) marker = { ...zone.center, label: "Zona de misión" };
    return { title: q.title, hint: `${q.hint ?? q.intro}${zone && zone.id !== state.mapId ? ` Abrí M y viajá a ${zone.name} (nivel ${zone.levelReq}).` : ""}`, marker };
  } catch { return { title: "Aventura", hint: "Hablá con el Anciano para conocer tu próximo objetivo." }; }
}

/** Persistent next-step guidance, deliberately independent of the combat HUD. */
export class AdventureTracker {
  private readonly root = document.createElement("aside");
  private readonly title = document.createElement("div");
  private readonly hint = document.createElement("div");
  private readonly story = document.createElement("div");
  private readonly contract = document.createElement('div');
  readonly beginner: BeginnerGuide;
  constructor(parent: HTMLElement = document.body) {
    this.root.dataset.adventureTracker = "";
    this.root.style.cssText = "position:fixed;right:12px;top:272px;width:min(260px,28vw);padding:13px 15px;background:linear-gradient(135deg,rgba(19,24,31,.92),rgba(12,13,18,.88));border:1px solid #655434;border-left:3px solid #d1ab63;border-radius:4px;color:#e6dfcf;z-index:1000;pointer-events:none;font:13px/1.5 Georgia,serif;box-sizing:border-box;box-shadow:0 5px 20px #0005;";
    this.title.style.cssText = "color:#f4cb82;font-weight:bold;margin-bottom:6px;font-size:14px";
    this.hint.style.cssText = "color:#d0cec6;font:12px/1.5 system-ui,sans-serif";
    this.story.style.cssText = "margin-top:10px;padding-top:8px;border-top:1px solid #655434;color:#d9bd8c;font:italic 12px/1.5 Georgia,serif";
    this.story.hidden = true;
    this.root.style.maxHeight = 'calc(100dvh - 296px)';
    this.root.style.overflowY = 'auto';
    this.root.style.pointerEvents = 'auto';
    this.root.append(this.title, this.hint, this.story); parent.appendChild(this.root);
    this.contract.dataset.adventureContracts = '';
    this.contract.style.cssText='margin-top:10px;padding-top:8px;border-top:1px solid #655434;color:#bfc8bd;font:11px/1.5 system-ui,sans-serif;white-space:pre-line';
    this.contract.hidden=true;this.root.appendChild(this.contract);
    this.beginner = new BeginnerGuide(this.root);
  }
  update(state: BeginnerState): ObjectiveMarker | undefined {
    this.beginner.update(state);
    const guide = adventureGuide(state);
    if (this.title.textContent !== guide.title) this.title.textContent = guide.title;
    if (this.hint.textContent !== guide.hint) this.hint.textContent = guide.hint;
    if (this.story.textContent !== (guide.story ?? '')) this.story.textContent = guide.story ?? '';
    this.story.hidden = !guide.story;
    // announce controls server dialogue, not visibility of Varek's voluntary contracts.
    const errands = SIDE_CHAINS.filter(c => c.announce || c.id === 'varek').flatMap(chain => {
      const entry = state.sideChains?.[chain.id]; const step = entry ? sideChainStep(chain, entry.id) : undefined;
      if (chain.id === 'varek') {
        const offer = step ?? chain.steps[0];
        const captain = getNpc(chain.npcId);
        const town = getZone(captain.mapId ?? 'pueblo').name;
        const target = offer.targetId ? getTemplate(offer.targetId).name : 'cualquier enemigo';
        const objective = `Objetivo: ${target} · ${offer.amount} bajas.`;
        const reward = `Recompensa: ${offer.rewardExp} EXP · ${offer.rewardGold} oro.`;
        const guidance = entry && step
          ? `${entry.progress}/${step.amount} · ${objective}\n${entry.progress >= step.amount ? `Listo para entregar. Volvé con ${captain.name} en ${town} y entregá el contrato para cobrar.` : 'Las bajas cuentan mientras el contrato está activo.'}`
          : `Hablá con ${captain.name} en ${town} para aceptar el contrato antes de cazar.\n${objective}`;
        return [`Contrato opcional · ${captain.name} · ${offer.title}\n${guidance}\n${reward}`];
      }
      if (!entry || !step) return [];
      return [`${getNpc(chain.npcId).name} · ${step.title}\n${entry.progress >= step.amount ? `Listo para entregar. ${chain.returnHint ?? ''}` : step.intro}`];
    });
    const errandText = errands.join('\n\n');
    this.contract.hidden = errands.length === 0;
    if (this.contract.textContent !== errandText) this.contract.textContent = errandText;
    return guide.marker;
  }
}
