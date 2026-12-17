import test from 'node:test';
import assert from 'node:assert/strict';
import { performAppRefreshAndUpdate } from './appRefresh';

test('performAppRefreshAndUpdate updates service workers, clears caches, and reloads', async () => {
  const postedMessages: unknown[] = [];
  const deletedKeys: string[] = [];
  let swUpdates = 0;
  let reloadCount = 0;

  const result = await performAppRefreshAndUpdate({
    serviceWorker: {
      getRegistrations: async () => [
        {
          update: async () => {
            swUpdates += 1;
          },
          waiting: {
            postMessage: (msg) => {
              postedMessages.push(msg);
            },
          },
        },
      ],
    },
    caches: {
      keys: async () => ['medpilot-v1', 'assets-cache'],
      delete: async (key) => {
        deletedKeys.push(key);
        return true;
      },
    },
    reload: () => {
      reloadCount += 1;
    },
  });

  assert.equal(swUpdates, 1);
  assert.deepEqual(postedMessages, [{ type: 'SKIP_WAITING' }]);
  assert.deepEqual(deletedKeys, ['medpilot-v1', 'assets-cache']);
  assert.equal(reloadCount, 1);
  assert.deepEqual(result, {
    serviceWorkersUpdated: 1,
    cachesCleared: 2,
    reloaded: true,
  });
});

test('performAppRefreshAndUpdate still reloads safely when browser APIs reject or are absent', async () => {
  let reloadCount = 0;

  const result = await performAppRefreshAndUpdate({
    serviceWorker: {
      getRegistrations: async () => {
        throw new Error('SW blocked');
      },
    },
    caches: {
      keys: async () => {
        throw new Error('Cache blocked');
      },
      delete: async () => false,
    },
    reload: () => {
      reloadCount += 1;
    },
  });

  assert.equal(reloadCount, 1);
  assert.deepEqual(result, {
    serviceWorkersUpdated: 0,
    cachesCleared: 0,
    reloaded: true,
  });
});
