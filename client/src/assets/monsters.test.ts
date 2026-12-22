import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { MOB_MODEL_NAMES, SCULPTED_MODELS, modelUrl } from './manifest.js';
import { selectClip } from '../render/animation.js';

const read = (name: string) => {
  const file = readFileSync(new URL(`../../public${modelUrl(name)}`, import.meta.url));
  return { size: file.length, json: JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()) };
};

it.each(Object.keys(SCULPTED_MODELS))('%s ships one light, fully animated, skinned mesh', name => {
  expect(MOB_MODEL_NAMES).toContain(name);
  const { size, json } = read(name);
  expect(size).toBeLessThan(800 * 1024);
  expect(json.meshes).toHaveLength(1); expect(json.meshes[0].primitives).toHaveLength(1);
  const { attributes, indices } = json.meshes[0].primitives[0];
  expect(Object.keys(attributes).sort()).toEqual(['COLOR_0', 'JOINTS_0', 'NORMAL', 'POSITION', 'TEXCOORD_0', 'WEIGHTS_0']);
  expect(json.accessors[indices].count / 3).toBeLessThan(20000);
  const clips = json.animations.map((a: { name: string }) => a.name);
  for (const kind of ['idle', 'walk', 'attack', 'hit', 'death'] as const) expect(selectClip(clips, kind)).toBeTruthy();
  expect(selectClip(clips, 'attack')).toBe('Primary_Attack');
});
