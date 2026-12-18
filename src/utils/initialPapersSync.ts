import type { AdminPracticeTest } from '../types/medpilot';
import { createSeededA4PracticeTest } from './a4PharmacyTestSeed.ts';
import {
  createSeededCalc001PracticeTest,
  createSeededOtc2PracticeTest,
  createSeededQ2PracticeTest,
  createSeededR3PracticeTest,
  createSeededR4PracticeTest,
  createSeededR5PracticeTest,
} from './convertedPracticePapers.ts';
import {
  createSeededA6PracticeTest,
  createSeededFairfieldPracticeTest,
} from './seededPracticePapers.ts';
import { createGeneratedInfectiousMockTest } from './generatedMockInfectious.ts';
import { createGeneratedCardiometabolicMockTest } from './generatedMockCardiometabolic.ts';
import { createGeneratedAdvancedMasteryMockTest } from './generatedMockAdvancedMastery.ts';
import {
  createGeneratedMediumTest1,
  createGeneratedMediumTest2,
  createGeneratedMediumTest3,
  createGeneratedMediumTest4,
  createGeneratedMediumTest5,
} from './generatedMediumTests.ts';

export type InitialPaperKey =
  | 'a4'
  | 'fairfield'
  | 'a6'
  | 'q2'
  | 'r3'
  | 'r4'
  | 'r5'
  | 'otc2'
  | 'calc001'
  | 'infectiousMock'
  | 'cardiometabolicMock'
  | 'advancedMasteryMock'
  | 'mediumMockA'
  | 'mediumMockB'
  | 'mediumMockC'
  | 'mediumMockD'
  | 'mediumMockE';

export interface InitialPaperDescriptor {
  key: InitialPaperKey;
  shortLabel: string;
  seed: AdminPracticeTest;
}

const AUTO_SYNC_STORAGE_KEY = 'medpilot-initial-papers-auto-synced-v6';
const memoryAutoSyncFlags = new Map<string, boolean>();

function resolveSyncBucket(userId?: string | null): string {
  const clean = typeof userId === 'string' ? userId.trim() : '';
  return clean || 'default-admin';
}

