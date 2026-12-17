import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLOWED_PUBLIC_ROLES,
  isAllowedPublicRole,
  isUpstreamEmailConfirmationError,
  resolveDirectSignUpOutcome,
  resolveEffectiveSchool,
  resolvePostAuthDestination,
  validateSignIn,
  validateSignUp,
} from './authValidation';

test('public roles never include administrator', () => {
  const roleValues = ALLOWED_PUBLIC_ROLES.map((r) => r.value as string);
  assert.equal(roleValues.includes('admin'), false);
  assert.equal(isAllowedPublicRole('admin'), false);
  assert.equal(isAllowedPublicRole('student'), true);
  assert.equal(isAllowedPublicRole('teacher'), true);
  assert.equal(isAllowedPublicRole('worker_intern'), true);
});

test('validateSignIn catches invalid email and empty password', () => {
  const res = validateSignIn({ email: 'not-an-email', password: '' });
  assert.equal(res.valid, false);
  assert.ok(res.errors.email);
  assert.ok(res.errors.password);

  const valid = validateSignIn({ email: 'ama.mensah@ug.edu.gh', password: 'password123' });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.errors, {});
});

test('validateSignUp enforces custom institution when Other school is selected', () => {
  const missingCustom = validateSignUp({
    fullName: 'Kwame Boateng',
    role: 'student',
    email: 'kwame@example.com',
    password: 'Password1',
    school: 'Other',
    customSchool: '   ',
  });
  assert.equal(missingCustom.valid, false);
  assert.ok(missingCustom.errors.customSchool);

  const validWithCustom = validateSignUp({
    fullName: 'Kwame Boateng',
    role: 'worker_intern',
    email: 'kwame@example.com',
    password: 'Password1',
    school: 'Other',
    customSchool: 'Korle-Bu Teaching Hospital Pharmacy',
  });
  assert.equal(validWithCustom.valid, true);
  assert.equal(
    resolveEffectiveSchool('Other', '  Korle-Bu Teaching Hospital Pharmacy  '),
    'Korle-Bu Teaching Hospital Pharmacy',
  );
});

test('validateSignUp rejects admin role injection and weak passwords', () => {
  const adminAttempt = validateSignUp({
    fullName: 'Abena Osei',
    role: 'admin',
    email: 'abena@example.com',
    password: 'short',
    school: 'Origin College',
  });
  assert.equal(adminAttempt.valid, false);
  assert.ok(adminAttempt.errors.role);
  assert.ok(adminAttempt.errors.password);
});

test('resolvePostAuthDestination routes learners directly to /chat and admins to /admin', () => {
  assert.equal(resolvePostAuthDestination({ isAdmin: false }), '/chat');
  assert.equal(resolvePostAuthDestination({ isAdmin: true }), '/admin');
  assert.equal(resolvePostAuthDestination({ isAdmin: false }, '/cases'), '/cases');
  assert.equal(resolvePostAuthDestination({ isAdmin: false }, '/auth'), '/chat');
});

test('resolveDirectSignUpOutcome attaches immediate or fallback signIn session without email confirmation', () => {
  const immediate = resolveDirectSignUpOutcome({
    userId: 'user-1',
    signUpSession: { accessToken: 'tok-direct', refreshToken: 'ref-1' },
  });
  assert.equal(immediate.ok, true);
  if (immediate.ok) {
    assert.equal(immediate.session.accessToken, 'tok-direct');
    assert.equal(immediate.emailConfirmationRequired, false);
  }

  const viaFallback = resolveDirectSignUpOutcome({
    userId: 'user-2',
    signUpSession: null,
    fallbackSignInOk: true,
    fallbackSignInStatus: 200,
    fallbackSignInSession: { accessToken: 'tok-signin', refreshToken: 'ref-2' },
  });
  assert.equal(viaFallback.ok, true);
  if (viaFallback.ok) {
    assert.equal(viaFallback.session.accessToken, 'tok-signin');
    assert.equal(viaFallback.emailConfirmationRequired, false);
  }

  const blockedUpstream = resolveDirectSignUpOutcome({
    userId: 'user-3',
    signUpSession: null,
    fallbackSignInOk: false,
    fallbackSignInStatus: 403,
    fallbackSignInError: { code: 'AUTH_ERROR', message: 'Email not confirmed' },
  });
  assert.equal(blockedUpstream.ok, false);
  if (!blockedUpstream.ok) {
    assert.equal(blockedUpstream.status, 403);
    assert.equal(blockedUpstream.code, 'EMAIL_CONFIRMATION_ENABLED_UPSTREAM');
    assert.match(blockedUpstream.message, /Confirm email/i);
  }

  assert.equal(
    isUpstreamEmailConfirmationError(400, { message: 'Email not confirmed yet' }),
    true,
  );
  assert.equal(
    isUpstreamEmailConfirmationError(401, { message: 'Invalid login credentials' }),
    false,
  );
});

