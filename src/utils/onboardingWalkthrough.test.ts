import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WALKTHROUGH_TASK_ORDER,
  areAllTasksCompleted,
  createDefaultWalkthroughState,
  doesPendingSignupMatchUser,
  getTaskCompletionCount,
  getWalkthroughProgressPercent,
  goToWalkthroughStep,
  hasZeroPriorActivity,
  isRecentSignupTimestamp,
  parsePendingSignupMarker,
  parseStoredWalkthroughState,
  resetWalkthroughForReplay,
  resolveActiveTourTarget,
  resolveInitialOnboardingDecision,
  transitionWalkthrough,
} from './onboardingWalkthrough';

test('complete linear walkthrough progresses through all 4 tasks to graduation', () => {
  let state = createDefaultWalkthroughState('active', '2026-01-01T00:00:00.000Z');
  assert.equal(state.currentStep, 'welcome');
  assert.equal(getTaskCompletionCount(state), 0);
  assert.equal(getWalkthroughProgressPercent(state), 0);

  state = transitionWalkthrough(state, 'start_tour', '2026-01-01T00:00:05.000Z');
  assert.equal(state.currentStep, 'send_chat');

  state = transitionWalkthrough(state, 'chat_sent', '2026-01-01T00:01:00.000Z');
  assert.equal(state.completedTasks.send_chat, true);
  assert.equal(state.lastCompletedTask, 'send_chat');
  assert.equal(state.currentStep, 'explore_tests');
  assert.equal(getWalkthroughProgressPercent(state), 25);

  state = transitionWalkthrough(state, 'tests_explored', '2026-01-01T00:02:00.000Z');
  assert.equal(state.completedTasks.explore_tests, true);
  assert.equal(state.currentStep, 'generate_case');
  assert.equal(getWalkthroughProgressPercent(state), 50);

  state = transitionWalkthrough(state, 'case_generated', '2026-01-01T00:03:00.000Z');
  assert.equal(state.completedTasks.generate_case, true);
  assert.equal(state.currentStep, 'solve_case');
  assert.equal(getWalkthroughProgressPercent(state), 75);

  state = transitionWalkthrough(state, 'case_graded', '2026-01-01T00:04:00.000Z');
  assert.equal(state.completedTasks.solve_case, true);
  assert.equal(areAllTasksCompleted(state.completedTasks), true);
  assert.equal(state.currentStep, 'complete');
  assert.equal(getWalkthroughProgressPercent(state), 100);

  state = transitionWalkthrough(state, 'finish_tour', '2026-01-01T00:05:00.000Z');
  assert.equal(state.status, 'completed');
  assert.equal(state.completedAt, '2026-01-01T00:04:00.000Z');
});

test('out-of-order task completion records progress and wraps cleanly to remaining steps', () => {
  let state = createDefaultWalkthroughState('active');
  state = transitionWalkthrough(state, 'start_tour');
  assert.equal(state.currentStep, 'send_chat');

  // Learner generates a case first while guide is still pointing at send_chat
  state = transitionWalkthrough(state, 'case_generated');
  assert.equal(state.completedTasks.generate_case, true);
  assert.equal(state.currentStep, 'send_chat');

  // Now completes send_chat -> skips generate_case? No, next is explore_tests
  state = transitionWalkthrough(state, 'chat_sent');
  assert.equal(state.currentStep, 'explore_tests');

  // Completes explore_tests -> jumps right over already-done generate_case to solve_case
  state = transitionWalkthrough(state, 'tests_explored');
  assert.equal(state.currentStep, 'solve_case');

  state = transitionWalkthrough(state, 'case_graded');
  assert.equal(state.currentStep, 'complete');
  assert.equal(getTaskCompletionCount(state), WALKTHROUGH_TASK_ORDER.length);
});

test('skip_tour, replay, and manual step jumping behave predictably', () => {
  let state = createDefaultWalkthroughState('active');
  state = transitionWalkthrough(state, 'start_tour');
  state = goToWalkthroughStep(state, 'generate_case');
  assert.equal(state.currentStep, 'generate_case');

  state = transitionWalkthrough(state, 'skip_tour');
  assert.equal(state.status, 'skipped');

  // Subsequent events while skipped do not resurrect walkthrough
  const unchanged = transitionWalkthrough(state, 'chat_sent');
  assert.equal(unchanged.status, 'skipped');
  assert.equal(unchanged.completedTasks.send_chat, false);

  // Replay resets everything cleanly
  const replayed = resetWalkthroughForReplay('2026-01-02T10:00:00.000Z');
  assert.equal(replayed.status, 'active');
  assert.equal(replayed.currentStep, 'welcome');
  assert.equal(getTaskCompletionCount(replayed), 0);
});

