export interface AppRefreshEnvironment {
  serviceWorker?: {
    getRegistrations?: () => Promise<
      ReadonlyArray<{
        update?: () => Promise<unknown>;
        waiting?: { postMessage?: (msg: unknown) => void } | null;
      }>
    >;
  };
  caches?: {
    keys: () => Promise<string[]>;
    delete: (key: string) => Promise<boolean>;
  };
  reload: () => void;
}

export interface AppRefreshResult {
  serviceWorkersUpdated: number;
  cachesCleared: number;
  reloaded: boolean;
}

function getDefaultEnvironment(): AppRefreshEnvironment {
  return {
    serviceWorker:
      typeof navigator !== 'undefined' && 'serviceWorker' in navigator
        ? navigator.serviceWorker
        : undefined,
    caches: typeof window !== 'undefined' && 'caches' in window ? window.caches : undefined,
    reload: () => {
      if (typeof window !== 'undefined') {
        window.location.reload();
      }
    },
  };
}

/**
 * Checks for updated service workers, clears cached app bundles in Cache Storage,
 * and triggers a fresh reload so learners immediately run the latest app version.
 */
export async function performAppRefreshAndUpdate(
  env: AppRefreshEnvironment = getDefaultEnvironment(),
): Promise<AppRefreshResult> {
  let serviceWorkersUpdated = 0;
  let cachesCleared = 0;

  try {
    if (env.serviceWorker?.getRegistrations) {
      const registrations = await env.serviceWorker.getRegistrations();
      await Promise.allSettled(
        registrations.map(async (reg) => {
          if (typeof reg.update === 'function') {
            await reg.update();
            serviceWorkersUpdated += 1;
          }
          if (reg.waiting && typeof reg.waiting.postMessage === 'function') {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
        }),
      );
    }
  } catch {
    // Ignore service worker check errors and proceed with cache clear + reload
  }

  try {
    if (env.caches?.keys) {
      const keys = await env.caches.keys();
      await Promise.allSettled(
        keys.map(async (key) => {
          const deleted = await env.caches!.delete(key);
          if (deleted) cachesCleared += 1;
        }),
      );
    }
  } catch {
    // Ignore Cache Storage access errors in restricted contexts
  }

  env.reload();

  return {
    serviceWorkersUpdated,
    cachesCleared,
    reloaded: true,
  };
}
