import type { ObjectiveMarker } from "./AdventureTracker.js";
import { type Zone, getZone, CRYPT_ROOMS, CRYPT_ROUTE, obstaclesForMap, dressingLayout, VEIL_POOLS, FORGE_LAVA, MINES_PITS } from "@aden/shared";
import { COLORS, FONT_DISPLAY } from "./theme.js";

export type MinimapEntity = { x: number; z: number; kind: "self" | "player" | "mob" | "boss" };

const SIZE = 168; // px del canvas
const PAD = 8;
const RATIO = 2; // nitidez en pantallas densas

/** "0xRRGGBB" → "rgba(...)" para pintar el fondo del bioma. */
function hexColor(n: number, alpha = 1): string {
  const r = (n >> 16) & 0xff, g = (n >> 8) & 0xff, b = n & 0xff;
  return `rgba(${r},${g},${b},${alpha})`;
}

/**
 * Minimapa (esquina sup. der.): radar del MAPA ACTUAL (Etapa 15, estilo Mu). Se
 * escala a los bounds del mapa donde está el jugador (setMap) y dibuja las entidades
 * de ese mapa (self/otros/mobs/jefe). Norte = -Z arriba. Sólo UI.
 */
export class Minimap {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly nameEl: HTMLDivElement;
  private zone: Zone = getZone("pueblo");
  /** Terreno del mapa: se dibuja una vez al llegar, no en cada frame. */
  private readonly terrain = document.createElement("canvas");

  constructor(parent: HTMLElement = document.body) {
    const wrap = document.createElement("div");
    wrap.className = 'aden-minimap';
    wrap.style.cssText = "position:fixed;top:12px;right:12px;width:184px;z-index:1000;pointer-events:none;text-align:center;overflow-wrap:anywhere;";

    this.nameEl = document.createElement("div");
    this.nameEl.style.cssText =
      `font-family:${FONT_DISPLAY};font-weight:700;font-size:12px;color:${COLORS.goldBright};` +
      "letter-spacing:1px;text-shadow:0 1px 3px #000;margin-bottom:4px;";
    wrap.appendChild(this.nameEl);

    this.canvas = document.createElement("canvas");
    this.canvas.width = this.canvas.height = SIZE * RATIO;
    this.terrain.width = this.terrain.height = SIZE * RATIO;
    this.canvas.style.cssText =
      `width:${SIZE}px;height:${SIZE}px;` +
      "border:2px solid #4a380f;border-radius:8px;background:rgba(10,8,5,0.78);" +
      "box-shadow:0 6px 18px rgba(0,0,0,0.6), inset 0 0 0 1px rgba(201,162,75,0.35);";
    wrap.appendChild(this.canvas);
    parent.appendChild(wrap);
    this.ctx = this.canvas.getContext("2d")!;
    this.setMap(this.zone);
  }

  /** Fija el mapa que muestra el minimapa (al warpear). */
  setMap(zone: Zone): void {
    this.zone = zone;
    this.nameEl.textContent = zone.name;
    this.paintTerrain();
    this.update([]);
  }

  private paintTerrain(): void {
    const ctx = this.terrain.getContext("2d");
    if (!ctx) return;
    const zone = this.zone, { minX, maxX, minZ, maxZ } = zone.bounds;
    const [x0, y0] = this.toPx(minX, minZ), [x1, y1] = this.toPx(maxX, maxZ), scale = (x1 - x0) / (maxX - minX);
    ctx.setTransform(RATIO, 0, 0, RATIO, 0, 0);
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.save();
    ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
    ctx.fillStyle = hexColor(zone.biome.ground, .8); ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    // Manchas suaves para que el terreno no sea un color plano.
    for (let i = 0; i < 26; i++) {
      const px = x0 + (i * .7549 % 1) * (x1 - x0), py = y0 + (i * .5698 % 1) * (y1 - y0), r = 10 + i % 5 * 5;
      const blot = ctx.createRadialGradient(px, py, 0, px, py, r);
      blot.addColorStop(0, i % 2 ? "rgba(255,240,200,.09)" : "rgba(0,0,0,.16)"); blot.addColorStop(1, "transparent");
      ctx.fillStyle = blot; ctx.fillRect(px - r, py - r, r * 2, r * 2);
    }
    const box = (x: number, z: number, w: number, d: number, rotation: number, fill: string) => {
      const [px, py] = this.toPx(x, z);
      ctx.save(); ctx.translate(px, py); ctx.rotate(-rotation); ctx.fillStyle = fill;
      const pw = Math.max(1.2, w * scale), pd = Math.max(1.2, d * scale);
      ctx.fillRect(-pw / 2, -pd / 2, pw, pd); ctx.restore();
    };
    const c = zone.center, path = "rgba(206,186,148,.5)";
    if (zone.id === "pueblo") {
      box(c.x, c.z + 23, 5, 32, 0, path); box(c.x, c.z - 22, 4.5, 16, 0, path);
      for (const side of [-1, 1]) box(c.x + side * 12.5, c.z + 24, 15, 3, 0, path);
      const [px, py] = this.toPx(c.x, c.z);
      ctx.fillStyle = path; ctx.beginPath(); ctx.ellipse(px, py, 15 * scale, 17 * scale, 0, 0, Math.PI * 2); ctx.fill();
    } else if (zone.id !== "cripta" && zone.id !== "castillo") {
      box(c.x, c.z, 6, maxZ - minZ, 0, path); box(c.x, c.z, maxX - minX, 4, 0, path);
    }
    if (zone.id === "marismas") for (const p of VEIL_POOLS) box(p.x, p.z, p.width, p.depth, 0, "#3b8c93");
    if (zone.id === "fragua") for (const p of FORGE_LAVA) box(p.x, p.z, p.width, p.depth, 0, "#ff7a2c");
    if (zone.id === "minas") for (const p of MINES_PITS) box(p.x, p.z, p.width, p.depth, 0, "#0d0b0a");
    const woods = zone.id === "bosque" || zone.id === "marismas" || zone.safe;
    if (woods) for (const tree of dressingLayout(zone)) if (tree.kind === "tree") {
      const [px, py] = this.toPx(tree.x, tree.z);
      ctx.fillStyle = "rgba(20,44,20,.62)"; ctx.beginPath(); ctx.arc(px, py, Math.max(1.3, 2 * scale), 0, Math.PI * 2); ctx.fill();
    }
    for (const o of obstaclesForMap(zone.id)) {
      box(o.x + .4 / scale, o.z + .4 / scale, o.width, o.depth, o.rotation, "rgba(0,0,0,.4)");
      box(o.x, o.z, o.width, o.depth, o.rotation, "rgba(214,205,186,.85)");
    }
    const shade = ctx.createRadialGradient(SIZE / 2, SIZE / 2, SIZE * .3, SIZE / 2, SIZE / 2, SIZE * .72);
    shade.addColorStop(0, "transparent"); shade.addColorStop(1, "rgba(0,0,0,.6)");
    ctx.fillStyle = shade; ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.restore();
  }

