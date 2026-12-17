import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const rulesSource = readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');
const blueprint = JSON.parse(
  readFileSync(new URL('./firebase-blueprint.json', import.meta.url), 'utf8'),
) as {
  entities: Record<string, { properties: Record<string, unknown>; required?: string[] }>;
  firestore: Record<string, { schema: { $ref: string } | string }>;
};

describe('Firestore Security Rules & Blueprint Invariants (Dirty Dozen Verification)', () => {
  it('enforces rules_version = 2 and global default-deny catch-all first', () => {
    assert.match(rulesSource, /^rules_version = '2';/m);
    const catchAllIdx = rulesSource.indexOf('match /{document=**}');
    const adminsIdx = rulesSource.indexOf('match /admins/{uid}');
    assert.ok(catchAllIdx !== -1, 'Global catch-all rule missing');
    assert.ok(catchAllIdx < adminsIdx, 'Global catch-all must appear first');
    assert.match(rulesSource, /match \/\{document=\*\*\}[\s\S]*?allow read, write: if false;/);
  });

  it('requires verified email for admin access and blocks email spoofing', () => {
    assert.match(
      rulesSource,
      /function isVerifiedUser\(\)\s*\{\s*return isSignedIn\(\) && request\.auth\.token\.email_verified == true;\s*\}/,
    );
    assert.match(
      rulesSource,
      /function isAdmin\(\)\s*\{[\s\S]*?isVerifiedUser\(\)[\s\S]*?request\.auth\.token\.email == 'anthonyteslajnr@gmail\.com'/,
    );
  });

  it('isolates PII (/admins) and blocks blanket list reads for non-admins', () => {
    assert.doesNotMatch(rulesSource, /allow\s+(read|list|get)\s*:\s*if\s+isSignedIn\(\)\s*;/);
    for (const col of [
      '/admins/{uid}',
      '/curriculum_modules/{moduleId}',
      '/curriculum_lessons/{lessonId}',
      '/curriculum_meta/{metaId}',
      '/module_test_history/{runId}',
    ]) {
      assert.ok(rulesSource.includes(`match ${col}`), `Missing rule block for ${col}`);
    }
  });

  it('guards every collection declared in firebase-blueprint.json', () => {
    for (const firestorePath of Object.keys(blueprint.firestore)) {
      assert.ok(
        rulesSource.includes(`match ${firestorePath}`),
        `Blueprint collection ${firestorePath} is missing from firestore.rules`,
      );
    }
  });

  it('enforces Eight Pillars ID regex, strict keys, string bounds, timestamps, and parent module link', () => {
    assert.match(
      rulesSource,
      /function isValidId\(id\)\s*\{\s*return id is string && id\.size\(\) >= 1 && id\.size\(\) <= 128 && id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\);\s*\}/,
    );
    assert.match(rulesSource, /isValidStringList\(data\.sampledLessonIds, 100\)/);
    assert.match(rulesSource, /data\.content is string && data\.content\.size\(\) >= 1 && data\.content\.size\(\) <= 32000/);
    assert.match(rulesSource, /exists\(\/databases\/\$\(database\)\/documents\/curriculum_modules\/\$\(incoming\(\)\.moduleId\)\)/);
    assert.match(rulesSource, /incoming\(\)\.createdAt == request\.time/);
    assert.match(rulesSource, /incoming\(\)\.updatedAt == request\.time/);
    assert.match(rulesSource, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
    assert.match(rulesSource, /incoming\(\)\.ownerUid == existing\(\)\.ownerUid/);
    assert.match(rulesSource, /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(/);
  });

  it('validates Dirty Dozen payload constraints at static schema level', () => {
    const moduleRequired = blueprint.entities.CurriculumModule.required ?? [];
    assert.ok(moduleRequired.includes('ownerUid'));
    assert.ok(moduleRequired.includes('createdAt'));
    assert.ok(moduleRequired.includes('updatedAt'));

    const lessonRequired = blueprint.entities.CurriculumLesson.required ?? [];
    assert.ok(lessonRequired.includes('moduleId'));
    assert.ok(lessonRequired.includes('contentChars'));

    // Ensure every update rule begins with isVerifiedUser + isValidId + isValid[Entity]
    assert.match(
      rulesSource,
      /match \/curriculum_modules\/\{moduleId\}[\s\S]*?allow update: if isVerifiedUser\(\) &&\s*isValidId\(moduleId\) &&\s*isValidCurriculumModule\(incoming\(\)\)/,
    );
    assert.match(
      rulesSource,
      /match \/curriculum_lessons\/\{lessonId\}[\s\S]*?allow update: if isVerifiedUser\(\) &&\s*isValidId\(lessonId\) &&\s*isValidCurriculumLesson\(incoming\(\)\)/,
    );
    assert.match(
      rulesSource,
      /match \/module_test_history\/\{runId\}[\s\S]*?allow update: if isVerifiedUser\(\) &&\s*isValidId\(runId\) &&\s*isValidModuleTestHistoryRun\(incoming\(\)\)/,
    );
  });
});
