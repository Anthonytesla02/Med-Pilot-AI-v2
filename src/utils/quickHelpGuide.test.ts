import test from 'node:test';
import assert from 'node:assert/strict';
import { LANDING_FAQ_ITEMS, QUICK_HELP_ACTIONS } from './quickHelpGuide';

test('QUICK_HELP_ACTIONS covers all primary learner workflows with valid app routes', () => {
  const routes = new Set(QUICK_HELP_ACTIONS.map((item) => item.to));
  assert.ok(routes.has('/chat'));
  assert.ok(routes.has('/tests'));
  assert.ok(routes.has('/modules'));
  assert.ok(routes.has('/cases'));
  assert.ok(routes.has('/pricing'));
  assert.ok(routes.has('/profile'));

  for (const action of QUICK_HELP_ACTIONS) {
    assert.ok(action.title.trim().length > 0);
    assert.ok(action.description.trim().length > 0);
    assert.ok(action.buttonLabel.trim().length > 0);
    assert.ok(action.to.startsWith('/'));
  }
});

test('LANDING_FAQ_ITEMS answers signup, login, tests, and credits in plain language', () => {
  const ids = new Set(LANDING_FAQ_ITEMS.map((item) => item.id));
  assert.ok(ids.has('signup'));
  assert.ok(ids.has('login'));
  assert.ok(ids.has('tests'));
  assert.ok(ids.has('credits'));

  for (const item of LANDING_FAQ_ITEMS) {
    assert.ok(item.question.endsWith('?'));
    assert.ok(item.answer.trim().length >= 30);
  }
});
