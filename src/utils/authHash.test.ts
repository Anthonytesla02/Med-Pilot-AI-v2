import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConfirmationNoticeMessage,
  normalizeAuthHashType,
  parseAuthCallbackHash,
} from './authHash';

test('normalizeAuthHashType treats both sign-up and signup as signup', () => {
  assert.equal(normalizeAuthHashType('sign-up'), 'signup');
  assert.equal(normalizeAuthHashType('signup'), 'signup');
  assert.equal(normalizeAuthHashType('SIGN-UP'), 'signup');
  assert.equal(normalizeAuthHashType('recovery'), 'recovery');
  assert.equal(normalizeAuthHashType('magiclink'), 'magiclink');
  assert.equal(normalizeAuthHashType('email'), 'email');
  assert.equal(normalizeAuthHashType('something-else'), 'unknown');
});

test('parseAuthCallbackHash parses Supabase type=sign-up redirect URL with tokens into an AuthSession', () => {
  const lovableRedirect =
    'https://med-pilot-ai-v2.lovable.app/#access_token=jwt_abc_123&expires_at=1796280418&expires_in=3600&refresh_token=injnq6fwdwyy&sb=&token_type=bearer&type=sign-up';

  const parsed = parseAuthCallbackHash(lovableRedirect, 1796276818);
  assert.ok(parsed);
  assert.equal(parsed.type, 'signup');
  assert.equal(parsed.rawType, 'sign-up');
  assert.equal(parsed.accessToken, 'jwt_abc_123');
  assert.equal(parsed.refreshToken, 'injnq6fwdwyy');
  assert.equal(parsed.error, null);
  assert.deepEqual(parsed.session, {
    accessToken: 'jwt_abc_123',
    refreshToken: 'injnq6fwdwyy',
    expiresAt: 1796280418,
    expiresIn: 3600,
  });
});

test('parseAuthCallbackHash parses hash-only recovery callback without refresh token', () => {
  const parsed = parseAuthCallbackHash('#access_token=rec_tok_99&type=recovery');
  assert.ok(parsed);
  assert.equal(parsed.type, 'recovery');
  assert.equal(parsed.accessToken, 'rec_tok_99');
  assert.equal(parsed.refreshToken, null);
  assert.equal(parsed.session, null);
  assert.equal(parsed.error, null);
});

test('parseAuthCallbackHash extracts expired email link errors cleanly', () => {
  const parsed = parseAuthCallbackHash(
    '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired&sb=',
  );
  assert.ok(parsed);
  assert.equal(parsed.session, null);
  assert.ok(parsed.error);
  assert.equal(parsed.error.code, 'otp_expired');
  assert.match(parsed.error.description, /Email link is invalid or has expired/i);
});

test('parseAuthCallbackHash ignores empty or unrelated hashes', () => {
  assert.equal(parseAuthCallbackHash(''), null);
  assert.equal(parseAuthCallbackHash('#section-pricing'), null);
});

test('buildConfirmationNoticeMessage returns clear notice copy', () => {
  const signup = parseAuthCallbackHash('#access_token=tok&type=sign-up');
  assert.ok(signup);
  assert.match(buildConfirmationNoticeMessage(signup), /Account ready/i);
});
