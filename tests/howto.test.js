import test from 'node:test';
import assert from 'node:assert/strict';
import { HOWTO } from '../data/howto.js';
import { buildScene } from '../src/howto-scenes.js';

const TITLES = ['Мета', 'Керування', 'Генератори й код', 'Вікторини', 'Мисливець', 'Вікна', 'Палети', 'Поради з правил', 'Поранення й лікування', 'Сундуки й предмети', 'Перки', 'Складність', 'Тренування', 'Поки тебе не помітили', 'Відкрите місце', 'Луп навколо вікна', 'Луп навколо палети', 'Довга погоня', 'Кінцівка'];

test('every scene id in HOWTO builds a valid state', () => {
  for (const { scene } of HOWTO) {
    if (!scene || scene === 'keys') continue; // null: no picture; keys: HTML diagram
    const s = buildScene(scene);
    assert.ok(s.map && s.survivor && s.hunter, scene);
    assert.ok(s.survivor.x > 0 && s.survivor.y > 0 && s.survivor.x < s.map.w && s.survivor.y < s.map.h, scene);
  }
});

test('every original section title appears exactly once', () => {
  const got = HOWTO.flatMap((t) => t.sections.map((x) => x.title));
  assert.deepEqual([...got].sort(), [...TITLES].sort());
});
