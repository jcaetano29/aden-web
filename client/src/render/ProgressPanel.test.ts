// @vitest-environment jsdom
import { afterEach, describe, it, expect, vi } from "vitest";
import { ProgressPanel } from "./ProgressPanel.js";
import { SupportPanel } from './SupportPanel.js';

afterEach(() => { document.body.innerHTML = ''; });

function view(over: Partial<Parameters<ProgressPanel["update"]>[0]> = {}) {
  return {
    loginStreak: 3,
    dailyQuestId: "d_hunt",
    dailyProgress: 4,
    dailyDone: false,
    totalKills: 12,
    title: "",
    achievements: [] as string[],
    ...over,
  };
}

describe("ProgressPanel", () => {
  it('offers voluntary support during play and preserves the action across progress updates', () => {
    const support = new SupportPanel(document.body, { supportUrl: null });
    const panel = new ProgressPanel(() => {}, () => support.open());
    panel.mount(); panel.setVisible(true); panel.update(view());
    const action = document.querySelector<HTMLButtonElement>('[data-progress-support]')!;
    expect(action).not.toBeNull();
    panel.update(view({ totalKills: 13 }));
    expect(document.querySelector('[data-progress-support]')).toBe(action);
    action.focus(); action.click();
    expect(document.querySelector<HTMLElement>('[data-support-panel]')!.hidden).toBe(false);
    support.close();
    expect(document.activeElement).toBe(action);
    expect(panel.isVisible()).toBe(true);
    support.dispose();
  });

  it('omits the support action when no opener is provided', () => {
    const panel = new ProgressPanel(() => {}); panel.mount(); panel.setVisible(true);
    expect(document.querySelector('[data-progress-support]')).toBeNull();
  });

  it("muestra la racha y la misión diaria cuando está visible", () => {
    const panel = new ProgressPanel(() => {});
    panel.mount(document.body);
    panel.setVisible(true);
    panel.update(view());
    expect(document.body.textContent).toContain("Racha de login");
    expect(document.body.textContent).toContain("3");
    expect(document.body.textContent).toContain("Caza del día"); // desc de d_hunt
  });

  it("un logro desbloqueado con título ofrece 'Lucir' y dispara onSetTitle", () => {
    const onSetTitle = vi.fn();
    const panel = new ProgressPanel(onSetTitle);
    panel.mount(document.body);
    panel.setVisible(true);
    panel.update(view({ achievements: ["first_blood"], title: "" }));

    const btn = [...document.querySelectorAll("button")].find((b) => b.textContent === "Lucir");
    expect(btn).toBeDefined();
    btn!.click();
    expect(onSetTitle).toHaveBeenCalledWith("Novato");
  });

  it("oculto no renderiza (update es no-op)", () => {
    const panel = new ProgressPanel(() => {});
    panel.mount(document.body);
    // sin setVisible(true): no debe volcar contenido dinámico
    panel.update(view({ loginStreak: 99 }));
    expect(document.body.textContent).not.toContain("99");
  });
});
