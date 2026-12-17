import type { TestDifficulty } from '../types/medpilot';

export type DifficultyFilterValue = 'all' | TestDifficulty;

export const DIFFICULTY_FILTER_OPTIONS: ReadonlyArray<{
  value: DifficultyFilterValue;
  label: string;
}> = [
  { value: 'all', label: 'All' },
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
];

export function normalizeItemDifficulty(raw?: unknown): TestDifficulty {
  if (typeof raw === 'string') {
    const cleaned = raw.trim().toLowerCase();
    if (cleaned === 'easy' || cleaned === 'medium' || cleaned === 'hard') {
      return cleaned;
    }
  }
  return 'medium';
}

export function filterByDifficulty<T extends { difficulty?: unknown }>(
  items: readonly T[],
  filter: DifficultyFilterValue,
): T[] {
  if (filter === 'all') {
    return [...items];
  }
  return items.filter((item) => normalizeItemDifficulty(item.difficulty) === filter);
}

export function countByDifficulty<T extends { difficulty?: unknown }>(
  items: readonly T[],
): Record<DifficultyFilterValue, number> {
  const counts: Record<DifficultyFilterValue, number> = {
    all: items.length,
    easy: 0,
    medium: 0,
    hard: 0,
  };
  for (const item of items) {
    const diff = normalizeItemDifficulty(item.difficulty);
    counts[diff] += 1;
  }
  return counts;
}
