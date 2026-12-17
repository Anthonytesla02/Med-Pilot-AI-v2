import type { TestDifficulty } from '../types/medpilot';

export const TEST_DIFFICULTY_OPTIONS: ReadonlyArray<{
  value: TestDifficulty;
  label: string;
  description: string;
}> = [
  { value: 'easy', label: 'Easy', description: 'Foundational recall & single-step STG checks' },
  { value: 'medium', label: 'Medium', description: 'Clinical application & dosing decisions' },
  { value: 'hard', label: 'Hard', description: 'Complex multi-step scenarios & law/pharmacy mastery' },
];

export function normalizeTestDifficulty(raw: unknown): TestDifficulty {
  if (raw === 'easy' || raw === 'medium' || raw === 'hard') {
    return raw;
  }
  return 'medium';
}

export function formatTestDifficultyLabel(difficulty: TestDifficulty): string {
  if (difficulty === 'easy') return 'Easy';
  if (difficulty === 'hard') return 'Hard';
  return 'Medium';
}

/**
 * Computes a one-time credit unlock price from question count and difficulty.
 * Strictly monotonic across both question-count tiers (per 20 questions) and
 * difficulty levels (easy < medium < hard) for any positive question count.
 */
export function calculatePracticeTestCreditCost(
  questionCount: number,
  difficulty: TestDifficulty = 'medium',
): number {
  const safeCount = Math.max(1, Math.round(Number.isFinite(questionCount) ? questionCount : 1));
  const questionTier = Math.max(1, Math.ceil(safeCount / 20));

  if (difficulty === 'easy') {
    return questionTier;
  }
  if (difficulty === 'hard') {
    return questionTier * 2 + 1;
  }
  // medium
  return questionTier + Math.max(1, Math.round(questionTier * 0.5));
}

export function resolveEffectiveTestCreditCost(input: {
  isPaid?: boolean;
  explicitCreditCost?: number | null;
  questionCount: number;
  difficulty?: TestDifficulty;
}): number {
  if (!input.isPaid) return 0;
  if (
    typeof input.explicitCreditCost === 'number' &&
    Number.isFinite(input.explicitCreditCost) &&
    input.explicitCreditCost > 0
  ) {
    return Math.max(1, Math.round(input.explicitCreditCost));
  }
  return calculatePracticeTestCreditCost(
    input.questionCount,
    normalizeTestDifficulty(input.difficulty),
  );
}
