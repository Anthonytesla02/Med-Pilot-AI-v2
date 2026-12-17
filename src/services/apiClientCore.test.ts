import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MEDPILOT_API_URL,
  MedPilotApiError,
  buildApiHeaders,
  buildDedupeKey,
  buildMedPilotEndpointUrl,
  parseApiJsonEnvelope,
  parseSseBuffer,
} from './apiClientCore';

test('buildMedPilotEndpointUrl returns configured URL or default Lovable endpoint', () => {
  assert.equal(buildMedPilotEndpointUrl(), DEFAULT_MEDPILOT_API_URL);
  assert.equal(
    buildMedPilotEndpointUrl('https://med-pilot-ai-v2.lovable.app/api/public/medpilot-api/'),
    'https://med-pilot-ai-v2.lovable.app/api/public/medpilot-api',
  );
  assert.throws(
    () => buildMedPilotEndpointUrl('https://YOUR_PROJECT.supabase.co'),
    (err: unknown) => err instanceof MedPilotApiError && err.isConfigMissing === true,
  );
});

test('buildApiHeaders includes Authorization bearer token and Idempotency-Key', () => {
  const headers = buildApiHeaders({
    accessToken: 'user-jwt-456',
    acceptStream: true,
    idempotencyKey: 'uuid-789',
  });
  assert.equal(headers.Authorization, 'Bearer user-jwt-456');
  assert.equal(headers['Idempotency-Key'], 'uuid-789');
  assert.equal(headers.Accept, 'text/event-stream, application/json');
});

test('parseApiJsonEnvelope handles success, errors, and 401 session expiration', () => {
  const ok = parseApiJsonEnvelope<{ count: number }>(200, {
    success: true,
    data: { count: 4 },
    requestId: 'req-1',
  });
  assert.deepEqual(ok.data, { count: 4 });
  assert.equal(ok.requestId, 'req-1');

  assert.throws(
    () =>
      parseApiJsonEnvelope(401, {
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Expired' },
      }),
    (err: unknown) => err instanceof MedPilotApiError && err.isSessionExpired === true && err.status === 401,
  );
});

test('parseSseBuffer extracts meta, delta, and done SSE frames cleanly', () => {
  const chunk1 =
    'event: meta\ndata: {"requestId":"r1","insufficientEvidence":false}\n\nevent: delta\ndata: {"content":"Artemether"}\n\nevent: do';
  const res1 = parseSseBuffer(chunk1);
  assert.equal(res1.events.length, 2);
  assert.equal(res1.events[0].event, 'meta');
  assert.equal(res1.events[1].event, 'delta');
  assert.equal(res1.events[1].data, '{"content":"Artemether"}');
  assert.equal(res1.remainder, 'event: do');

  const res2 = parseSseBuffer(`${res1.remainder}ne\ndata: {"conversationId":"c1"}\n\n`);
  assert.equal(res2.events.length, 1);
  assert.equal(res2.events[0].event, 'done');
  assert.equal(res2.remainder, '');
});

test('buildDedupeKey produces deterministic keys for identical actions and payloads', () => {
  assert.equal(
    buildDedupeKey('cases.list', { limit: 20 }),
    buildDedupeKey('cases.list', { limit: 20 }),
  );
  assert.notEqual(
    buildDedupeKey('cases.list', { limit: 20 }),
    buildDedupeKey('cases.list', { limit: 10 }),
  );
});