test('resolveActiveTourTarget highlights on-route element or off-route nav item', () => {
  let state = createDefaultWalkthroughState('active');
  assert.equal(resolveActiveTourTarget(state, '/chat'), null);

  state = transitionWalkthrough(state, 'start_tour'); // currentStep = 'send_chat'
  assert.equal(resolveActiveTourTarget(state, '/chat'), 'chat-composer');
  assert.equal(resolveActiveTourTarget(state, '/cases'), 'nav-chat');

  state = goToWalkthroughStep(state, 'explore_tests');
  assert.equal(resolveActiveTourTarget(state, '/chat'), 'nav-modules');
  assert.equal(resolveActiveTourTarget(state, '/modules'), 'modules-hub');

  state = goToWalkthroughStep(state, 'generate_case');
  assert.equal(resolveActiveTourTarget(state, '/cases'), 'case-generator');
  assert.equal(resolveActiveTourTarget(state, '/modules'), 'nav-cases');
  assert.equal(resolveActiveTourTarget(state, '/tests'), 'nav-cases');

  state = goToWalkthroughStep(state, 'solve_case');
  assert.equal(resolveActiveTourTarget(state, '/cases'), 'case-solver');
});

test('resolveInitialOnboardingDecision distinguishes new signups, email confirmations, and returning users', () => {
  const now = Date.parse('2026-06-01T12:00:00.000Z');
  const learnerProfile = {
    id: 'user-1',
    email: 'Ama@Example.com',
    isAdmin: false,
    createdAt: '2026-05-01T12:00:00.000Z',
  };

  // Pending signup matching user email triggers immediate start
  const pendingDecision = resolveInitialOnboardingDecision({
    profile: learnerProfile,
    storedState: null,
    pendingSignup: { email: 'ama@example.com', createdAt: '2026-06-01T11:55:00.000Z' },
    analyticsLoaded: false,
    nowMs: now,
  });
  assert.equal(pendingDecision.action, 'start');
  assert.equal(pendingDecision.consumePending, true);

  // Email-verified hash flag triggers immediate start even if email differs or omitted
  const hashDecision = resolveInitialOnboardingDecision({
    profile: learnerProfile,
    storedState: null,
    pendingSignup: { confirmedViaHash: true, createdAt: '2026-06-01T11:58:00.000Z' },
    analyticsLoaded: false,
    nowMs: now,
  });
  assert.equal(hashDecision.action, 'start');

  // Recent brand-new createdAt + zero prior activity triggers start cross-device
  const recentDecision = resolveInitialOnboardingDecision({
    profile: { ...learnerProfile, createdAt: '2026-06-01T11:50:00.000Z' },
    storedState: null,
    pendingSignup: null,
    analytics: { chat: { conversations: 0 }, cases: { generated: 0, graded: 0 } },
    analyticsLoaded: true,
    nowMs: now,
  });
  assert.equal(recentDecision.action, 'start');

  // Returning user with prior activity gets silently marked completed without interrupting
  const returningDecision = resolveInitialOnboardingDecision({
    profile: learnerProfile,
    storedState: null,
    pendingSignup: null,
    analytics: { chat: { conversations: 3 }, cases: { generated: 1, graded: 1 } },
    analyticsLoaded: true,
    nowMs: now,
  });
  assert.equal(returningDecision.action, 'mark_existing_completed');

  // Admin account never auto-starts learner onboarding
  const adminDecision = resolveInitialOnboardingDecision({
    profile: { ...learnerProfile, isAdmin: true },
    storedState: null,
    pendingSignup: null,
    analyticsLoaded: true,
    nowMs: now,
  });
  assert.equal(adminDecision.action, 'none');

  // Already skipped or completed user never auto-starts
  const completedState = createDefaultWalkthroughState('completed');
  const alreadyDoneDecision = resolveInitialOnboardingDecision({
    profile: learnerProfile,
    storedState: completedState,
    pendingSignup: null,
    analyticsLoaded: true,
    nowMs: now,
  });
  assert.equal(alreadyDoneDecision.action, 'none');
});

test('storage parsers, pending signup matching, and activity helpers validate safely', () => {
  assert.equal(parseStoredWalkthroughState('invalid-json'), null);
  assert.equal(parseStoredWalkthroughState(JSON.stringify({ version: 99 })), null);

  const valid = createDefaultWalkthroughState('active');
  const parsed = parseStoredWalkthroughState(JSON.stringify(valid));
  assert.deepEqual(parsed?.completedTasks, valid.completedTasks);

  const marker = parsePendingSignupMarker(
    JSON.stringify({ email: ' Test@Med.gh ', createdAt: '2026-06-01T10:00:00.000Z' }),
  );
  assert.equal(
    doesPendingSignupMatchUser(marker, 'test@med.gh', Date.parse('2026-06-01T11:00:00.000Z')),
    true,
  );
  assert.equal(
    doesPendingSignupMatchUser(marker, 'other@med.gh', Date.parse('2026-06-01T11:00:00.000Z')),
    false,
  );

  assert.equal(hasZeroPriorActivity({ chat: { conversations: 0 }, tests: { attempts: 0 } }), true);
  assert.equal(hasZeroPriorActivity({ chat: { conversations: 1 } }), false);
  assert.equal(
    isRecentSignupTimestamp('2026-06-01T11:55:00.000Z', Date.parse('2026-06-01T12:00:00.000Z')),
    true,
  );
  assert.equal(
    isRecentSignupTimestamp('2026-05-01T11:55:00.000Z', Date.parse('2026-06-01T12:00:00.000Z')),
    false,
  );
});
