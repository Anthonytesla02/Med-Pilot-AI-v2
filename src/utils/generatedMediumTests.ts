import type { AdminPracticeTest } from '../types/medpilot';
import {
  MEDIUM_TEST_1_ID,
  MEDIUM_TEST_1_SOURCE,
  MEDIUM_TEST_2_ID,
  MEDIUM_TEST_2_SOURCE,
  createGeneratedMediumTest1,
  createGeneratedMediumTest2,
} from './generatedMediumTestsPart1.ts';
import {
  MEDIUM_TEST_3_ID,
  MEDIUM_TEST_3_SOURCE,
  MEDIUM_TEST_4_ID,
  MEDIUM_TEST_4_SOURCE,
  createGeneratedMediumTest3,
  createGeneratedMediumTest4,
} from './generatedMediumTestsPart2.ts';
import {
  MEDIUM_TEST_5_ID,
  MEDIUM_TEST_5_SOURCE,
  createGeneratedMediumTest5,
} from './generatedMediumTestsPart3.ts';

export {
  MEDIUM_TEST_1_ID,
  MEDIUM_TEST_1_SOURCE,
  MEDIUM_TEST_2_ID,
  MEDIUM_TEST_2_SOURCE,
  MEDIUM_TEST_3_ID,
  MEDIUM_TEST_3_SOURCE,
  MEDIUM_TEST_4_ID,
  MEDIUM_TEST_4_SOURCE,
  MEDIUM_TEST_5_ID,
  MEDIUM_TEST_5_SOURCE,
  createGeneratedMediumTest1,
  createGeneratedMediumTest2,
  createGeneratedMediumTest3,
  createGeneratedMediumTest4,
  createGeneratedMediumTest5,
};

export function createAllGeneratedMediumUntimedTests(): AdminPracticeTest[] {
  return [
    createGeneratedMediumTest1(),
    createGeneratedMediumTest2(),
    createGeneratedMediumTest3(),
    createGeneratedMediumTest4(),
    createGeneratedMediumTest5(),
  ];
}