export function clearAutoSyncedInitialPapersForTesting(): void {
  memoryAutoSyncFlags.clear();
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(AUTO_SYNC_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function hasAutoSyncedInitialPapers(userId?: string | null): boolean {
  const bucket = resolveSyncBucket(userId);
  if (memoryAutoSyncFlags.get(bucket)) return true;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(AUTO_SYNC_STORAGE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      return Boolean(parsed && typeof parsed === 'object' && parsed[bucket]);
    }
  } catch {
    // Ignore storage parse errors
  }
  return false;
}

export function markAutoSyncedInitialPapers(userId?: string | null): void {
  const bucket = resolveSyncBucket(userId);
  memoryAutoSyncFlags.set(bucket, true);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(AUTO_SYNC_STORAGE_KEY);
      const parsed =
        raw && typeof raw === 'string' ? (JSON.parse(raw) as Record<string, boolean>) : {};
      const next =
        parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          ? { ...parsed, [bucket]: true }
          : { [bucket]: true };
      window.localStorage.setItem(AUTO_SYNC_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage write errors
  }
}

export function getInitialPracticePaperSeeds(): InitialPaperDescriptor[] {
  return [
    {
      key: 'a4',
      shortLabel: 'A4 Paper (Free · 69 Qs)',
      seed: createSeededA4PracticeTest(),
    },
    {
      key: 'fairfield',
      shortLabel: 'Fairfield Mock 6 (Paid 5 cr · 60m)',
      seed: createSeededFairfieldPracticeTest(),
    },
    {
      key: 'a6',
      shortLabel: 'A6 Paper (Free · 94 Qs)',
      seed: createSeededA6PracticeTest(),
    },
    {
      key: 'q2',
      shortLabel: 'Q2 Ethics & Act 857 (Paid 5 cr · 50 Qs)',
      seed: createSeededQ2PracticeTest(),
    },
    {
      key: 'r3',
      shortLabel: 'R3 Customer Care & Inventory (Free · 50 Qs)',
      seed: createSeededR3PracticeTest(),
    },
    {
      key: 'r4',
      shortLabel: 'R4 Dispensing Calculations (Paid 7 cr · 58 Qs)',
      seed: createSeededR4PracticeTest(),
    },
    {
      key: 'r5',
      shortLabel: 'R5 Clinical Therapeutics (Paid 5 cr · 60 Qs)',
      seed: createSeededR5PracticeTest(),
    },
    {
      key: 'otc2',
      shortLabel: 'OTC 2 Practice & Law (Free · 48 Qs)',
      seed: createSeededOtc2PracticeTest(),
    },
    {
      key: 'calc001',
      shortLabel: 'Calculation 001 (Paid 7 cr · 43 Qs)',
      seed: createSeededCalc001PracticeTest(),
    },
    {
      key: 'infectiousMock',
      shortLabel: 'Comprehensive Licensure Mock I (Medium · Paid 5 cr · 56 Qs)',
      seed: createGeneratedInfectiousMockTest(),
    },
    {
      key: 'cardiometabolicMock',
      shortLabel: 'Comprehensive Licensure Mock II (Medium · Paid 6 cr · 64 Qs)',
      seed: createGeneratedCardiometabolicMockTest(),
    },
    {
      key: 'advancedMasteryMock',
      shortLabel: 'Comprehensive Licensure Mastery III (Hard · Paid 9 cr · 68 Qs)',
      seed: createGeneratedAdvancedMasteryMockTest(),
    },
    {
      key: 'mediumMockA',
      shortLabel: 'Practice Mock A — Cardiorenal (Medium · Untimed · 50 Qs)',
      seed: createGeneratedMediumTest1(),
    },
    {
      key: 'mediumMockB',
      shortLabel: 'Practice Mock B — Infectious & STG (Medium · Untimed · 50 Qs)',
      seed: createGeneratedMediumTest2(),
    },
    {
      key: 'mediumMockC',
      shortLabel: 'Practice Mock C — Endo/Resp/GI (Medium · Untimed · 50 Qs)',
      seed: createGeneratedMediumTest3(),
    },
    {
      key: 'mediumMockD',
      shortLabel: 'Practice Mock D — Paed/CNS/OTC (Medium · Untimed · 50 Qs)',
      seed: createGeneratedMediumTest4(),
    },
    {
      key: 'mediumMockE',
      shortLabel: 'Practice Mock E — Calc & Law (Medium · Untimed · 50 Qs)',
      seed: createGeneratedMediumTest5(),
    },
  ];
}

function normalizeComparableTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[–—-]+/g, ' ')
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchesInitialPaper(
  existing: Pick<AdminPracticeTest, 'id' | 'title' | 'sourceFileName'>,
  descriptor: InitialPaperDescriptor,
): boolean {
  const { key, seed } = descriptor;
  if (existing.id === seed.id) return true;

  const existingSource = (existing.sourceFileName || '').trim().toLowerCase();
  const seedSource = (seed.sourceFileName || '').trim().toLowerCase();
  if (existingSource && seedSource && existingSource === seedSource) {
    return true;
  }

  const normTitle = normalizeComparableTitle(existing.title || '');
  if (!normTitle) return false;

  if (key === 'a4') {
    return normTitle.includes('a4 pharmacy training');
  }
  if (key === 'fairfield') {
    return (
      normTitle.includes('fairfield college') ||
      normTitle.includes('mock paper 6 pharmacy practice')
    );
  }
  if (key === 'a6') {
    return normTitle.includes('a6 pharmacy practice');
  }
  if (key === 'q2') {
    return normTitle.includes('q2 pharmacy ethics') || normTitle.includes('pharmacy ethics act 857');
  }
  if (key === 'r3') {
    return normTitle.includes('r3 customer care') || normTitle.includes('customer care common conditions');
  }
  if (key === 'r4') {
    return normTitle.includes('r4 dispensing calculations') || normTitle.includes('dispensing calculations pediatrics');
  }
  if (key === 'r5') {
    return normTitle.includes('r5 clinical therapeutics') || normTitle.includes('clinical therapeutics dosing calculations');
  }
  if (key === 'otc2') {
    return normTitle.includes('otc 2 over the counter') || normTitle.includes('otc 2 questions');
  }
  if (key === 'calc001') {
    return normTitle.includes('calculation 001');
  }
  if (key === 'infectiousMock') {
    return (
      normTitle.includes('comprehensive pharmacy licensure mock exam i ') ||
      normTitle === 'comprehensive pharmacy licensure mock exam i clinical dispensing stg' ||
      normTitle.includes('ghana stg infectious diseases antimicrobial stewardship mock')
    );
  }
  if (key === 'cardiometabolicMock') {
    return (
      normTitle.includes('comprehensive pharmacy licensure mock exam ii') ||
      normTitle.includes('cardiometabolic endocrine chronic care therapeutics exam')
    );
  }
  if (key === 'mediumMockA') {
    return normTitle.includes('practice mock a') && normTitle.includes('cardiovascular');
  }
  if (key === 'mediumMockB') {
    return normTitle.includes('practice mock b') && normTitle.includes('infectious');
  }
  if (key === 'mediumMockC') {
    return normTitle.includes('practice mock c') && normTitle.includes('endocrine');
  }
  if (key === 'mediumMockD') {
    return normTitle.includes('practice mock d') && normTitle.includes('paediatric');
  }
  if (key === 'mediumMockE') {
    return normTitle.includes('practice mock e') && normTitle.includes('pharmaceutical calculations');
  }
  return (
    normTitle.includes('comprehensive pharmacy licensure mastery exam iii') ||
    normTitle.includes('advanced clinical pk calculations act 857 mastery exam')
  );
}

