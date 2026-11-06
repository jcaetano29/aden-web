import { describe, it, expect } from 'vitest';
import { getQuest, firstQuestId, nextQuestId, QUEST_ORDER, CAMPAIGN_COMPLETE } from './quests.js';
import { MOB_TEMPLATES, SPAWN_ZONES } from './mobs.js';
import { getWorldObject } from './worldobjects.js';
import { getZone } from './world.js';
import { expToNextLevel, getMobExp } from './progression.js';
import { getItem } from './items.js';
import { questReward } from './adventure.js';

describe('campaña inicial', () => {
  it('conserva q1 y todos los IDs de personajes existentes', () => {
    expect(firstQuestId()).toBe('q1');
    expect(getQuest('q1')).toMatchObject({ title: 'Los primeros huesos', rewardGold: 25, mobTemplateId: 'skeleton_minion' });
    for (let n=1;n<=6;n++) expect(QUEST_ORDER).toContain(`q${n}`);
    expect(()=>getQuest('nope')).toThrow();
  });
  it('acorta la primera salida a cuatro bajas y conserva la EXP acumulada del Bosque', () => {
    const first = getQuest('q1');
    expect(first.amount).toBe(4);
    let total = first.amount * getMobExp(first.mobTemplateId) + first.rewardExp;
    expect(total).toBe(150);
    total += getQuest('q_supplies').rewardExp + getQuest('q_shrine').rewardExp;
    expect(total).toBe(330);
    const warriors = getQuest('q2');
    total += warriors.amount * getMobExp(warriors.mobTemplateId) + warriors.rewardExp;
    expect(total).toBe(670);
    total += getMobExp('umbra_alpha') + getQuest('q_alpha').rewardExp;
    expect(total).toBe(1050);
  });
  it('termina sin reiniciar ni repartir nuevamente los premios', () => {
    expect(QUEST_ORDER).toHaveLength(12);
    expect(new Set(QUEST_ORDER).size).toBe(12);
    for (let n=0;n<QUEST_ORDER.length-1;n++) expect(nextQuestId(QUEST_ORDER[n])).toBe(QUEST_ORDER[n+1]);
    expect(nextQuestId('q6')).toBe(CAMPAIGN_COMPLETE);
    expect(nextQuestId(CAMPAIGN_COMPLETE)).toBe(CAMPAIGN_COMPLETE);
    expect(nextQuestId('unknown')).toBe('q1');
  });
  it('cada objetivo apunta a contenido existente y explica cómo encontrarlo', () => {
    for (const id of QUEST_ORDER) {
      const q=getQuest(id);
      expect(q.intro.length).toBeGreaterThan(10);
      expect(q.done.length).toBeGreaterThan(10);
      expect(q.hint!.length).toBeGreaterThan(10);
      expect(()=>getZone(q.mapId!)).not.toThrow();
      if(q.objective==='interact') expect(getWorldObject(q.targetId!).mapId).toBe(q.mapId);
      if(q.objective==='kill'||q.objective==='dungeon') expect(MOB_TEMPLATES[q.mobTemplateId]).toBeDefined();
    }
  });
  it('alcanza cada puerta sólo con objetivos obligatorios, y termina en nivel 10', () => {
    let xp=0,level=1;
    for(const id of QUEST_ORDER){
      const q=getQuest(id);
      expect(level, `entrada a ${id} / ${q.mapId}`).toBeGreaterThanOrEqual(getZone(q.mapId!).levelReq);
      if(id==='q6') expect(level).toBe(9);
      if(q.objective==='kill') xp+=getMobExp(q.mobTemplateId)*q.amount;
      if(q.objective==='dungeon') xp+=SPAWN_ZONES.filter(s=>s.mapId==='cripta').reduce((sum,s)=>sum+s.count*getMobExp(s.templateId),0);
      xp+=q.rewardExp;
      while(xp>=expToNextLevel(level)){xp-=expToNextLevel(level);level++;}
      for(const cls of ['knight','mage','barbarian','rogue','ranger']){
        const reward=questReward(q,cls);if(!reward)continue;
        const item=getItem(reward);
        expect(item.requiredLevel??1).toBeLessThanOrEqual(level);
        if(item.classes)expect(item.classes).toContain(cls);
      }
    }
    expect(level).toBe(10);
  });
});
