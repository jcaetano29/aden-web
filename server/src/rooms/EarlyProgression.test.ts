import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { boot, type ColyseusTestServer } from '@colyseus/testing';
import { getItem, getNpc, getQuest, getWorldObject, MessageType, statsForClass } from '@aden/shared';
import config from '../testServer.js';
import type { GameRoom } from './GameRoom.js';
import { toCharacterSave } from '../persistence/CharacterSave.js';
import { equipItem, grantItem } from '../systems/ItemSystem.js';

describe('Early progression', () => {
  let server: ColyseusTestServer;
  beforeAll(async () => { server = await boot(config, 2600); });
  afterAll(async () => { await server.shutdown(); });
  beforeEach(async () => { await server.cleanup(); });

  it.each([
    ['knight', 'aden_punal_del_umbral'], ['mage', 'aden_baston_del_huesero'],
    ['barbarian', 'aden_destral_del_lenador_gris'], ['rogue', 'aden_punal_del_umbral'],
    ['ranger', 'aden_arco_de_la_senda'],
  ])('equips a normal starter kit for %s and keeps q2 as an upgrade', async (className, baseId) => {
    const room = await server.createRoom('game', {}) as GameRoom;
    const client = await server.connectTo(room, { name: `Starter${className}`, className });
    room.setSimulationInterval(() => {}, 50); room.state.mobs.clear();
    const p = room.state.players.get(client.sessionId)!;
    const weaponId = p.equipment.get('weapon');
    expect(weaponId).toBeDefined();
    const weapon = getItem(weaponId!);
    expect(weapon.baseId).toBe(baseId);
    expect(weapon.options).toEqual({ quality: 'normal', level: 0, luck: false, skill: false, additional: 0, excellent: [] });
    expect(p.pAtk).toBeGreaterThan(statsForClass(className, 1).pAtk);
    expect(p.inventory.get(weaponId!)).toBeUndefined();
    expect(p.equipment.size).toBe(1);
    expect(p.inventory.get('health_potion')?.qty).toBe(3);
    expect(p.inventory.get('aden_vial_de_niebla_menor')?.qty).toBe(2);
    expect(p.inventory.has('leather_vest')).toBe(false);
    const arrows = [...p.inventory].filter(([id]) => getItem(id).category === 'municion');
    expect(arrows.reduce((n, [, entry]) => n + entry.qty, 0)).toBe(className === 'ranger' ? 100 : 0);

    p.questId = 'q2'; p.questProgress = getQuest('q2').amount;
    const rowan = getNpc('elder'); p.x = rowan.x; p.z = rowan.z;
    client.send(MessageType.InteractNpc, { npcId: 'elder' });
    await vi.waitFor(() => expect(p.questId).toBe('q_alpha'));
    const reward = [...p.inventory.keys()].map(getItem).find(item => item.baseId === baseId)!;
    expect(reward.options).toMatchObject({ quality: 'magic', level: 2 });
    expect(reward.id).not.toBe(weaponId);
    expect(reward.bonuses?.pAtk).toBeGreaterThan(weapon.bonuses?.pAtk ?? 0);
  });

  it('preserves spent supplies and replaced gear on reconnect, including an empty legacy save', async () => {
    const room = await server.createRoom('game', {}) as GameRoom;
    await server.connectTo(room, { name: 'StarterKeeper' });
    let client = await server.connectTo(room, { name: 'StarterReturning' });
    room.setSimulationInterval(() => {}, 50);
    let p = room.state.players.get(client.sessionId)!;
    p.inventory.delete('health_potion'); p.inventory.delete('aden_vial_de_niebla_menor');
    grantItem(p, 'worn_sword', 1); expect(equipItem(p, 'worn_sword')).toBe(true);
    const before = toCharacterSave(p);
    await client.leave();
    await vi.waitFor(async () => expect(await room['persistence'].load('StarterReturning')).toMatchObject({ equipment: before.equipment }));
    client = await server.connectTo(room, { name: 'StarterReturning', className: 'ranger' });
    p = room.state.players.get(client.sessionId)!;
    expect(toCharacterSave(p).inventory).toEqual(before.inventory);
    expect(p.equipment.get('weapon')).toBe('worn_sword');
    expect(p.className).toBe('knight');
    await room['persistence'].save('StarterLegacy', { ...before, inventory: {}, equipment: {} });
    const legacy = await server.connectTo(room, { name: 'StarterLegacy' });
    const restored = room.state.players.get(legacy.sessionId)!;
    expect(restored.inventory.size).toBe(0); expect(restored.equipment.size).toBe(0);
  });

  it('pays supplies and shrine once in the forest and gives the next objective immediately', async () => {
    const room = await server.createRoom('game', {}) as GameRoom;
    const client = await server.connectTo(room, { name: 'ForestExpedition' });
    room.setSimulationInterval(() => {}, 50); room.state.mobs.clear();
    const p = room.state.players.get(client.sessionId)!;
    p.questId = 'q_supplies'; p.level = 1; p.exp = 0;
    const gold = p.gold, potions = p.inventory.get('health_potion')?.qty ?? 0;
    const replies: { success: boolean; text: string }[] = [];
    client.onMessage(MessageType.ItemResult, reply => replies.push(reply));
    const interact = async (id: string) => {
      const object = getWorldObject(id); p.mapId = object.mapId; p.x = object.x; p.z = object.z;
      client.send(MessageType.InteractObject, { objectId: id }); await room.waitForNextPatch();
    };
    await interact('bosque_chest_1');
    expect(p.questId).toBe('q_shrine'); expect(p.questProgress).toBe(0);
    expect(p.exp).toBe(80); expect(p.gold).toBe(gold + 20);
    expect(p.inventory.get('health_potion')?.qty).toBe(potions + 3);
    expect(replies[0]).toMatchObject({ success: true });
    expect(replies[0].text).toContain(getQuest('q_supplies').done);
    expect(replies[0].text).toContain(getQuest('q_shrine').hint!);
    await interact('bosque_shrine');
    expect(p.questId).toBe('q2'); expect(p.questProgress).toBe(0);
    expect(p.level).toBe(2); expect(p.exp).toBe(80);
    expect(p.gold).toBe(gold + 50); expect(p.atkBuffMs).toBeGreaterThan(0);
    expect(replies[1].text).toContain(getQuest('q_shrine').done);
    expect(replies[1].text).toContain(getQuest('q2').hint ?? getQuest('q2').intro);
    for (const id of ['bosque_chest_1', 'bosque_shrine']) {
      room.state.worldObjects.get(id)!.active = true;
      await interact(id);
    }
    expect(p.gold).toBe(gold + 50); expect(p.exp).toBe(80);
    expect(p.inventory.get('health_potion')?.qty).toBe(potions + 3);
    expect(p.questId).toBe('q2'); expect(p.mapId).toBe('bosque');
  });

  it.each(['far', 'map', 'dead', 'zeroHp', 'wrongObject', 'inactive'])('rejects %s interactions before paying a quest', async reason => {
    const room = await server.createRoom('game', {}) as GameRoom;
    const client = await server.connectTo(room, { name: `Bad${reason}` });
    room.setSimulationInterval(() => {}, 50); room.state.mobs.clear();
    const p = room.state.players.get(client.sessionId)!;
    const object = getWorldObject('bosque_chest_1');
    p.questId = 'q_supplies'; p.mapId = object.mapId; p.x = object.x; p.z = object.z;
    if (reason === 'far') p.x += 10;
    if (reason === 'map') p.mapId = 'pueblo';
    if (reason === 'dead') p.dead = true;
    if (reason === 'zeroHp') p.hp = 0;
    if (reason === 'inactive') room.state.worldObjects.get(object.id)!.active = false;
    if (reason === 'wrongObject') { const other = getWorldObject('bosque_shrine'); p.x = other.x; p.z = other.z; }
    const before = toCharacterSave(p);
    client.send(MessageType.InteractObject, { objectId: reason === 'wrongObject' ? 'bosque_shrine' : object.id });
    await room.waitForNextPatch();
    expect(p.questId).toBe('q_supplies'); expect(p.questProgress).toBe(0);
    expect(p.gold).toBe(before.gold); expect(p.exp).toBe(before.exp);
    expect(toCharacterSave(p).inventory).toEqual(before.inventory);
  });

  it.each([['q_supplies', 'q_shrine', 80, 20], ['q_shrine', 'q2', 100, 30]] as const)(
    'lets legacy completed %s saves claim Rowan once', async (questId, nextId, exp, gold) => {
      const room = await server.createRoom('game', {}) as GameRoom;
      const source = await server.connectTo(room, { name: `Source${questId}` });
      const save = toCharacterSave(room.state.players.get(source.sessionId)!);
      await room['persistence'].save(`Legacy${questId}`, { ...save, questId, questProgress: 1, exp: 0, level: 3 });
      const client = await server.connectTo(room, { name: `Legacy${questId}` });
      room.setSimulationInterval(() => {}, 50);
      const p = room.state.players.get(client.sessionId)!, beforeGold = p.gold;
      const rowan = getNpc('elder'); p.x = rowan.x; p.z = rowan.z;
      client.send(MessageType.InteractNpc, { npcId: 'elder' });
      await vi.waitFor(() => expect(p.questId).toBe(nextId));
      expect(p.exp).toBe(exp); expect(p.gold).toBe(beforeGold + gold);
      client.send(MessageType.InteractNpc, { npcId: 'elder' }); await room.waitForNextPatch();
      expect(p.exp).toBe(exp); expect(p.gold).toBe(beforeGold + gold);
    },
  );
});
