/**
 * Luz de cada región. Las intensidades están en las unidades físicas de three
 * (r155+): un sol de exterior ronda 4 y una sala iluminada por fuego, 1–2.
 */
export interface ZoneMood {
  sun: number; sunPower: number;
  sky: number; ground: number; fill: number;
  fog: number; fogNear: number; fogFar: number;
  exposure: number; saturation: number;
  shadowTint: number; lightTint: number;
  clouds: number;
  motes: number; moteStyle: 'polvo' | 'luciernagas' | 'ceniza' | 'brasas';
}

const MOODS: Record<string, ZoneMood> = {
  // Tarde dorada sobre la piedra: sol cálido contra un cielo frío.
  pueblo: { sun: 0xffd9a3, sunPower: 4.6, sky: 0xa6c6ee, ground: 0x6e5c40, fill: 1.35, fog: 0xa9bccb, fogNear: 58, fogFar: 185,
    exposure: 1.02, saturation: 1.08, shadowTint: 0xf2f6ff, lightTint: 0xfffaf0, clouds: .3, motes: 0xffe7b8, moteStyle: 'polvo' },
  bosque: { sun: 0xffe2b4, sunPower: 4.2, sky: 0xa6c4b4, ground: 0x47482a, fill: 1.25, fog: 0x99b09c, fogNear: 36, fogFar: 145,
    exposure: 1, saturation: 1.1, shadowTint: 0xeefaf2, lightTint: 0xfffbe8, clouds: .42, motes: 0xe4ff8a, moteStyle: 'luciernagas' },
  ruinas: { sun: 0xffd2ae, sunPower: 3.8, sky: 0xa09cd0, ground: 0x504850, fill: 1.35, fog: 0x81769a, fogNear: 34, fogFar: 135,
    exposure: 1.02, saturation: 1.06, shadowTint: 0xf3efff, lightTint: 0xfff5ec, clouds: .3, motes: 0xcdb6ff, moteStyle: 'polvo' },
  yermo: { sun: 0xffc79c, sunPower: 4.1, sky: 0xb4a4a6, ground: 0x4a3830, fill: 1.25, fog: 0x8d6152, fogNear: 30, fogFar: 128,
    exposure: 1.06, saturation: 1.05, shadowTint: 0xfff0ec, lightTint: 0xfff4e6, clouds: .3, motes: 0xcfc4bc, moteStyle: 'ceniza' },
  trono: { sun: 0xffc0ae, sunPower: 3, sky: 0x9088b4, ground: 0x3a2c38, fill: 1.55, fog: 0x3e344c, fogNear: 28, fogFar: 112,
    exposure: 1.1, saturation: 1.08, shadowTint: 0xf2ecff, lightTint: 0xfff2ee, clouds: 0, motes: 0xff8a70, moteStyle: 'ceniza' },
  marismas: { sun: 0xdcefd0, sunPower: 3, sky: 0x8cc8c4, ground: 0x36483a, fill: 1.5, fog: 0x7ba39d, fogNear: 28, fogFar: 128,
    exposure: 1.04, saturation: 1.05, shadowTint: 0xeafaf8, lightTint: 0xfafff2, clouds: .3, motes: 0xa8ffe4, moteStyle: 'luciernagas' },
  monasterio: { sun: 0xffeac4, sunPower: 4, sky: 0xb2cad6, ground: 0x6c6450, fill: 1.3, fog: 0xa6b5b2, fogNear: 42, fogFar: 150,
    exposure: .95, saturation: 1.04, shadowTint: 0xf0f6fb, lightTint: 0xfffbf0, clouds: .36, motes: 0xfff2cf, moteStyle: 'polvo' },
  minas: { sun: 0xffdcb8, sunPower: 2.1, sky: 0x8d8c9a, ground: 0x3c2d20, fill: 1.15, fog: 0x4a413b, fogNear: 28, fogFar: 118,
    exposure: 1.1, saturation: 1.05, shadowTint: 0xf0f3ff, lightTint: 0xfff6ea, clouds: 0, motes: 0xd8c3a4, moteStyle: 'polvo' },
  fragua: { sun: 0xffc9a4, sunPower: 2.3, sky: 0x9a8a90, ground: 0x5a3422, fill: 1.4, fog: 0x4c3028, fogNear: 28, fogFar: 118,
    exposure: 1.1, saturation: 1.08, shadowTint: 0xfff0ee, lightTint: 0xfff4e4, clouds: 0, motes: 0xff9a4a, moteStyle: 'brasas' },
  cripta: { sun: 0xc4d0ff, sunPower: 1.7, sky: 0x8a94c0, ground: 0x36303e, fill: 1.4, fog: 0x1b1a30, fogNear: 26, fogFar: 95,
    exposure: 1.14, saturation: 1.05, shadowTint: 0xecf0ff, lightTint: 0xfff8ee, clouds: 0, motes: 0x9fb8ff, moteStyle: 'polvo' },
  castillo: { sun: 0xd4c8f6, sunPower: 1.9, sky: 0x8d84ac, ground: 0x3a2832, fill: 1.35, fog: 0x150e1e, fogNear: 30, fogFar: 112,
    exposure: 1.12, saturation: 1.08, shadowTint: 0xf2ecff, lightTint: 0xfff2ea, clouds: 0, motes: 0xff7a5a, moteStyle: 'brasas' },
};

export function zoneMood(id: string): ZoneMood { return MOODS[id] ?? MOODS.pueblo; }
