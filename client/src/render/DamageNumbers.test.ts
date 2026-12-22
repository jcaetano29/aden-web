// @vitest-environment jsdom
import { afterEach, describe, it, expect, vi } from "vitest";
import * as THREE from "three";
import { CSS2DObject, CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import { DamageNumbers } from "./DamageNumbers.js";

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("DamageNumbers", () => {
  it('keeps the impact animation after CSS2D projects the label', () => {
    vi.spyOn(performance, 'now').mockReturnValue(0);
    const scene = new THREE.Scene(), numbers = new DamageNumbers(scene);
    const camera = new THREE.PerspectiveCamera(60, 1, .1, 100);
    camera.position.set(0, 3, 8); camera.lookAt(0, 2, 0);
    const renderer = new CSS2DRenderer(); renderer.setSize(400, 400);
    numbers.spawn(new THREE.Vector3(0, 2, 0), 50);
    numbers.update(0); renderer.render(scene, camera);
    const anchor = (scene.children[0] as CSS2DObject).element;
    expect(anchor.style.transform).toContain('translate(');
    expect(anchor.firstElementChild?.getAttribute('style')).toContain('scale(');
    expect(anchor.textContent).toBe('50');
  });

  it('distinguishes damage received and keeps periodic/nearby hits less prominent', () => {
    const scene = new THREE.Scene(), numbers = new DamageNumbers(scene), pos = new THREE.Vector3();
    numbers.spawn(pos, 50, { perspective: 'outgoing' });
    numbers.spawn(pos, 50, { perspective: 'incoming' });
    numbers.spawn(pos, 50, { perspective: 'outgoing', periodic: true });
    numbers.spawn(pos, 50, { perspective: 'nearby' });
    const labels = scene.children.map(child => (child as CSS2DObject).element.firstElementChild as HTMLElement);
    expect(labels[0]?.textContent).toBe('50');
    expect(labels[1]?.textContent).toBe('−50');
    expect(labels[0]?.style.color).not.toBe(labels[1]?.style.color);
    expect(parseFloat(labels[2]?.style.fontSize)).toBeLessThan(parseFloat(labels[0]?.style.fontSize));
    expect(parseFloat(labels[3]?.style.fontSize)).toBeLessThan(parseFloat(labels[0]?.style.fontSize));
  });

  it('keeps labels stationary with reduced motion while still expiring them', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const now = vi.spyOn(performance, 'now').mockReturnValue(0);
    const scene = new THREE.Scene(), numbers = new DamageNumbers(scene);
    numbers.spawn(new THREE.Vector3(0, 2, 0), 50);
    const obj = scene.children[0] as CSS2DObject, startY = obj.position.y;
    now.mockReturnValue(80); numbers.update(.08);
    expect(obj.position.y).toBe(startY);
    expect((obj.element.firstElementChild as HTMLElement)?.style.transform).toBe('scale(1)');
    now.mockReturnValue(1500); numbers.update(1.5);
    expect(scene.children).toHaveLength(0);
  });

  it('bounds labels during crowded combat and discards zero damage', () => {
    const scene = new THREE.Scene(), numbers = new DamageNumbers(scene), pos = new THREE.Vector3();
    numbers.spawn(pos, 0);
    expect(scene.children).toHaveLength(0);
    for (let i = 0; i < 200; i++) numbers.spawn(pos, i + 1);
    expect(scene.children.length).toBeLessThanOrEqual(48);
    expect((scene.children.at(-1) as CSS2DObject).element.textContent).toBe('200');
  });

  it('keeps local impacts readable when other players fill the label budget', () => {
    const scene = new THREE.Scene(), numbers = new DamageNumbers(scene), pos = new THREE.Vector3();
    numbers.spawn(pos, 99, { perspective: 'incoming' });
    for (let i = 0; i < 100; i++) numbers.spawn(pos, 5, { perspective: 'nearby' });
    expect(scene.children.some(child => (child as CSS2DObject).element.textContent === '−99')).toBe(true);
    numbers.spawn(pos, 80, { perspective: 'outgoing' });
    expect(scene.children.some(child => (child as CSS2DObject).element.textContent === '−99')).toBe(true);
    expect(scene.children.some(child => (child as CSS2DObject).element.textContent === '80')).toBe(true);
    expect(scene.children.length).toBeLessThanOrEqual(48);
  });

  it("separa golpes simultáneos y elimina números vencidos", () => {
    const now = vi.spyOn(performance, "now").mockReturnValue(0);
    const scene = new THREE.Scene(), numbers = new DamageNumbers(scene);
    const pos = new THREE.Vector3(1, 2, 3);
    numbers.spawn(pos, 12); numbers.spawn(pos, 18);
    expect(scene.children[0].position.equals(scene.children[1].position)).toBe(false);
    expect((scene.children[0] as any).element.textContent).toBe('12');
    expect((scene.children[1] as any).element.textContent).toBe('18');
    now.mockReturnValue(1200); numbers.update(.1);
    expect(scene.children).toHaveLength(0);
    now.mockRestore();
  });
});
