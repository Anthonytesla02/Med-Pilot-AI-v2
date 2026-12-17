import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getUserAvatarLabel,
  resolveInitialSchoolSelection,
  validatePasswordChangeForm,
  validatePersonalDetailsForm,
} from './accountSettings';

test('getUserAvatarLabel extracts initials, single first letter, or email fallback cleanly', () => {
  assert.equal(getUserAvatarLabel('Tesla', 't@example.com'), 'T');
  assert.equal(getUserAvatarLabel('Akosua Frimpong', 'a@example.com'), 'AF');
  assert.equal(getUserAvatarLabel('  kwame  nkrumah mensah ', 'k@example.com'), 'KN');
  assert.equal(getUserAvatarLabel('', 'tamara@med.gh'), 'T');
  assert.equal(getUserAvatarLabel('', ''), 'M');
});

test('validatePersonalDetailsForm validates name, email, and custom institution', () => {
  const shortName = validatePersonalDetailsForm({
    fullName: 'T',
    email: 't@med.gh',
    displayName: '',
    schoolName: 'Origin College',
    customSchoolName: '',
    role: 'student',
    leaderboardOptIn: false,
  });
  assert.equal(shortName.valid, false);

  const badEmail = validatePersonalDetailsForm({
    fullName: 'Tamara Boateng',
    email: 'invalid-email',
    displayName: 'TB',
    schoolName: 'Origin College',
    customSchoolName: '',
    role: 'student',
    leaderboardOptIn: true,
  });
  assert.equal(badEmail.valid, false);

  const missingCustomSchool = validatePersonalDetailsForm({
    fullName: 'Tamara Boateng',
    email: 'tamara@med.gh',
    displayName: 'TB',
    schoolName: 'Other',
    customSchoolName: ' ',
    role: 'worker_intern',
    leaderboardOptIn: true,
  });
  assert.equal(missingCustomSchool.valid, false);

  const valid = validatePersonalDetailsForm({
    fullName: '  Tamara Boateng  ',
    email: ' TAMARA@Med.gh ',
    displayName: '  TamaraB ',
    schoolName: 'Other',
    customSchoolName: ' Korle-Bu Teaching Hospital ',
    role: 'worker_intern',
    leaderboardOptIn: true,
  });
  assert.equal(valid.valid, true);
  if (valid.valid) {
    assert.equal(valid.normalized.fullName, 'Tamara Boateng');
    assert.equal(valid.normalized.email, 'tamara@med.gh');
    assert.equal(valid.normalized.displayName, 'TamaraB');
    assert.equal(valid.normalized.customSchoolName, 'Korle-Bu Teaching Hospital');
  }
});

test('validatePasswordChangeForm enforces minimum length and matching confirmation', () => {
  assert.deepEqual(
    validatePasswordChangeForm({ newPassword: 'short', confirmPassword: 'short' }),
    { valid: false, error: 'New password must be at least 8 characters.' },
  );
  assert.deepEqual(
    validatePasswordChangeForm({ newPassword: 'password123', confirmPassword: 'password124' }),
    { valid: false, error: 'New password and confirmation do not match.' },
  );
  assert.deepEqual(
    validatePasswordChangeForm({ newPassword: 'password123', confirmPassword: 'password123' }),
    { valid: true },
  );
});

test('resolveInitialSchoolSelection distinguishes preset and custom institutions', () => {
  assert.deepEqual(resolveInitialSchoolSelection('Origin College'), {
    schoolName: 'Origin College',
    customSchoolName: '',
  });
  assert.deepEqual(resolveInitialSchoolSelection('KNUST Pharmacy'), {
    schoolName: 'Other',
    customSchoolName: 'KNUST Pharmacy',
  });
  assert.deepEqual(resolveInitialSchoolSelection(''), {
    schoolName: 'Origin College',
    customSchoolName: '',
  });
});
