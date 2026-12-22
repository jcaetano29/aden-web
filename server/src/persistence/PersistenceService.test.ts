import { describe, it, expect } from "vitest";
import { InMemoryPersistence } from "./PersistenceService.js";
import type { CharacterSave } from "./CharacterSave.js";
import { emptyProgress } from "./CharacterSave.js";

describe("InMemoryPersistence", () => {
  it('only registers a name once, preserving the first credentials during competing registrations', async () => {
    const persistence = new InMemoryPersistence();
    const first = { name: 'SharedName', passwordHash: 'first-hash', passwordSalt: 'first-salt' };
    const second = { name: 'SharedName', passwordHash: 'second-hash', passwordSalt: 'second-salt' };
    const results = await Promise.allSettled([persistence.saveAccount(first), persistence.saveAccount(second)]);
    expect(results.map(result => result.status)).toEqual(['fulfilled', 'rejected']);
    expect(await persistence.loadAccount('SharedName')).toEqual(first);
  });

  it("save luego load devuelve los datos guardados", async () => {
    const persistence = new InMemoryPersistence();
    const data: CharacterSave = {
      level: 4,
      exp: 120,
      pos_x: 5,
      pos_z: -3,
      mapId: "pueblo",
      inventory: { gold: 10, bone: 2 },
      gold: 100,
      questId: "q1",
      questProgress: 2,
      className: "mage",
      pvpKills: 0,
      guildId: "",
      guildName: "",
      guildTag: "",
      equipment: { weapon: "iron_sword" },
      progress: emptyProgress(),
    };

    await persistence.save("Aiden", data);
    const loaded = await persistence.load("Aiden");

    expect(loaded).toEqual(data);
  });

  it("load de un nombre inexistente devuelve null", async () => {
    const persistence = new InMemoryPersistence();
    const loaded = await persistence.load("Nadie");
    expect(loaded).toBeNull();
  });

  it("no devuelve una referencia mutable al objeto guardado", async () => {
    const persistence = new InMemoryPersistence();
    const data: CharacterSave = {
      level: 1,
      exp: 0,
      pos_x: 0,
      pos_z: 0,
      mapId: "pueblo",
      inventory: { gold: 1 },
      gold: 0,
      questId: "q1",
      questProgress: 0,
      className: "knight",
      pvpKills: 0,
      guildId: "",
      guildName: "",
      guildTag: "",
      equipment: {},
      progress: emptyProgress(),
    };

    await persistence.save("Mob", data);
    const loaded = await persistence.load("Mob");
    loaded!.level = 99;
    loaded!.inventory.gold = 999;

    const reloaded = await persistence.load("Mob");
    expect(reloaded).toEqual({ level: 1, exp: 0, pos_x: 0, pos_z: 0, mapId: "pueblo", inventory: { gold: 1 }, gold: 0, questId: "q1", questProgress: 0, className: "knight", pvpKills: 0, guildId: "", guildName: "", guildTag: "", equipment: {}, progress: emptyProgress() });
  });

  it("persiste y devuelve pvpKills", async () => {
    const svc = new InMemoryPersistence();
    await svc.save("Boromir", {
      level: 3, exp: 10, pos_x: 1, pos_z: 2, mapId: "pueblo", inventory: {}, gold: 50,
      questId: "q1", questProgress: 0, className: "knight", pvpKills: 7,
      guildId: "", guildName: "", guildTag: "", equipment: {}, progress: emptyProgress(),
    });
    const loaded = await svc.load("Boromir");
    expect(loaded?.pvpKills).toBe(7);
  });

  it("persiste y devuelve la identidad de guild del personaje", async () => {
    const svc = new InMemoryPersistence();
    await svc.save("Aragorn", {
      level: 1, exp: 0, pos_x: 0, pos_z: 0, mapId: "pueblo", inventory: {}, gold: 0,
      questId: "q1", questProgress: 0, className: "knight", pvpKills: 0,
      guildId: "wolf-abc123", guildName: "Los Lobos", guildTag: "WOLF", equipment: {}, progress: emptyProgress(),
    });
    const loaded = await svc.load("Aragorn");
    expect(loaded?.guildId).toBe("wolf-abc123");
    expect(loaded?.guildName).toBe("Los Lobos");
    expect(loaded?.guildTag).toBe("WOLF");
  });

  it("guarda y carga una guild (round-trip)", async () => {
    const svc = new InMemoryPersistence();
    await svc.saveGuild({ id: "wolf-abc123", name: "Los Lobos", tag: "WOLF", leaderName: "Aragorn", bossKills: 3 });
    const g = await svc.loadGuild("wolf-abc123");
    expect(g).toEqual({ id: "wolf-abc123", name: "Los Lobos", tag: "WOLF", leaderName: "Aragorn", bossKills: 3 });
  });

  it("loadGuild devuelve null si no existe", async () => {
    const svc = new InMemoryPersistence();
    expect(await svc.loadGuild("nope")).toBeNull();
  });

  it("topCharacters ordena por nivel desc, desempata por pvpKills desc y respeta el límite", async () => {
    const svc = new InMemoryPersistence();
    const base = { exp: 0, pos_x: 0, pos_z: 0, mapId: "pueblo", inventory: {}, gold: 0, questId: "q1", questProgress: 0, className: "knight", guildId: "", guildName: "", guildTag: "", equipment: {}, progress: emptyProgress() };
    await svc.save("Bajo",  { ...base, level: 2, pvpKills: 0 });
    await svc.save("AltoA", { ...base, level: 9, pvpKills: 1 });
    await svc.save("AltoB", { ...base, level: 9, pvpKills: 7 });
    const top = await svc.topCharacters(2);
    expect(top.map((c) => c.name)).toEqual(["AltoB", "AltoA"]); // mismo nivel, más pvpKills primero; "Bajo" queda fuera por el límite
    expect(top[0]).toEqual({ name: "AltoB", level: 9, pvpKills: 7, className: "knight" });
  });

  it("topGuilds ordena por bossKills desc y respeta el límite", async () => {
    const svc = new InMemoryPersistence();
    await svc.saveGuild({ id: "a", name: "A", tag: "AAA", leaderName: "x", bossKills: 1 });
    await svc.saveGuild({ id: "b", name: "B", tag: "BBB", leaderName: "y", bossKills: 5 });
    await svc.saveGuild({ id: "c", name: "C", tag: "CCC", leaderName: "z", bossKills: 3 });
    const top = await svc.topGuilds(2);
    expect(top.map((g) => g.tag)).toEqual(["BBB", "CCC"]);
    expect(top[0]).toEqual({ name: "B", tag: "BBB", bossKills: 5 });
  });
});
