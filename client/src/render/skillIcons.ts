import type { SkillConfig } from '@aden/shared';

/** Siluetas de 24×24 dibujadas a mano: una por gesto, no una por habilidad. */
const GLYPHS = {
  tajo: 'M3 20C4 11 11 4 21 3c-7 4-9 8-10 12-2-1-5 1-8 5Z M12 17c1-3 3-7 7-10-2 5-3 8-7 10Z',
  espada: 'M20 3l-1 5-9 9-3-3 9-9 4-2Z M5 13l6 6-1.5 1.5-2-2L4.5 21.5 2.5 19.5l3-3-2-2L5 13Z',
  daga: 'M21 3 12.5 15.5l-4-4L21 3Z M7 12l5 5-1.4 1.4-1.6-1.2L5.5 21 3 18.500l3.800-3.500L5.600 13.400 7 12Z',
  escudo: 'M12 2l8 3v6c0 5-3.500 9-8 11-4.500-2-8-6-8-11V5l8-3Zm0 3.200L7 7v4c0 3.300 2 6.300 5 7.900V5.200Z',
  fuego: 'M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 2.500 2.500 2.500 4C12.500 9 13 5.500 12 2Zm0 17.500a2.600 2.600 0 0 0 2.600-2.600c0-1.800-1.600-2.500-2.200-4.200-1.200 1.500-3 2.500-3 4.300A2.600 2.600 0 0 0 12 19.500Z',
  hielo: 'M11 2h2v4l2.500-1.500 1 1.700L13 8.300v2l1.800-1 3.300-1.900.2-3.200 2 .1-.200 2.200 2 1.200-1 1.700-1.900-1.100-3.400 2.700 3.400 2 1.900-1.100 1 1.700-2 1.200.200 2.200-2 .100-.200-3.200-5.100-2.900v2.200l3.500 2.100-1 1.700L13 18v4h-2v-4l-2.500 1.500-1-1.700L11 15.700v-2.200l-5.100 2.900-.200 3.200-2-.100.200-2.200-2-1.200 1-1.700 1.900 1.100L8.200 12 4.800 10l-1.900 1.100-1-1.700 2-1.200-.200-2.200 2-.100.200 3.200L11 12V8.300L7.500 6.200l1-1.700L11 6V2Z',
  cura: 'M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7V3Z',
  flecha: 'M21 3l-2 8-2.200-2.200L8 17.600 7.600 21 4.800 19.200 3 16.400l3.400-.400 8.800-8.800L13 5l8-2Z',
  viento: 'M3 8h11a2.500 2.500 0 1 0-2.500-2.500h-2A4.500 4.500 0 1 1 14 10H3V8Zm0 4h15a3.500 3.500 0 1 1-3.500 3.500h2A1.500 1.500 0 1 0 18 14H3v-2Zm0 4h8a3 3 0 1 1-3 3h2a1 1 0 1 0 1-1H3v-2Z',
  ojo: 'M12 5c5 0 8.500 4 10 7-1.500 3-5 7-10 7S3.500 15 2 12c1.500-3 5-7 10-7Zm0 2.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9Zm0 2.500a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z',
  furia: 'M12 2l2.500 5L20 5l-2 5.500 4 3-5 1 .500 5.500-4.500-3-3 5-2-5.500L3 18l2-5-3-4 5.500-.500L8 3.500l3 3L12 2Z',
  veneno: 'M12 2c4 5 7 8.500 7 13a7 7 0 0 1-14 0c0-4.500 3-8 7-13ZM9 13a1.700 1.700 0 1 0 0 3.400A1.700 1.700 0 0 0 9 13Zm5.500-1a1.300 1.300 0 1 0 0 2.600 1.300 1.300 0 0 0 0-2.600ZM13 17a1.200 1.200 0 1 0 0 2.400 1.200 1.200 0 0 0 0-2.400Z',
  meteoro: 'M21 2l-6 9 3-1-4 5a6 6 0 1 1-7-6l5-4-1 3 10-6ZM8 12.500a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  rayo: 'M14 2 5 13.500h5L8 22l11-13h-6l3-7h-2Z',
  arcano: 'M12 1.500l2.300 7.200 7.200 2.300-7.200 2.300L12 20.500l-2.300-7.200L2.500 11l7.200-2.300L12 1.500ZM19 16l.900 2.600 2.600.900-2.600.900L19 23l-.900-2.600-2.600-.900 2.600-.900L19 16Z',
} as const;
type Glyph = keyof typeof GLYPHS;

const BY_ID: Record<string, Glyph> = {
  shield_bash: 'escudo', shield_charge: 'escudo', guard: 'escudo', iron_will: 'escudo', last_stand: 'escudo',
  second_wind: 'cura', fireball: 'fuego', tome_flame: 'fuego', tome_hellfire: 'fuego', ice_lance: 'hielo', tome_ice: 'hielo', frost_nova: 'hielo',
  meteor: 'meteoro', tome_meteorite: 'meteoro', blink: 'viento', retreat: 'viento', tome_twister: 'viento', evasion: 'viento',
  brutal_strike: 'espada', power_strike: 'espada', cleave: 'tajo', charge: 'viento', bloodthirst: 'tajo', rage: 'furia', rampage: 'furia',
  backstab: 'daga', assassinate: 'daga', shadowstep: 'daga', vanish: 'ojo', eagle_focus: 'ojo', poison: 'veneno', tome_poison: 'veneno', tome_lightning: 'rayo',
};
const BY_TYPE: Record<string, Glyph> = { heal: 'cura', buff: 'furia', dash: 'viento', dot: 'veneno', damage: 'tajo' };

export function skillGlyph(skill: Pick<SkillConfig, 'id' | 'type' | 'projectile'>): Glyph {
  return BY_ID[skill.id] ?? (/shot|volley|arrow/.test(skill.id) ? 'flecha' : skill.id.startsWith('tome_') && skill.type === 'damage' ? 'arcano' : BY_TYPE[skill.type] ?? 'arcano');
}

/** Medallón con la silueta teñida por el color del efecto en el mundo. */
export function skillIcon(skill: Pick<SkillConfig, 'id' | 'type' | 'projectile' | 'vfxColor'>): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
  const tint = `#${(skill.vfxColor ?? 0xe8c878).toString(16).padStart(6, '0')}`;
  svg.setAttribute('viewBox', '-3 -3 30 30'); svg.setAttribute('aria-hidden', 'true');
  svg.dataset.skillIcon = skillGlyph(skill);
  svg.style.cssText = `width:100%;height:100%;display:block;color:${tint};filter:drop-shadow(0 1px 1px #000) drop-shadow(0 0 5px ${tint}88)`;
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', GLYPHS[skillGlyph(skill)]); path.setAttribute('fill', 'currentColor'); path.setAttribute('fill-rule', 'evenodd');
  svg.append(path);
  return svg;
}
