import { describe, expect, it } from 'vitest';
import type { DamageEvent } from '@aden/shared';
import { combatFeedback } from './combatFeedback.js';

const hit: DamageEvent = { attackerId: 'self', targetId: 'mob', amount: 18, hp: 22 };

describe('combat feedback', () => {
  it('ignores events whose target is hidden or absent, including remote kills and dodges', () => {
    expect(combatFeedback(hit, 'self', false)).toBeNull();
    expect(combatFeedback({ ...hit, hp: 0 }, 'self', false)).toBeNull();
    expect(combatFeedback({ ...hit, amount: 0, dodged: true }, 'self', false)).toBeNull();
  });

  it('keeps other players combat visible without audio or camera shake', () => {
    expect(combatFeedback({ ...hit, attackerId: 'other' }, 'self', true)).toMatchObject({
      perspective: 'nearby', sound: null, trauma: 0, defeated: false,
    });
  });

  it('distinguishes local outgoing and incoming hits', () => {
    const outgoing = combatFeedback(hit, 'self', true)!;
    const incoming = combatFeedback({ ...hit, attackerId: 'mob', targetId: 'self' }, 'self', true)!;
    expect(outgoing).toMatchObject({ perspective: 'outgoing', sound: 'hit' });
    expect(incoming).toMatchObject({ perspective: 'incoming', sound: 'hurt' });
    expect(incoming.trauma).toBeGreaterThan(outgoing.trauma);
  });

  it('does not repeatedly shake or play impacts for damage over time', () => {
    expect(combatFeedback({ ...hit, amount: 50, periodic: true }, 'self', true)).toMatchObject({
      periodic: true, sound: null, trauma: 0,
    });
  });

  it('celebrates only a server-confirmed lethal local hit', () => {
    expect(combatFeedback({ ...hit, hp: 0 }, 'self', true)?.defeated).toBe(true);
    expect(combatFeedback(hit, 'self', true)?.defeated).toBe(false);
    expect(combatFeedback({ ...hit, hp: 0, attackerId: 'other' }, 'self', true)?.defeated).toBe(false);
    expect(combatFeedback({ ...hit, hp: 0, amount: 0, dodged: true }, 'self', true)?.defeated).toBe(false);
  });

  it('keeps a dodge distinct from an impact and ignores empty or invalid damage', () => {
    expect(combatFeedback({ ...hit, amount: 0, dodged: true }, 'self', true)).toMatchObject({ sound: 'dodge', trauma: 0 });
    expect(combatFeedback({ ...hit, amount: 0 }, 'self', true)).toBeNull();
    expect(combatFeedback({ ...hit, amount: NaN }, 'self', true)).toBeNull();
  });
});
