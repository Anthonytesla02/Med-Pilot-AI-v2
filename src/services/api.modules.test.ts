import test from 'node:test';
import assert from 'node:assert/strict';
import { medPilotApi, resetApiModuleCachesForTesting } from './api';
import {
  ModulePaymentRequiredError,
  clearModulesStoreMemoryForTesting,
} from '../utils/modulesStore';

function setupMockBrowserEnvironment(
  serverOverrides: Record<string, { isPaid: boolean; creditCost: number; difficulty: string; updatedAt: string }>,
  options: { requireBearerAuth?: boolean; isAdmin?: boolean } = {},
) {
  const storageMap = new Map<string, string>();
  storageMap.set(
    'medpilot-auth-session',
    JSON.stringify({
      accessToken: 'test-access-token',
      refreshToken: 'test-refresh-token',
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
      expiresIn: 3600,
    }),
  );

  const mockStorage = {
    getItem: (k: string) => storageMap.get(k) ?? null,
    setItem: (k: string, v: string) => {
      storageMap.set(k, v);
    },
    removeItem: (k: string) => {
      storageMap.delete(k);
    },
  };

  (globalThis as Record<string, unknown>).localStorage = mockStorage;
  (globalThis as Record<string, unknown>).window = {
    localStorage: mockStorage,
    location: { origin: 'http://localhost:3000' },
  };

  const remoteModuleRow = {
    id: 'remote-mod-stg-1',
    title: 'Ghana STG Clinical Orientation',
    description: 'Core STG workflow module.',
    sourceFileName: 'stg_orientation.md',
    sortOrder: 1,
    isPublished: true,
    isPaid: false,
    creditCost: 0,
    difficulty: 'medium',
    topicCount: 2,
    subtopicCount: 6,
    quizQuestionCount: 4,
    isPurchased: false,
  };

  const seenRequests: Array<{ method: string; path: string; authHeader: string | null }> = [];
  const originalFetch = globalThis.fetch;

  const getHeader = (headers: HeadersInit | undefined, name: string): string | null => {
    if (!headers) return null;
    if (headers instanceof Headers) return headers.get(name);
    if (Array.isArray(headers)) {
      const found = headers.find(([k]) => k.toLowerCase() === name.toLowerCase());
      return found ? found[1] : null;
    }
    for (const [k, v] of Object.entries(headers)) {
      if (k.toLowerCase() === name.toLowerCase()) return String(v);
    }
    return null;
  };

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const rawUrl =
      typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const pathname = rawUrl.startsWith('http')
      ? new URL(rawUrl).pathname
      : rawUrl.split('?')[0];
    const method = (init?.method || 'GET').toUpperCase();
    const authHeader = getHeader(init?.headers, 'Authorization');
    seenRequests.push({ method, path: pathname, authHeader });

    const requireAuth = options.requireBearerAuth !== false;
    const isAdmin = options.isAdmin !== false;

    const resolveEffectivePricing = () => {
      const ov =
        serverOverrides[`id:${remoteModuleRow.id}`] ||
        serverOverrides[`src:${remoteModuleRow.sourceFileName.toLowerCase()}`];
      const isPaid = ov ? ov.isPaid : remoteModuleRow.isPaid;
      const creditCost = isPaid ? ov?.creditCost ?? remoteModuleRow.creditCost : 0;
      const difficulty = ov?.difficulty ?? remoteModuleRow.difficulty;
      return { isPaid, creditCost, difficulty };
    };

    if (pathname === '/api/modules/pricing' && method === 'GET') {
      return new Response(JSON.stringify({ overrides: serverOverrides }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (pathname === '/api/modules/pricing' && method === 'POST') {
      if (requireAuth && authHeader !== 'Bearer test-access-token') {
        return new Response(JSON.stringify({ error: 'Authentication required.' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (!isAdmin) {
        return new Response(JSON.stringify({ error: 'Administrator access required.' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
      const entry = {
        isPaid: Boolean(body.isPaid),
        creditCost: Number(body.creditCost || 0),
        difficulty: String(body.difficulty || 'medium'),
        updatedAt: String(body.updatedAt || new Date().toISOString()),
      };
      if (body.moduleId) serverOverrides[`id:${String(body.moduleId)}`] = entry;
      if (body.sourceFileName) {
        serverOverrides[`src:${String(body.sourceFileName).trim().toLowerCase()}`] = entry;
      }
      if (body.title) {
        const cleaned = String(body.title).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        if (cleaned) serverOverrides[`title:${cleaned}`] = entry;
      }
      return new Response(JSON.stringify({ ok: true, entry, overrides: serverOverrides }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (pathname === `/api/admin/modules/${remoteModuleRow.id}` && method === 'PATCH') {
      if (requireAuth && authHeader !== 'Bearer test-access-token') {
        return new Response(JSON.stringify({ error: 'Authentication required.' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (!isAdmin) {
        return new Response(JSON.stringify({ error: 'Administrator access required.' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
      if (body.isPaid !== undefined) remoteModuleRow.isPaid = Boolean(body.isPaid);
      if (body.creditCost !== undefined) remoteModuleRow.creditCost = Number(body.creditCost || 0);
      if (body.difficulty !== undefined) remoteModuleRow.difficulty = String(body.difficulty);
      return new Response(JSON.stringify({ module: remoteModuleRow }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (pathname === '/api/modules/catalog' && method === 'GET') {
      if (requireAuth && authHeader !== 'Bearer test-access-token') {
        return new Response(JSON.stringify({ error: 'Authentication required.' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const eff = resolveEffectivePricing();
      return new Response(
        JSON.stringify({
          modules: [
            {
              ...remoteModuleRow,
              isPaid: eff.isPaid,
              creditCost: eff.creditCost,
              difficulty: eff.difficulty,
              isPurchased: !eff.isPaid || remoteModuleRow.isPurchased,
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (pathname === `/api/modules/${remoteModuleRow.id}/content` && method === 'GET') {
      if (requireAuth && authHeader !== 'Bearer test-access-token') {
        return new Response(JSON.stringify({ error: 'Authentication required.' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const eff = resolveEffectivePricing();
      if (eff.isPaid && !remoteModuleRow.isPurchased) {
        return new Response(
          JSON.stringify({
            error: 'Module purchase required.',
            code: 'PAYMENT_REQUIRED',
            requiredCredits: eff.creditCost,
          }),
          { status: 402, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({
          module: remoteModuleRow,
          topics: [
            {
              id: 't1',
              title: 'Topic 1',
              subtopics: [{ id: 's1', title: 'Lesson 1', content: 'Lesson body', completed: false }],
            },
          ],
          progress: { completedSubtopics: 0, subtopicCount: 1, completionPercent: 0 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (pathname === `/api/modules/${remoteModuleRow.id}/quiz` && method === 'GET') {
      if (requireAuth && authHeader !== 'Bearer test-access-token') {
        return new Response(JSON.stringify({ error: 'Authentication required.' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const eff = resolveEffectivePricing();
      if (eff.isPaid && !remoteModuleRow.isPurchased) {
        return new Response(
          JSON.stringify({
            error: 'Module purchase required.',
            code: 'PAYMENT_REQUIRED',
            requiredCredits: eff.creditCost,
          }),
          { status: 402, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({
          questions: [{ id: 'q1', question: 'Q1?', options: ['A', 'B'] }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  return {
    storageMap,
    seenRequests,
    restore: () => {
      globalThis.fetch = originalFetch;
      delete (globalThis as Record<string, unknown>).window;
      delete (globalThis as Record<string, unknown>).localStorage;
    },
  };
}

test('adminUpdateModule attaches Bearer auth, persists paid pricing across fresh sessions, and enforces paywall errors', async () => {
  const serverOverrides: Record<
    string,
    { isPaid: boolean; creditCost: number; difficulty: string; updatedAt: string }
  > = {};
  const env = setupMockBrowserEnvironment(serverOverrides);

  try {
    clearModulesStoreMemoryForTesting();
    resetApiModuleCachesForTesting();

    // 1. Admin marks module as Paid (15 credits, Hard)
    const updated = await medPilotApi.adminUpdateModule({
      moduleId: 'remote-mod-stg-1',
      matchTitle: 'Ghana STG Clinical Orientation',
      matchSourceFileName: 'stg_orientation.md',
      difficulty: 'hard',
      isPaid: true,
      creditCost: 15,
    });
    assert.equal(updated.module.isPaid, true);
    assert.equal(updated.module.creditCost, 15);
    assert.equal(updated.module.difficulty, 'hard');

    const pricingPost = env.seenRequests.find(
      (r) => r.path === '/api/modules/pricing' && r.method === 'POST',
    );
    assert.equal(pricingPost?.authHeader, 'Bearer test-access-token');

    // 2. Fresh learner browser session
    clearModulesStoreMemoryForTesting();
    resetApiModuleCachesForTesting();

    // 3. Learner fetches modules -> must remain Paid (15 credits) and locked
    const listRes = await medPilotApi.listModules('learner-99');
    const target = listRes.modules.find((m) => m.id === 'remote-mod-stg-1');
    assert.ok(target, 'Target remote module should be in listModules');
    assert.equal(target.isPaid, true);
    assert.equal(target.creditCost, 15);
    assert.equal(target.isPurchased, false);
    assert.equal(target.difficulty, 'hard');

    // 4. Direct content or quiz fetch must throw ModulePaymentRequiredError on HTTP 402
    await assert.rejects(
      () => medPilotApi.getModuleDetail('remote-mod-stg-1', 'learner-99'),
      (err) => err instanceof ModulePaymentRequiredError && err.creditCost === 15,
    );
    await assert.rejects(
      () => medPilotApi.getModuleQuiz('remote-mod-stg-1', 'learner-99'),
      (err) => err instanceof ModulePaymentRequiredError && err.creditCost === 15,
    );
  } finally {
    env.restore();
  }
});

test('adminUpdateModule fails loudly when non-admin receives 403 on module pricing update', async () => {
  const serverOverrides: Record<
    string,
    { isPaid: boolean; creditCost: number; difficulty: string; updatedAt: string }
  > = {};
  const env = setupMockBrowserEnvironment(serverOverrides, { isAdmin: false });

  try {
    clearModulesStoreMemoryForTesting();
    resetApiModuleCachesForTesting();

    await assert.rejects(
      () =>
        medPilotApi.adminUpdateModule({
          moduleId: 'remote-mod-stg-1',
          isPaid: true,
          creditCost: 20,
          difficulty: 'medium',
        }),
      (err: unknown) =>
        Boolean(
          err &&
            typeof err === 'object' &&
            'status' in err &&
            (err as { status: number }).status === 403,
        ),
    );
  } finally {
    env.restore();
  }
});
