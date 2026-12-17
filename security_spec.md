# Firestore Security Specification (`security_spec.md`)

## Phase 0: Data Invariants
1. **Zero-Trust Default Deny**: Every collection path outside explicitly hardened rules is denied for all reads and writes.
2. **Verified Admin Boundary**: Only Firebase-authenticated users with `request.auth.token.email_verified == true` AND either the bootstrapped owner email (`anthonyteslajnr@gmail.com`) or an existing `/admins/{request.auth.uid}` document may read or write curriculum collections, metadata sentinels, or generation run logs.
3. **No Self-Assigned Admin Escalation**: Regular authenticated users cannot create, update, or delete `/admins/{uid}` documents or inspect admin emails (PII isolation).
4. **Parent Module Integrity**: Every `/curriculum_lessons/{lessonId}` document MUST reference an existing parent `/curriculum_modules/{moduleId}` (`exists(...)` or atomic batch `existsAfter(...)`) and pass `isValidId(moduleId)` + `isValidCurriculumLesson(incoming())`.
5. **Identity & Temporal Integrity**: Every write requires `incoming().ownerUid == request.auth.uid` on create, immutable `ownerUid` and `createdAt` on update, `createdAt == request.time` on create, and `updatedAt == request.time` on update.
6. **Strict Schema & Size Guards (Denial-of-Wallet Prevention)**: Every string, ID, and array field enforces strict `hasAll`/`hasOnly` keys and `.size()` upper bounds (including `content <= 32000` bytes/chars, array length caps `<= 100`, and regex ID validation `^[a-zA-Z0-9_\-]+$`).
7. **Action-Based Updates**: Every update rule begins with `isValid[Entity](incoming())` and uses `incoming().diff(existing()).affectedKeys().hasOnly(...)` with explicit immutable field locks.

## The "Dirty Dozen" Adversarial Payloads
Each payload below MUST return `PERMISSION_DENIED` (verified in `firestore.rules.test.ts`):
1. **Unauthenticated Module Write**: Anonymous client writes to `/curriculum_modules/mod_1`.
2. **Unverified Admin Email Spoof**: User token has `email: "anthonyteslajnr@gmail.com"` with `email_verified: false`.
3. **Self-Assigned Admin Escalation**: Non-admin signed-in user creates `/admins/{theirUid}`.
4. **PII Read Leak on `/admins`**: Non-admin signed-in user attempts `get` or `list` on `/admins/{uid}`.
5. **Blanket List Scraping**: Non-admin authenticated user attempts `list` on `/curriculum_lessons` or `/module_test_history`.
6. **Shadow Field Injection on Create**: Admin creates a module with an extra undeclared ghost field (`isVerified: true`).
7. **Shadow Field Injection on Update**: Admin updates a module with an extra undeclared ghost field (`extraFlag: 1`).
8. **ID Poisoning Attack**: Client creates `/curriculum_modules/` with a 300-character or `$`/space-containing document ID (`invalid doc id!`).
9. **Orphaned Lesson Creation**: Admin creates `/curriculum_lessons/lesson_orphan` pointing to non-existent `moduleId: "does_not_exist"`.
10. **OwnerUid / CreatedAt Spoofing or Mutation**: Admin attempts to mutate immutable `createdAt` or `ownerUid` during an update, or forge a client timestamp instead of `request.time`.
11. **Unbounded Array Exhaustion**: Admin creates `/module_test_history/run_big` with `sampledLessonIds` > 100 items or non-string first element (`[123]`).
12. **Resource Exhaustion / Value Poisoning**: Admin writes a lesson with `content` > 32,000 characters or invalid `difficulty: "impossible"`.
