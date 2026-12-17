import assert from 'node:assert/strict';
import test from 'node:test';
import {
  countByDifficulty,
  filterByDifficulty,
  normalizeItemDifficulty,
} from './difficultyFilter.ts';

test('normalizeItemDifficulty defaults unknown or missing values to medium', () => {
  assert.equal(normalizeItemDifficulty('easy'), 'easy');
  assert.equal(normalizeItemDifficulty(' HARD '), 'hard');
  assert.equal(normalizeItemDifficulty(undefined), 'medium');
  assert.equal(normalizeItemDifficulty('expert'), 'medium');
});

test('filterByDifficulty filters items by selected difficulty and preserves all on "all"', () => {
  const items = [
    { id: '1', difficulty: 'easy' },
    { id: '2' },
    { id: '3', difficulty: 'hard' },
    { id: '4', difficulty: 'medium' },
  ];

  assert.deepEqual(
    filterByDifficulty(items, 'all').map((i) => i.id),
    ['1', '2', '3', '4'],
  );
  assert.deepEqual(
    filterByDifficulty(items, 'easy').map((i) => i.id),
    ['1'],
  );
  assert.deepEqual(
    filterByDifficulty(items, 'medium').map((i) => i.id),
    ['2', '4'],
  );
  assert.deepEqual(
    filterByDifficulty(items, 'hard').map((i) => i.id),
    ['3'],
  );
});

test('countByDifficulty accurately counts all, easy, medium, and hard items', () => {
  const items = [
    { id: '1', difficulty: 'easy' },
    { id: '2', difficulty: 'easy' },
    { id: '3' },
    { id: '4', difficulty: 'hard' },
  ];

  assert.deepEqual(countByDifficulty(items), {
    all: 4,
    easy: 2,
    medium: 1,
    hard: 1,
  });
});
