import type { TestDifficulty } from '../types/medpilot';
import { normalizeTestDifficulty } from './testPricing.ts';

export const MODULE_DIFFICULTY_OPTIONS: ReadonlyArray<{
  value: TestDifficulty;
  label: string;
  description: string;
}> = [
  { value: 'easy', label: 'Easy', description: 'Introductory concepts & foundational pharmacy review' },
  { value: 'medium', label: 'Medium', description: 'Core Ghana STG clinical pathways & structured lessons' },
  { value: 'hard', label: 'Hard', description: 'Comprehensive multi-topic course, case studies & triage mastery' },
];

/**
 * Computes a one-time credit unlock price for a learning module based on lesson scope
 * (subtopics + topics + quiz depth) and difficulty.
 * Designed so multi-module flagship courses (e.g. ~80-95 lessons, Hard) price around 25 credits,
 * while shorter single-topic modules price around 5-12 credits.
 */
export function calculateModuleCreditCost(input: {
  topicCount?: number;
  subtopicCount?: number;
  quizQuestionCount?: number;
  difficulty?: TestDifficulty;
}): number {
  const safeTopics = Math.max(1, Math.round(Number.isFinite(input.topicCount) ? Number(input.topicCount) : 1));
  const safeSubtopics = Math.max(
    safeTopics,
    Math.round(Number.isFinite(input.subtopicCount) ? Number(input.subtopicCount) : safeTopics),
  );
  const safeQuiz = Math.max(
    0,
    Math.round(Number.isFinite(input.quizQuestionCount) ? Number(input.quizQuestionCount) : 0),
  );
  const difficulty = normalizeTestDifficulty(input.difficulty);

  const lessonUnits = Math.max(1, Math.ceil(safeSubtopics / 10));
  const quizBonus = safeQuiz >= 12 ? 1 : 0;

  if (difficulty === 'easy') {
    return Math.max(4, Math.min(20, 3 + lessonUnits + quizBonus));
  }
  if (difficulty === 'medium') {
    return Math.max(8, Math.min(30, 5 + lessonUnits * 2 + quizBonus));
  }
  // hard
  return Math.max(12, Math.min(50, 6 + lessonUnits * 2 + quizBonus));
}

export function resolveEffectiveModuleCreditCost(input: {
  isPaid?: boolean;
  explicitCreditCost?: number | null;
  topicCount?: number;
  subtopicCount?: number;
  quizQuestionCount?: number;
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
  return calculateModuleCreditCost({
    topicCount: input.topicCount,
    subtopicCount: input.subtopicCount,
    quizQuestionCount: input.quizQuestionCount,
    difficulty: input.difficulty,
  });
}