  /** Coords del mapa actual → píxeles del canvas (aspecto preservado). Norte (-z) arriba. */
  private toPx(x: number, z: number): [number, number] {
    const b = this.zone.bounds;
    const usable = SIZE - PAD * 2;
    const w = b.maxX - b.minX, d = b.maxZ - b.minZ;
    const scale = usable / Math.max(w, d);
    const offX = (usable - w * scale) / 2;
    const offZ = (usable - d * scale) / 2;
    return [PAD + offX + (x - b.minX) * scale, PAD + offZ + (z - b.minZ) * scale];
  }

  private dot(x: number, z: number, r: number, color: string): void {
    const [px, py] = this.toPx(x, z);
    this.ctx.beginPath();
    this.ctx.arc(px, py, r, 0, Math.PI * 2);
    this.ctx.fillStyle = color;
    this.ctx.fill();
    this.ctx.lineWidth = 1; this.ctx.strokeStyle = "rgba(0,0,0,.7)"; this.ctx.stroke();
  }

  update(entities: MinimapEntity[], objective?: ObjectiveMarker): void {
    const ctx = this.ctx;
    ctx.setTransform(RATIO, 0, 0, RATIO, 0, 0);
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.drawImage(this.terrain, 0, 0, SIZE, SIZE);

    if (this.zone.id === "cripta") {
      ctx.strokeStyle = "#b2a083"; ctx.lineWidth = 6; ctx.lineJoin = "round"; ctx.beginPath();
      CRYPT_ROUTE.forEach((point, index) => { const [px, pz] = this.toPx(point.x, point.z); if (!index) ctx.moveTo(px, pz); else ctx.lineTo(px, pz); });
      ctx.stroke();
      for (const room of CRYPT_ROOMS) {
        const [left, top] = this.toPx(room.x - room.width / 2, room.z - room.depth / 2);
        const [right, bottom] = this.toPx(room.x + room.width / 2, room.z + room.depth / 2);
        ctx.fillStyle = "#656d7b"; ctx.fillRect(left, top, right - left, bottom - top);
        ctx.strokeStyle = "#c7b48f"; ctx.lineWidth = 1; ctx.strokeRect(left, top, right - left, bottom - top);
      }
    }
    for (const e of entities) {
      if (e.kind === "self") continue;
      if (e.kind === "boss") this.dot(e.x, e.z, 4, "#ff3b3b");
      else if (e.kind === "player") this.dot(e.x, e.z, 3, "#4da6ff");
      else this.dot(e.x, e.z, 2.4, "#c0c0c0");
    }

    const self = entities.find((e) => e.kind === "self");
    if (self) {
      const [sx, sy] = this.toPx(self.x, self.z);
      ctx.beginPath();
      ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#1a1a1a";
      ctx.stroke();
    }

    if (objective) {
      const [ox, oy] = this.toPx(objective.x, objective.z);
      ctx.strokeStyle = "#ffd779"; ctx.lineWidth = 2;
      ctx.strokeRect(ox - 5, oy - 5, 10, 10);
      ctx.fillStyle = "#ffe4a4"; ctx.font = "bold 10px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(objective.label, SIZE / 2, Math.max(16, oy - 10), SIZE - PAD * 2);
    }
    ctx.fillStyle = "#ddd";
    ctx.font = "bold 10px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText("N", SIZE / 2, 3);
  }
}
