import type { AdminPracticeTest, AdminPracticeTestQuestion } from '../types/medpilot';

export interface MediumTestQuestionSpec {
  q: string;
  /** Correct option is always listed first in spec [0], followed by 3 plausible distractors; deterministic rotation balances A/B/C/D */
  o: [string, string, string, string];
  e: string;
}

export function buildMediumUntimedPracticeTest(input: {
  id: string;
  sourceFileName: string;
  title: string;
  description: string;
  specs: ReadonlyArray<MediumTestQuestionSpec>;
  rotationOffset: number;
}): AdminPracticeTest {
  const questions: AdminPracticeTestQuestion[] = input.specs.map((spec, idx) => {
    const targetCorrectIndex = (idx + input.rotationOffset) % 4;
    const rotatedOptions = [
      spec.o[(4 - targetCorrectIndex) % 4],
      spec.o[(5 - targetCorrectIndex) % 4],
      spec.o[(6 - targetCorrectIndex) % 4],
      spec.o[(7 - targetCorrectIndex) % 4],
    ];
    return {
      id: `${input.id}-q-${idx + 1}`,
      questionNumber: idx + 1,
      question: spec.q.trim(),
      options: rotatedOptions.map((opt) => opt.trim()),
      correctIndex: targetCorrectIndex,
      explanation: spec.e.trim(),
    };
  });

  const nowIso = '2026-12-03T00:00:00.000Z';
  return {
    id: input.id,
    title: input.title,
    description: input.description,
    sourceFileName: input.sourceFileName,
    difficulty: 'medium',
    isPaid: false,
    creditCost: 0,
    isTimed: false,
    timeLimitMinutes: null,
    isPublished: true,
    questionCount: questions.length,
    createdAt: nowIso,
    updatedAt: nowIso,
    isSeeded: true,
    questions,
  };
}
