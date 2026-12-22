import type { DamageEvent } from '@aden/shared';

export type DamagePerspective = 'outgoing' | 'incoming' | 'nearby';

export interface CombatFeedback {
  perspective: DamagePerspective;
  periodic: boolean;
  sound: 'hit' | 'hurt' | 'dodge' | null;
  trauma: number;
  defeated: boolean;
}

/** Damage is room-wide; only a visible target can produce local presentation. */
export function combatFeedback(event: DamageEvent, selfId: string, targetVisible: boolean): CombatFeedback | null {
  if (!targetVisible || !Number.isFinite(event.amount) || (!event.dodged && event.amount <= 0)) return null;
  const perspective: DamagePerspective = event.targetId === selfId ? 'incoming'
    : event.attackerId === selfId ? 'outgoing' : 'nearby';
  const periodic = event.periodic === true;
  const personal = perspective !== 'nearby';
  // A large number is emphasized as a heavy hit, never presented as a critical.
  const heavy = event.amount >= 40;
  const defeated = perspective === 'outgoing' && !event.dodged && event.amount > 0 && event.hp <= 0;
  const sound = !personal || periodic ? null : event.dodged ? 'dodge' : perspective === 'incoming' ? 'hurt' : 'hit';
  const trauma = !personal || periodic || event.dodged ? 0
    : perspective === 'incoming' ? (heavy ? .4 : .22) : defeated ? .22 : heavy ? .16 : .07;
  return { perspective, periodic, sound, trauma, defeated };
}
