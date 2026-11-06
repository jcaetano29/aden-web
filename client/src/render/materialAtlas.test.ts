import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

class TestImage {
  static all: TestImage[] = [];
  // Real shipped atlases are 1254 square: the base 4x4 cells are fractional.
  width = 1254;
  height = 1254;
  value = 50;
  src = '';
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() { TestImage.all.push(this); }
}
class TestPixels {
  data: Uint8ClampedArray;
  constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); }
}
class TestCanvas {
  width = 0;
  height = 0;
  pixels?: TestPixels;
  value = 0;
  getContext() {
    return {
      drawImage: (image: TestImage) => { this.value = image.value; },
      getImageData: (_x: number, _y: number, width: number, height: number) => {
        const pixels = new TestPixels(width, height);
        pixels.data.fill(this.value);
        return pixels;
      },
      putImageData: (pixels: TestPixels) => { this.pixels = pixels; },
    };
  }
  toDataURL() { return 'data:image/webp;base64,test'; }
}

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  TestImage.all = [];
  vi.stubGlobal('Image', TestImage);
  vi.stubGlobal('ImageData', TestPixels);
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', {
    createElement: () => new TestCanvas(),
    documentElement: { style: { setProperty: vi.fn() } },
  });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('material atlas loading', () => {
  it.each([false, true])('waits for both atlases and gives terrain precedence (terrain first: %s)', async (terrainFirst) => {
    const atlas = await import('./materialAtlas.js');
    const ready = atlas.preloadMaterialAtlas();
    expect(atlas.preloadMaterialAtlas()).toBe(ready);
    expect(TestImage.all.map(image => image.src)).toEqual(['/textures/aden-material-atlas.png', '/textures/aden-terrain-atlas-v2.png']);
    const [base, terrain] = TestImage.all;
    terrain.value = 180;
    (terrainFirst ? terrain : base).onload!();
    expect(atlas.surfaceMaps('grass')).toBeUndefined();
    (terrainFirst ? base : terrain).onload!();
    await ready;
    const pixel = (kind: Parameters<typeof atlas.surfaceMaps>[0], map: 'color' | 'roughness' = 'color') =>
      (atlas.surfaceMaps(kind)![map].image as TestCanvas).pixels!.data[0];
    for (const kind of ['grass', 'earth', 'gravel', 'lava'] as const) expect(pixel(kind)).toBe(180);
    expect(pixel('stone')).toBe(50);
    expect(pixel('cloth')).toBe(130);
    expect(pixel('stone', 'roughness')).toBeGreaterThanOrEqual(224);
    expect(pixel('metal', 'roughness')).toBeGreaterThanOrEqual(209);
  });

  it.each(['error', 'timeout', 'invalid'] as const)('keeps base maps when terrain has %s and ignores late callbacks', async (failure) => {
    const atlas = await import('./materialAtlas.js');
    const ready = atlas.preloadMaterialAtlas();
    const [base, terrain] = TestImage.all;
    const lateLoad = terrain.onload!;
    base.onload!();
    if (failure === 'error') terrain.onerror!();
    if (failure === 'invalid') { terrain.height = 100; terrain.onload!(); }
    if (failure === 'timeout') await vi.advanceTimersByTimeAsync(15000);
    await ready;
    const maps = atlas.surfaceMaps('grass');
    expect((maps!.color.image as TestCanvas).pixels!.data[0]).toBe(50);
    terrain.value = 180;
    lateLoad();
    expect(atlas.surfaceMaps('grass')).toBe(maps);
  });

  it.each(['error', 'timeout'] as const)('loads terrain independently when base has %s', async (failure) => {
    const atlas = await import('./materialAtlas.js');
    const ready = atlas.preloadMaterialAtlas();
    TestImage.all[1].onload!();
    if (failure === 'error') TestImage.all[0].onerror!();
    else await vi.advanceTimersByTimeAsync(15000);
    await ready;
    expect(atlas.surfaceMaps('stone')).toBeUndefined();
    expect(atlas.surfaceMaps('grass')).toBeDefined();
  });

  it('uses procedural fallback when both downloads fail', async () => {
    const atlas = await import('./materialAtlas.js');
    const ready = atlas.preloadMaterialAtlas();
    for (const image of TestImage.all) image.onerror!();
    await ready;
    for (const kind of atlas.SURFACE_KINDS) expect(atlas.surfaceMaps(kind)).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('settles with procedural fallback when both time out and ignores late loads', async () => {
    const atlas = await import('./materialAtlas.js');
    const ready = atlas.preloadMaterialAtlas();
    const lateLoads = TestImage.all.map(image => image.onload!);
    await vi.advanceTimersByTimeAsync(15000);
    await ready;
    for (const load of lateLoads) load();
    for (const kind of atlas.SURFACE_KINDS) expect(atlas.surfaceMaps(kind)).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });
});
