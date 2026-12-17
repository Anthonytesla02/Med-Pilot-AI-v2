import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildModuleCoverageSummary,
  collectAvoidDataFromHistory,
  extractCurriculumStorageRecords,
  formatLessonsForAiPrompt,
  sanitizeFirestoreId,
  selectNonRepetitiveLessonsForTest,
  splitContentIntoSafeChunks,
  type CurriculumLessonRecord,
} from './moduleQuestionSampler.ts';
import type { AdminLearningModule } from '../types/medpilot';

function makeMockModule(idx: number, lessonCount: number): AdminLearningModule {
  return {
    id: `seed-mod-${idx}`,
    title: `Module ${idx}: Clinical Pharmacy`,
    description: `Overview of module ${idx}`,
    sortOrder: idx,
    isPublished: true,
    difficulty: 'medium',
    isPaid: true,
    creditCost: 12,
    sourceFileName: `Course_${idx}.md`,
    topicCount: 1,
    subtopicCount: lessonCount,
    quizQuestionCount: 5,
    topics: [
      {
        id: `topic-${idx}`,
        title: `Topic ${idx}`,
        subtopics: Array.from({ length: lessonCount }, (_, sIdx) => ({
          id: `sub-${idx}-${sIdx + 1}`,
          title: `Lesson ${idx}.${sIdx + 1}`,
          content: `Clinical content for module ${idx}, lesson ${sIdx + 1} covering Ghana STG dosing.`,
          completed: false,
        })),
      },
    ],
    quizQuestions: [],
  };
}

describe('moduleQuestionSampler', () => {
  it('sanitizes arbitrary IDs to Firestore-safe alphanumeric/underscore/hyphen characters', () => {
    assert.equal(sanitizeFirestoreId('seed-course-02/test:1!'), 'seed-course-02-test-1');
    assert.ok(sanitizeFirestoreId('x'.repeat(300)).length <= 128);
    assert.match(sanitizeFirestoreId('   $$$   ', 'fallback'), /^fallback-/);
  });

  it('splits oversized lesson text below Firestore chunk size limit cleanly', () => {
    const longText = Array.from({ length: 120 }, (_, i) => `Paragraph ${i + 1}: ` + 'word '.repeat(60)).join('\n\n');
    const chunks = splitContentIntoSafeChunks(longText, 5000);
    assert.ok(chunks.length > 1);
    for (const c of chunks) {
      assert.ok(c.length <= 5000);
      assert.ok(c.length > 0);
    }
  });

  it('extracts valid normalized module and lesson records with unique IDs', () => {
    const mods = [makeMockModule(1, 3), makeMockModule(2, 2)];
    const { moduleDocs, lessonDocs } = extractCurriculumStorageRecords(mods, 'owner-uid-123');

    assert.equal(moduleDocs.length, 2);
    assert.equal(lessonDocs.length, 5);
    assert.equal(moduleDocs[0].ownerUid, 'owner-uid-123');
    assert.equal(lessonDocs[0].moduleId, 'seed-mod-1');
    assert.equal(lessonDocs[0].partIndex, 1);
    assert.ok(new Set(lessonDocs.map((l) => l.id)).size === 5);
  });

  it('prioritizes unused lessons and diversifies across modules before repeating', () => {
    const mods = [makeMockModule(1, 4), makeMockModule(2, 4), makeMockModule(3, 4)];
    const { lessonDocs } = extractCurriculumStorageRecords(mods, 'admin-1');

    // Mark 6 lessons (2 per module) as already tested
    const usedIds = [
      lessonDocs[0].id,
      lessonDocs[1].id,
      lessonDocs[4].id,
      lessonDocs[5].id,
      lessonDocs[8].id,
      lessonDocs[9].id,
    ];

    const pick1 = selectNonRepetitiveLessonsForTest({
      lessons: lessonDocs,
      questionCount: 6,
      previouslyUsedLessonIds: usedIds,
      randomFn: () => 0.42,
    });

    assert.equal(pick1.recycledUsedLessons, false);
    assert.equal(pick1.unusedCountInPool, 6);
    assert.equal(pick1.selectedModuleIds.length, 3);
    for (const lesson of pick1.selectedLessons) {
      assert.equal(usedIds.includes(lesson.id), false);
    }

    // When 11 of 12 are already used and 6 questions are requested, selects the remaining unused first, then fills
    const almostAllUsed = lessonDocs.slice(0, 11).map((l) => l.id);
    const pick2 = selectNonRepetitiveLessonsForTest({
      lessons: lessonDocs,
      questionCount: 6,
      previouslyUsedLessonIds: almostAllUsed,
      randomFn: () => 0.15,
    });

    assert.equal(pick2.recycledUsedLessons, true);
    assert.equal(pick2.selectedLessons[0].id, lessonDocs[11].id);
    assert.ok(pick2.selectedLessons.length >= 6);
  });

  it('collects avoid stems/titles and computes coverage stats accurately', () => {
    const lessons: CurriculumLessonRecord[] = [
      {
        id: 'l1',
        moduleId: 'm1',
        moduleTitle: 'Course 1',
        sourceFileName: 'c1.md',
        topicId: 't1',
        topicTitle: 'Topic 1',
        subtopicId: 's1',
        subtopicTitle: 'Sub 1',
        content: 'Malaria treatment with artemether-lumefantrine in Ghana STG.',
        contentChars: 61,
        orderIndex: 0,
        partIndex: 1,
        ownerUid: 'u1',
      },
      {
        id: 'l2',
        moduleId: 'm2',
        moduleTitle: 'Course 2',
        sourceFileName: 'c2.md',
        topicId: 't2',
        topicTitle: 'Topic 2',
        subtopicId: 's2',
        subtopicTitle: 'Sub 2',
        content: 'Bronchial asthma step-up therapy with budesonide.',
        contentChars: 51,
        orderIndex: 0,
        partIndex: 1,
        ownerUid: 'u1',
      },
    ];

    const history = [
      {
        runId: 'run-1',
        testId: 'test-1',
        title: 'Mixed Mock 1',
        difficulty: 'medium' as const,
        questionCount: 5,
        sampledModuleIds: ['m1'],
        sampledLessonIds: ['l1'],
        questionStems: ['What is first-line uncomplicated malaria therapy?'],
      },
    ];

    const avoid = collectAvoidDataFromHistory(history);
    assert.deepEqual(avoid.usedLessonIds, ['l1']);
    assert.deepEqual(avoid.avoidTitles, ['Mixed Mock 1']);
    assert.equal(avoid.avoidQuestionStems.length, 1);

    const stats = buildModuleCoverageSummary(2, lessons, history);
    assert.equal(stats.totalModules, 2);
    assert.equal(stats.totalLessons, 2);
    assert.equal(stats.testedLessonsCount, 1);
    assert.equal(stats.unusedLessonsCount, 1);
    assert.equal(stats.totalGeneratedTests, 1);

    const promptText = formatLessonsForAiPrompt(lessons);
    assert.match(promptText, /LessonID: l1/);
    assert.match(promptText, /artemether-lumefantrine/);
  });
});
