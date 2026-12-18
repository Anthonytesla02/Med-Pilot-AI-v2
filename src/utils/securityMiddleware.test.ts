import test from 'node:test';
import assert from 'node:assert/strict';
import type { Request } from 'express';
import {
  BoundedTtlCache,
  CLIENT_ALLOWED_ANALYTICS_EVENTS,
  DEFAULT_JSON_BODY_LIMIT,
  LARGE_JSON_BODY_LIMIT,
  SAFE_GENERIC_SERVER_ERROR,
  buildSessionCookieOptions,
  decryptSessionCookieValue,
  deriveSessionCookieKey,
  encryptSessionCookieValue,
  isValidCookieMutationCsrf,
  resolveJsonBodyLimitForPath,
  sanitizeHttpErrorMessage,
  sanitizeSafeHref,
} from './securityMiddleware';

test('BoundedTtlCache enforces maxSize LRU eviction and TTL expiration', () => {
  let now = 1_000_000;
  const cache = new BoundedTtlCache<string>({ maxSize: 3, nowFn: () => now });

  cache.set('k1', 'v1', 5_000);
  cache.set('k2', 'v2', 5_000);
  cache.set('k3', 'v3', 1_000);
  assert.equal(cache.size, 3);

  // Touch k1 so k2 becomes oldest live key once k3 expires
  assert.equal(cache.get('k1'), 'v1');

  now += 1_500; // k3 is now expired
  assert.equal(cache.get('k3'), undefined);

  cache.set('k4', 'v4', 5_000);
  cache.set('k5', 'v5', 5_000);
  // Capacity is 3 -> oldest k2 must have been evicted, k1/k4/k5 retained
  assert.equal(cache.size, 3);
  assert.equal(cache.get('k2'), undefined);
  assert.equal(cache.get('k1'), 'v1');
  assert.equal(cache.get('k4'), 'v4');
  assert.equal(cache.get('k5'), 'v5');
});

test('resolveJsonBodyLimitForPath restricts 4mb bodies strictly to allowlisted routes', () => {
  assert.equal(resolveJsonBodyLimitForPath('/api/auth/signin'), DEFAULT_JSON_BODY_LIMIT);
  assert.equal(resolveJsonBodyLimitForPath('/api/ai/chat'), DEFAULT_JSON_BODY_LIMIT);
  assert.equal(resolveJsonBodyLimitForPath('/api/user-activity/sync'), DEFAULT_JSON_BODY_LIMIT);
  assert.equal(resolveJsonBodyLimitForPath('/api/admin/modules'), LARGE_JSON_BODY_LIMIT);
  assert.equal(resolveJsonBodyLimitForPath('/api/admin/modules/mod-123'), LARGE_JSON_BODY_LIMIT);
  assert.equal(resolveJsonBodyLimitForPath('/api/admin/tests'), LARGE_JSON_BODY_LIMIT);
  assert.equal(
    resolveJsonBodyLimitForPath('/api/admin/tests/generate-from-modules'),
    LARGE_JSON_BODY_LIMIT,
  );
  assert.equal(resolveJsonBodyLimitForPath('/api/payments/selar/gmail-sync'), LARGE_JSON_BODY_LIMIT);
});

test('sanitizeHttpErrorMessage masks 500 internal error details while keeping safe 4xx messages', () => {
  assert.equal(
    sanitizeHttpErrorMessage(500, 'ECONNREFUSED 10.0.0.5:5432 in /app/server.ts'),
    SAFE_GENERIC_SERVER_ERROR,
  );
  assert.equal(sanitizeHttpErrorMessage(503, 'Database stack trace'), SAFE_GENERIC_SERVER_ERROR);
  assert.equal(sanitizeHttpErrorMessage(400, 'Email is required.'), 'Email is required.');
  assert.equal(sanitizeHttpErrorMessage(403, 'Administrator access required.'), 'Administrator access required.');
});

