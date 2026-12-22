// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RewardFeed } from './RewardFeed.js';

afterEach(() => { vi.useRealTimers(); document.body.replaceChildren(); });

describe('reward feed', () => {
  it('waits for gameplay before showing login rewards and preserves their reading time', () => {
    vi.useFakeTimers();
    const feed = new RewardFeed();
    feed.push({ id: 'day', kind: 'daily', title: 'Día 1', detail: '+20 oro' });
    vi.advanceTimersByTime(30000);
    expect(document.querySelector<HTMLElement>('[data-reward-feed]')?.hidden).toBe(true);
    feed.start();
    expect(document.body.textContent).toContain('Día 1');
    vi.advanceTimersByTime(2000);
    expect(document.querySelector<HTMLElement>('[data-reward-feed]')?.hidden).toBe(false);
    feed.dispose();
  });

  it('queues consecutive milestones without replacing the current reward', () => {
    vi.useFakeTimers();
    const feed = new RewardFeed(); feed.start();
    feed.push({ id: 'level-2', kind: 'level', title: 'Nivel 2', detail: 'Nuevos atributos' });
    feed.push({ id: 'achievement', kind: 'achievement', title: 'Primera Sangre', detail: 'Título Novato' });
    expect(document.body.textContent).toContain('Nivel 2');
    expect(document.body.textContent).not.toContain('Primera Sangre');
    vi.advanceTimersByTime(5000);
    expect(document.body.textContent).toContain('Primera Sangre');
    vi.advanceTimersByTime(5000);
    expect(document.querySelector<HTMLElement>('[data-reward-feed]')?.hidden).toBe(true);
    feed.dispose();
  });

  it('deduplicates active events, treats details as text, and releases timers on disposal', () => {
    vi.useFakeTimers();
    const feed = new RewardFeed(); feed.start();
    const reward = { id: 'same', kind: 'achievement' as const, title: '<img src=x>', detail: '<b>Un título</b>' };
    feed.push(reward); feed.push(reward);
    expect(document.body.textContent).toContain('<img src=x>');
    expect(document.querySelector('img')).toBeNull();
    vi.advanceTimersByTime(5000);
    expect(document.querySelector<HTMLElement>('[data-reward-feed]')?.hidden).toBe(true);
    feed.push({ ...reward, id: 'later' });
    feed.dispose();
    expect(vi.getTimerCount()).toBe(0);
    expect(document.querySelector('[data-reward-feed]')).toBeNull();
  });

  it('bounds a burst of rewards and keeps the most recent milestones', () => {
    vi.useFakeTimers();
    const feed = new RewardFeed(); feed.start();
    for (let i = 1; i <= 30; i++) feed.push({ id: String(i), kind: 'level', title: `Nivel ${i}`, detail: 'Atributos disponibles' });
    let shown = 0, latest = '';
    while (!document.querySelector<HTMLElement>('[data-reward-feed]')!.hidden && shown < 50) {
      latest = document.querySelector('[data-reward-title]')!.textContent!;
      shown++; vi.advanceTimersByTime(5000);
    }
    expect(shown).toBeLessThanOrEqual(9);
    expect(latest).toBe('Nivel 30');
    feed.dispose();
  });
});
