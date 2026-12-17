import test from 'node:test';
import assert from 'node:assert/strict';
import { medPilotApi, resetApiModuleCachesForTesting } from './api';
import {
  ModulePaymentRequiredError,
  clearModulesStoreMemoryForTesting,
} from '../utils/modulesStore';

function setupMockBrowserEnvironment(serverOverrides: Record<string, unknown>) {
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
    source_file_name: 'stg_orientation.md',
    sort_order: 1,
    is_published: true,
    is_paid: false,
    credit_cost: 0,
    difficulty: 'medium',
    topic_count: 2,
    subtopic_count: 6,
    quiz_question_count: 4,
  };

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

    if (url.endsWith('/api/modules/pricing') && (!init?.method || init.method === 'GET')) {
      return new Response(JSON.stringify({ overrides: serverOverrides }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.endsWith('/api/modules/pricing') && init?.method === 'POST') {
      const body = JSON.parse(String(init.body || '{}')) as Record<string, unknown>;
      const entry = {
        isPaid: Boolean(body.isPaid),
        creditCost: Number(body.creditCost || 0),
        difficulty: body.difficulty || 'medium',
        updatedAt: body.updatedAt || new Date().toISOString(),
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

    const reqBody = JSON.parse(String(init?.body || '{}')) as {
      action?: string;
      payload?: Record<string, unknown>;
    };

    // Simulate Lovable Edge API rejecting unknown pricing fields and still returning is_paid: false
    if (reqBody.action === 'admin.modules.update') {
      return new Response(
        JSON.stringify({
          success: false,
          error: { message: 'Unknown column isPaid in modules table', code: 'BAD_REQUEST' },
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (reqBody.action === 'learning.modules.list') {
      // Omit source_file_name & return is_paid: false to replicate real backend gap
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            modules: [
              {
                id: remoteModuleRow.id,
                title: remoteModuleRow.title,
                description: remoteModuleRow.description,
                sort_order: remoteModuleRow.sort_order,
                topic_count: remoteModuleRow.topic_count,
                subtopic_count: remoteModuleRow.subtopic_count,
                quiz_question_count: remoteModuleRow.quiz_question_count,
                is_paid: false,
                credit_cost: 0,
              },
            ],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (reqBody.action === 'learning.module.get') {
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            module: {
              id: remoteModuleRow.id,
              title: remoteModuleRow.title,
              description: remoteModuleRow.description,
              is_paid: false,
              credit_cost: 0,
            },
            topics: [
              {
                id: 't1',
                title: 'Topic 1',
                subtopics: [{ id: 's1', title: 'Lesson 1', content: 'Lesson body', completed: false }],
              },
            ],
            progress: { completedSubtopics: 0, subtopicCount: 1, completionPercent: 0 },
            quiz: { passMark: 70, attempts: [] },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (reqBody.action === 'learning.moduleQuiz.get') {
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            questions: [
              { id: 'q1', question: 'Q1?', options: ['A', 'B'], correctIndex: 0 },
            ],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    return new Response(JSON.stringify({ success: true, data: {} }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  return {
    storageMap,
    restore: () => {
      globalThis.fetch = originalFetch;
      delete (globalThis as Record<string, unknown>).window;
      delete (globalThis as Record<string, unknown>).localStorage;
    },
  };
}

test('adminUpdateModule persists paid status across fresh learner sessions even when remote backend returns is_paid: false', async () => {
  const serverOverrides: Record<string, unknown> = {};
  const env = setupMockBrowserEnvironment(serverOverrides);

  try {
    clearModulesStoreMemoryForTesting();
    resetApiModuleCachesForTesting();

    // 1. Admin marks a remote module as Paid (15 credits, Hard) using matchTitle/matchSourceFileName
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

    // 2. Simulate a completely fresh learner browser (wipe localStorage + in-memory caches, keep session token)
    clearModulesStoreMemoryForTesting();
    resetApiModuleCachesForTesting();
    env.storageMap.set(
      'medpilot-auth-session',
      JSON.stringify({
        accessToken: 'test-access-token',
        refreshToken: 'test-refresh-token',
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
        expiresIn: 3600,
      }),
    );

    // 3. Learner fetches modules -> must NOT show as Free or isPurchased: true!
    const listRes = await medPilotApi.listModules('learner-99');
    const target = listRes.modules.find((m) => m.id === 'remote-mod-stg-1');
    assert.ok(target, 'Target remote module should be in listModules');
    assert.equal(target.isPaid, true);
    assert.equal(target.creditCost, 15);
    assert.equal(target.isPurchased, false);
    assert.equal(target.difficulty, 'hard');

    // 4. Learner attempting to open detail or quiz directly must be gated by ModulePaymentRequiredError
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
