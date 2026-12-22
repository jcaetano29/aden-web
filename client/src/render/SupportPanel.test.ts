// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SupportPanel } from './SupportPanel.js';

const panels: SupportPanel[] = [];
function createPanel(supportUrl: string | null = null): SupportPanel {
  const panel = new SupportPanel(document.body, { supportUrl });
  panels.push(panel);
  return panel;
}
function dialog(): HTMLElement {
  return document.querySelector<HTMLElement>('[role="dialog"]')!;
}
function key(key: string, shiftKey = false): KeyboardEvent {
  return new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true });
}

afterEach(() => {
  panels.splice(0).forEach(panel => panel.dispose());
  vi.unstubAllEnvs();
  document.body.innerHTML = '';
});

describe('SupportPanel', () => {
  it('keeps the default payment action disabled while explaining that play is free', () => {
    vi.stubEnv('VITE_SUPPORT_URL', '');
    const panel = new SupportPanel(); panels.push(panel);
    expect(document.querySelector<HTMLElement>('[data-support-panel]')!.hidden).toBe(true);
    panel.open();
    expect(dialog().getAttribute('aria-modal')).toBe('true');
    expect(dialog().textContent).toContain('Aportes aún no disponibles');
    expect(dialog().textContent).toContain('Jugar es gratis');
    expect(dialog().querySelector<HTMLButtonElement>('[data-support-action]')!.disabled).toBe(true);
    expect(dialog().querySelector('a')).toBeNull();
  });

  it('shows the actual provider and a protected external link only for a valid destination', () => {
    const panel = createPanel('https://support.example.org/aden?campaign=world');
    panel.open();
    const action = dialog().querySelector<HTMLAnchorElement>('a')!;
    expect(action.href).toBe('https://support.example.org/aden?campaign=world');
    expect(action.target).toBe('_blank');
    expect(action.rel.split(' ')).toEqual(expect.arrayContaining(['noopener', 'noreferrer']));
    expect(dialog().textContent).toContain('support.example.org');
    expect(dialog().textContent).toContain('pestaña nueva');
    expect(dialog().textContent).toContain('no otorga ventajas');
  });

  it('uses the public build configuration when no override is supplied', () => {
    vi.stubEnv('VITE_SUPPORT_URL', 'https://support.example.org/from-environment');
    const panel = new SupportPanel(); panels.push(panel); panel.open();
    expect(dialog().querySelector<HTMLAnchorElement>('a')!.href).toBe('https://support.example.org/from-environment');
  });

  it('does not render a link when configuration contains an unsafe destination', () => {
    createPanel('javascript:alert(1)').open();
    expect(dialog().querySelector('a')).toBeNull();
    expect(dialog().querySelector<HTMLButtonElement>('[data-support-action]')!.disabled).toBe(true);
  });

  it('traps focus in both directions and restores the opener after Escape', () => {
    const opener = document.createElement('button'); document.body.append(opener); opener.focus();
    const panel = createPanel('https://support.example.org/aden'); panel.open();
    const close = dialog().querySelector<HTMLButtonElement>('[data-support-close]')!;
    const back = dialog().querySelector<HTMLButtonElement>('[data-support-back]')!;
    expect(document.activeElement).toBe(close);
    expect(opener.hasAttribute('inert')).toBe(true);
    close.dispatchEvent(key('Tab', true));
    expect(document.activeElement).toBe(back);
    back.dispatchEvent(key('Tab'));
    expect(document.activeElement).toBe(close);
    close.dispatchEvent(key('Escape'));
    expect(document.querySelector<HTMLElement>('[data-support-panel]')!.hidden).toBe(true);
    expect(document.activeElement).toBe(opener);
    expect(opener.hasAttribute('inert')).toBe(false);
  });

  it('keeps focus inside the modal if another script tries to focus the background', () => {
    const opener = document.createElement('button'); document.body.append(opener);
    createPanel().open();
    opener.focus();
    expect(dialog().contains(document.activeElement)).toBe(true);
  });

  it('keeps focus in the dialog when Tab starts on the dialog itself', () => {
    createPanel().open(); dialog().focus();
    dialog().dispatchEvent(key('Tab', true));
    expect(document.activeElement).toBe(dialog().querySelector('[data-support-back]'));
  });

  it('makes background branches inert when mounted inside an application container', () => {
    const app = document.createElement('main');
    const opener = document.createElement('button'); app.append(opener);
    const sibling = document.createElement('aside'); document.body.append(app, sibling);
    const panel = new SupportPanel(app, { supportUrl: null }); panels.push(panel); panel.open();
    expect(opener.hasAttribute('inert')).toBe(true);
    expect(sibling.hasAttribute('inert')).toBe(true);
    expect(app.hasAttribute('inert')).toBe(false);
    panel.close();
    expect(opener.hasAttribute('inert')).toBe(false);
    expect(sibling.hasAttribute('inert')).toBe(false);
  });

  it('does not forward modal keys to game shortcuts', () => {
    createPanel().open();
    let received = 0;
    const onGameKey = () => { received += 1; };
    document.body.addEventListener('keydown', onGameKey);
    dialog().dispatchEvent(key('1'));
    document.body.removeEventListener('keydown', onGameKey);
    expect(received).toBe(0);
  });

  it('closes on the backdrop and keeps existing inert elements inert', () => {
    const alreadyInert = document.createElement('div'); alreadyInert.setAttribute('inert', ''); document.body.append(alreadyInert);
    const panel = createPanel(); panel.open();
    dialog().click();
    expect(document.querySelector<HTMLElement>('[data-support-panel]')!.hidden).toBe(false);
    document.querySelector<HTMLElement>('[data-support-panel]')!.click();
    expect(document.querySelector<HTMLElement>('[data-support-panel]')!.hidden).toBe(true);
    expect(alreadyInert.hasAttribute('inert')).toBe(true);
  });

  it('restores the background when disposed and removes its focus guard', () => {
    const opener = document.createElement('button'); document.body.append(opener); opener.focus();
    const panel = createPanel(); panel.open(); panel.open(); panel.dispose();
    expect(document.querySelector('[data-support-panel]')).toBeNull();
    expect(opener.hasAttribute('inert')).toBe(false);
    expect(document.activeElement).toBe(opener);
    const other = document.createElement('button'); document.body.append(other); other.focus();
    expect(document.activeElement).toBe(other);
    expect(() => panel.dispose()).not.toThrow();
  });
});
