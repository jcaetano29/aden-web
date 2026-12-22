import { expect, it } from 'vitest';
import { QualityGovernor, requestedQuality } from './renderQuality.js';

it('steps down only after sustained slow frames and never below the lowest level', () => {
  const governor = new QualityGovernor(2);
  for (let i = 0; i < 1000; i++) expect(governor.sample(16)).toBe(false);
  let changes = 0;
  for (let i = 0; i < 1000; i++) if (governor.sample(50)) changes++;
  expect(changes).toBe(2);
  expect(governor.level).toBe(0);
});

it('ignores hidden tabs and loading hitches', () => {
  const governor = new QualityGovernor(2);
  for (let i = 0; i < 100; i++) expect(governor.sample(2000)).toBe(false);
  expect(governor.level).toBe(2);
});

it('reads an explicit quality from the address', () => {
  expect(requestedQuality('?calidad=baja')).toBe(0);
  expect(requestedQuality('?calidad=alta')).toBe(2);
  expect(requestedQuality('')).toBeUndefined();
});
