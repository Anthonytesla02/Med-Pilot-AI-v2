import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateModuleQuizSummary,
  computeTopicProgressFromTopics,
  flattenModuleSubtopics,
  getModuleTopicDisplayCounts,
  normalizeModuleDetail,
  normalizeModuleQuizQuestions,
  normalizeModuleSummary,
} from './learningNormalizer';

test('normalizeModuleSummary preserves explicit topic counts and falls back cleanly', () => {
  const withTopics = normalizeModuleSummary({
    id: 'mod-1',
    title: 'Malaria Management',
    description: 'Ghana STG malaria protocols',
    topicCount: 4,
    completedTopics: 3,
    subtopicCount: 12,
    completedSubtopics: 9,
    completionPercent: 75,
    quizQuestionCount: 10,
  });

  assert.equal(withTopics.title, 'Malaria Management');
  assert.deepEqual(getModuleTopicDisplayCounts(withTopics), {
    completedTopics: 3,
    totalTopics: 4,
  });
  assert.equal(withTopics.completionPercent, 75);

  const withoutTopics = normalizeModuleSummary({
    id: 'mod-2',
    title: 'Hypertension',
    description: 'Blood pressure treatment',
    subtopic_count: 8,
    completed_subtopics: 4,
  });
  assert.equal(withoutTopics.completionPercent, 50);
  assert.deepEqual(getModuleTopicDisplayCounts(withoutTopics), {
    completedTopics: 4,
    totalTopics: 8,
  });
});

test('normalizeModuleDetail computes topic completion from completed subtopics', () => {
  const detail = normalizeModuleDetail({
    module: { id: 'mod-1', title: 'Antimicrobial Stewardship', description: 'STG dosing' },
    topics: [
      {
        id: 't-1',
        title: 'Upper Respiratory Infections',
        subtopics: [
          { id: 's-1', title: 'Pharyngitis', content: 'Lesson 1', completed: true },
          { id: 's-2', title: 'Sinusitis', content: 'Lesson 2', completed: true },
        ],
      },
      {
        id: 't-2',
        title: 'Lower Respiratory Infections',
        subtopics: [
          { id: 's-3', title: 'CAP', content: 'Lesson 3', completed: true },
          { id: 's-4', title: 'Bronchitis', content: 'Lesson 4', completed: false },
        ],
      },
    ],
  });

  assert.equal(detail.progress.completedTopics, 1);
  assert.equal(detail.progress.topicCount, 2);
  assert.equal(detail.progress.completedSubtopics, 3);
  assert.equal(detail.progress.subtopicCount, 4);
  assert.equal(detail.progress.completionPercent, 75);

  const updatedTopics = detail.topics.map((topic) => ({
    ...topic,
    subtopics: topic.subtopics.map((s) => (s.id === 's-4' ? { ...s, completed: true } : s)),
  }));
  const recomputed = computeTopicProgressFromTopics(updatedTopics);
  assert.equal(recomputed.completedTopics, 2);
  assert.equal(recomputed.completionPercent, 100);
});

test('flattenModuleSubtopics orders all subtopics sequentially with progress indices', () => {
  const flat = flattenModuleSubtopics([
    {
      id: 't-1',
      title: 'Topic A',
      subtopics: [
        { id: 's-1', title: 'Sub 1', content: 'A1', completed: false },
        { id: 's-2', title: 'Sub 2', content: 'A2', completed: true },
      ],
    },
    {
      id: 't-2',
      title: 'Topic B',
      subtopics: [{ id: 's-3', title: 'Sub 3', content: 'B1', completed: false }],
    },
  ]);

  assert.equal(flat.length, 3);
  assert.equal(flat[0].index, 0);
  assert.equal(flat[0].total, 3);
  assert.equal(flat[2].topicTitle, 'Topic B');
  assert.equal(flat[2].subtopic.id, 's-3');
});

test('normalizeModuleQuizQuestions handles optional answer keys and explanations', () => {
  const questions = normalizeModuleQuizQuestions([
    {
      id: 'q1',
      question: 'First-line ACT for uncomplicated malaria in Ghana?',
      options: ['Chloroquine', 'Artemether-Lumefantrine', 'Quinine', 'Doxycycline'],
      correct_index: 1,
      explanation: 'Ghana STG recommends Artemether-Lumefantrine.',
    },
    {
      id: 'q2',
      question: 'Pediatric ORS osmolarity?',
      options: ['245 mOsm/L', '311 mOsm/L'],
      correctAnswer: '245 mOsm/L',
    },
    {
      id: 'q3',
      question: 'Hidden key question',
      options: ['A', 'B'],
    },
  ]);

  assert.equal(questions[0].correctIndex, 1);
  assert.equal(questions[0].explanation, 'Ghana STG recommends Artemether-Lumefantrine.');
  assert.equal(questions[1].correctIndex, 0);
  assert.equal(questions[2].correctIndex, undefined);
});

test('calculateModuleQuizSummary enforces 70% pass threshold', () => {
  assert.deepEqual(calculateModuleQuizSummary(10, 7), {
    correctCount: 7,
    totalQuestions: 10,
    percentage: 70,
    passed: true,
  });

  assert.deepEqual(calculateModuleQuizSummary(10, 6), {
    correctCount: 6,
    totalQuestions: 10,
    percentage: 60,
    passed: false,
  });

  // 9/13 = 69.23% -> 69% -> Fail
  assert.deepEqual(calculateModuleQuizSummary(13, 9), {
    correctCount: 9,
    totalQuestions: 13,
    percentage: 69,
    passed: false,
  });

  assert.deepEqual(calculateModuleQuizSummary(0, 0), {
    correctCount: 0,
    totalQuestions: 0,
    percentage: 0,
    passed: false,
  });
});

import { normalizeAdminModule, normalizeAdminModulesList } from './learningNormalizer';

test('normalizeAdminModulesList normalizes snake_case and camelCase admin module payloads', () => {
  const list = normalizeAdminModulesList({
    modules: [
      {
        id: 'mod-uuid-1',
        title: 'Module 1: Pharmaceutical Care',
        description: 'Ghana Pharmacy Council practice standards.',
        source_file_name: 'module-1.md',
        sort_order: 1,
        is_published: false,
        topic_count: 5,
        subtopic_count: 13,
        quiz_question_count: 6,
        topics: [
          {
            id: 't-1',
            title: 'Core Practice',
            subtopics: [{ id: 's-1', title: 'Lesson 1', content: '### Summary\n\nContent' }],
          },
        ],
      },
      {
        id: '',
        title: 'Ignored missing id',
      },
    ],
  });

  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'mod-uuid-1');
  assert.equal(list[0].sourceFileName, 'module-1.md');
  assert.equal(list[0].isPublished, false);
  assert.equal(list[0].topicCount, 5);
  assert.equal(list[0].subtopicCount, 13);
  assert.equal(list[0].quizQuestionCount, 6);
  assert.equal(list[0].topics[0].subtopics[0].content, '### Summary\n\nContent');

  const single = normalizeAdminModule({
    id: 'mod-2',
    title: 'Module 2',
    topics: [{ id: 't-a', title: 'Topic A', subtopics: [{ id: 's-a', title: 'Sub A', content: 'Body' }] }],
  });
  assert.equal(single.isPublished, true);
  assert.equal(single.topicCount, 1);
  assert.equal(single.subtopicCount, 1);
});
