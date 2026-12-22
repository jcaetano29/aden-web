// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { SKILLS } from '@aden/shared';
import { skillGlyph, skillIcon } from './skillIcons.js';

it('draws a tinted silhouette for every skill in the catalog', () => {
  for (const skill of Object.values(SKILLS)) {
    const icon = skillIcon(skill);
    expect(icon.querySelector('path')?.getAttribute('d')?.length, skill.id).toBeGreaterThan(20);
    expect(icon.getAttribute('aria-hidden')).toBe('true');
  }
});

it('uses the matching gesture for arrows, shields and heals', () => {
  expect(skillGlyph(SKILLS.aimed_shot)).toBe('flecha');
  expect(skillGlyph(SKILLS.shield_bash)).toBe('escudo');
  expect(skillGlyph(SKILLS.second_wind)).toBe('cura');
});
