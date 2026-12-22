// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClassSelect } from './ClassSelect.js';

const mounted: ClassSelect[] = [];
function setup(onSupport = vi.fn()) {
  const preview = { show: vi.fn(), rotate: vi.fn(), zoom: vi.fn(), focus: vi.fn(), setVisible: vi.fn(), dispose: vi.fn() };
  const select = new ClassSelect(document.body, { preloadHeroes: async () => {} } as any, { createPreview: () => preview, onSupport });
  mounted.push(select);
  return { select, preview, onSupport };
}
afterEach(() => { mounted.splice(0).forEach(select => select.remove()); document.body.replaceChildren(); });

describe('Discovering Aden', () => {
  it('carries a discovered class into creation and submits that class', async () => {
    const { select, preview } = setup();
    await select.ready;
    const result = select.create();
    document.querySelector<HTMLButtonElement>('[data-preview-class="mage"]')!.click();
    expect(preview.show).toHaveBeenLastCalledWith('mage', expect.anything());
    expect(document.querySelector('[data-class-story]')!.textContent).toContain('magia');
    document.querySelector<HTMLButtonElement>('.character-showcase-play')!.click();
    expect(document.querySelector('.character-select')!.getAttribute('data-mode')).toBe('create');
    expect(document.querySelector('[data-class="mage"]')!.getAttribute('aria-pressed')).toBe('true');
    const name = document.querySelector<HTMLInputElement>('input[autocomplete="username"]')!;
    const password = document.querySelector<HTMLInputElement>('input[type="password"]')!;
    name.value = 'Arcanist'; password.value = 'local-test-password';
    name.dispatchEvent(new Event('input')); password.dispatchEvent(new Event('input'));
    document.querySelector<HTMLButtonElement>('.character-enter')!.click();
    expect(await result).toMatchObject({ className: 'mage', mode: 'create' });
    expect(preview.setVisible).toHaveBeenLastCalledWith(false);
  });

  it('reuses one preview stage when moving between discovery and creation', async () => {
    const { select } = setup();
    await select.ready;
    void select.create();
    const stage = document.querySelector('.character-stage');
    expect(stage!.closest('.character-showcase')).not.toBeNull();
    document.querySelector<HTMLButtonElement>('[data-mode="create"]')!.click();
    expect(stage!.closest('.character-creation')).not.toBeNull();
    document.querySelector<HTMLButtonElement>('[data-mode="login"]')!.click();
    expect(stage!.closest('.character-showcase')).not.toBeNull();
    expect(document.querySelectorAll('.character-stage')).toHaveLength(1);
  });

  it('opens support only on an explicit action', () => {
    const { onSupport } = setup();
    expect(onSupport).not.toHaveBeenCalled();
    document.querySelector<HTMLButtonElement>('[data-open-support]')!.click();
    expect(onSupport).toHaveBeenCalledTimes(1);
  });

  it('does not steal focus after a visitor starts exploring', async () => {
    vi.useFakeTimers();
    try {
      const { select } = setup();
      await select.ready;
      void select.create();
      const explorer = document.querySelector<HTMLButtonElement>('[data-preview-class="mage"]')!;
      explorer.focus();
      await vi.advanceTimersByTimeAsync(100);
      expect(document.activeElement).toBe(explorer);
    } finally { vi.useRealTimers(); }
  });
});