const LEGACY_TOPIC_TITLES: Readonly<Record<'infectiousMock' | 'cardiometabolicMock' | 'advancedMasteryMock', string>> = {
  infectiousMock: 'ghana stg infectious diseases antimicrobial stewardship mock',
  cardiometabolicMock: 'cardiometabolic endocrine chronic care therapeutics exam',
  advancedMasteryMock: 'advanced clinical pk calculations act 857 mastery exam',
};

export function findOutdatedComprehensivePapers<
  T extends Pick<AdminPracticeTest, 'id' | 'title' | 'sourceFileName'>,
>(existingTests: ReadonlyArray<T>): Array<{ existing: T; descriptor: InitialPaperDescriptor }> {
  const comprehensiveKeys = new Set<InitialPaperKey>([
    'infectiousMock',
    'cardiometabolicMock',
    'advancedMasteryMock',
  ]);
  const descriptors = getInitialPracticePaperSeeds().filter((d) =>
    comprehensiveKeys.has(d.key),
  );
  const outdated: Array<{ existing: T; descriptor: InitialPaperDescriptor }> = [];

  for (const descriptor of descriptors) {
    const match = existingTests.find((existing) => matchesInitialPaper(existing, descriptor));
    if (!match) continue;
    const normExisting = normalizeComparableTitle(match.title || '');
    const normTarget = normalizeComparableTitle(descriptor.seed.title);
    const legacyTitle =
      LEGACY_TOPIC_TITLES[descriptor.key as keyof typeof LEGACY_TOPIC_TITLES];
    if (normExisting === legacyTitle || normExisting !== normTarget) {
      outdated.push({ existing: match, descriptor });
    }
  }
  return outdated;
}

export function findMissingInitialPapers(
  existingTests: Array<Pick<AdminPracticeTest, 'id' | 'title' | 'sourceFileName'>>,
): InitialPaperDescriptor[] {
  return getInitialPracticePaperSeeds().filter(
    (descriptor) => !existingTests.some((existing) => matchesInitialPaper(existing, descriptor)),
  );
}