test('CLIENT_ALLOWED_ANALYTICS_EVENTS excludes falsifiable completion and score events', () => {
  assert.equal(CLIENT_ALLOWED_ANALYTICS_EVENTS.has('test_completed'), false);
  assert.equal(CLIENT_ALLOWED_ANALYTICS_EVENTS.has('module_quiz_submitted'), false);
  assert.equal(CLIENT_ALLOWED_ANALYTICS_EVENTS.has('module_subtopic_completed'), false);
  assert.equal(CLIENT_ALLOWED_ANALYTICS_EVENTS.has('drug_quiz_completed'), false);
  assert.equal(CLIENT_ALLOWED_ANALYTICS_EVENTS.has('page_viewed'), true);
  assert.equal(CLIENT_ALLOWED_ANALYTICS_EVENTS.has('module_opened'), true);
});

test('Session cookie encryption round-trips payloads and rejects tampering', () => {
  const key = deriveSessionCookieKey('test-cookie-secret-32-bytes-minimum');
  const payload = {
    accessToken: 'jwt.access.token.value',
    refreshToken: 'refresh-token-value',
    expiresAt: 1_900_000_000,
    expiresIn: 3600,
  };
  const encoded = encryptSessionCookieValue(payload, key);
  assert.equal(encoded.includes('jwt.access.token.value'), false);

  const decoded = decryptSessionCookieValue(encoded, key);
  assert.deepEqual(decoded, payload);

  const tampered = `${encoded.slice(0, -4)}AAAA`;
  assert.equal(decryptSessionCookieValue(tampered, key), null);
  assert.equal(decryptSessionCookieValue('invalid', key), null);
});

test('buildSessionCookieOptions selects Partitioned SameSite=None over HTTPS and Lax over local HTTP', () => {
  const httpsReq = {
    secure: false,
    headers: { 'x-forwarded-proto': 'https' },
  } as unknown as Request;
  const httpsOpts = buildSessionCookieOptions(httpsReq);
  assert.equal(httpsOpts.httpOnly, true);
  assert.equal(httpsOpts.secure, true);
  assert.equal(httpsOpts.sameSite, 'none');
  assert.equal(httpsOpts.partitioned, true);

  const localHttpReq = {
    secure: false,
    headers: { host: 'localhost:3000' },
  } as unknown as Request;
  const httpOpts = buildSessionCookieOptions(localHttpReq);
  assert.equal(httpOpts.httpOnly, true);
  assert.equal(httpOpts.secure, false);
  assert.equal(httpOpts.sameSite, 'lax');
});

test('isValidCookieMutationCsrf requires custom header or matching origin/referer host', () => {
  assert.equal(
    isValidCookieMutationCsrf({ headers: { 'x-requested-with': 'MedPilotAI' } }),
    true,
  );
  assert.equal(
    isValidCookieMutationCsrf({
      headers: { host: 'medpilot.app', origin: 'https://medpilot.app' },
    }),
    true,
  );
  assert.equal(
    isValidCookieMutationCsrf({
      headers: { host: 'medpilot.app', origin: 'https://evil.example' },
    }),
    false,
  );
  assert.equal(isValidCookieMutationCsrf({ headers: {} }), false);
});

test('sanitizeSafeHref blocks javascript and data URIs while allowing http/https/mailto/relative', () => {
  assert.equal(sanitizeSafeHref('javascript:alert(1)'), null);
  assert.equal(sanitizeSafeHref('DATA:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeSafeHref('//evil.example/phish'), null);
  assert.equal(sanitizeSafeHref('https://selar.co/medpilot-basic'), 'https://selar.co/medpilot-basic');
  assert.equal(sanitizeSafeHref('/modules/stg-1'), '/modules/stg-1');
  assert.equal(sanitizeSafeHref('mailto:support@medpilot.app'), 'mailto:support@medpilot.app');
});
