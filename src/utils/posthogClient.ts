import type { PostHogEventStreamItem } from '../types/medpilot';

export interface PostHogConfig {
  captureConfigured: boolean;
  queryConfigured: boolean;
  apiKey: string;
  captureHost: string;
  apiHost: string;
  projectId: string | null;
  personalApiKey: string;
  captureKeyHint?: string | null;
  queryKeyHint?: string | null;
}

export interface PostHogVerificationResult {
  verifiedAt: string;
  captureConfigured: boolean;
  queryConfigured: boolean;
  captureHost: string;
  apiHost: string;
  projectIdSet: boolean;
  captureOk: boolean;
  captureError: string | null;
  queryOk: boolean;
  queryError: string | null;
  totalEvents30d: number | null;
  uniqueUsers30d: number | null;
  testEventSent: boolean;
}

export interface PostHogQueryAnalyticsResult {
  queriedAt: string;
  totalEvents30d: number | null;
  uniqueUsers30d: number | null;
  eventBreakdown: Array<{ event: string; count: number }>;
  recentEvents: PostHogEventStreamItem[];
  queryError: string | null;
}

export interface PostHogDeliveryStats {
  capturedSinceBoot: number;
  failedSinceBoot: number;
  lastCaptureAt: string | null;
  lastCaptureError: string | null;
}

const deliveryStats: PostHogDeliveryStats = {
  capturedSinceBoot: 0,
  failedSinceBoot: 0,
  lastCaptureAt: null,
  lastCaptureError: null,
};

const FORBIDDEN_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^0\.0\.0\.0$/,
  /^::1$/,
  /^\[::1\]$/,
  /\.internal$/i,
  /\.local$/i,
];

function cleanEnvSecret(raw: string | undefined): string {
  const trimmed = (raw || '').trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function pickFirstEnv(env: NodeJS.ProcessEnv, keys: string[]): string {
  for (const key of keys) {
    const val = cleanEnvSecret(env[key]);
    if (val) return val;
  }
  return '';
}

function sanitizePostHogBaseUrl(rawUrl: string | undefined, fallback: string): string {
  const candidate = cleanEnvSecret(rawUrl);
  if (!candidate) return fallback;
  try {
    const parsed = new URL(candidate.startsWith('http') ? candidate : `https://${candidate}`);
    if (parsed.protocol !== 'https:') {
      return fallback;
    }
    const host = parsed.hostname.toLowerCase();
    if (!host || FORBIDDEN_HOST_PATTERNS.some((re) => re.test(host))) {
      return fallback;
    }
    return parsed.origin;
  } catch {
    return fallback;
  }
}

function derivePostHogApiHost(captureHost: string, explicitQueryHost?: string): string {
  const cleanedExplicit = cleanEnvSecret(explicitQueryHost);
  if (cleanedExplicit) {
    return sanitizePostHogBaseUrl(cleanedExplicit, 'https://us.posthog.com');
  }
  try {
    const parsed = new URL(captureHost);
    if (parsed.hostname === 'us.i.posthog.com' || parsed.hostname === 'app.posthog.com') {
      return 'https://us.posthog.com';
    }
    if (parsed.hostname === 'eu.i.posthog.com') {
      return 'https://eu.posthog.com';
    }
    if (parsed.hostname.includes('.i.posthog.com')) {
      return `https://${parsed.hostname.replace('.i.posthog.com', '.posthog.com')}`;
    }
    return parsed.origin;
  } catch {
    return 'https://us.posthog.com';
  }
}

export function resolvePostHogConfig(env: NodeJS.ProcessEnv = process.env): PostHogConfig {
  const apiKey = pickFirstEnv(env, [
    'POSTHOG_API_KEY',
    'POSTHOG_PROJECT_API_KEY',
    'POSTHOG_PUBLIC_KEY',
    'VITE_POSTHOG_KEY',
    'VITE_POSTHOG_API_KEY',
    'NEXT_PUBLIC_POSTHOG_KEY',
  ]);
  const rawHost = pickFirstEnv(env, [
    'POSTHOG_HOST',
    'POSTHOG_API_HOST',
    'VITE_POSTHOG_HOST',
    'NEXT_PUBLIC_POSTHOG_HOST',
  ]);
  const captureHost = sanitizePostHogBaseUrl(rawHost, 'https://us.i.posthog.com');
  const apiHost = derivePostHogApiHost(captureHost, env.POSTHOG_QUERY_HOST);
  const rawProjectId = pickFirstEnv(env, [
    'POSTHOG_PROJECT_ID',
    'VITE_POSTHOG_PROJECT_ID',
    'POSTHOG_ENV_ID',
  ]);
  const projectId = /^[a-zA-Z0-9_-]{1,64}$/.test(rawProjectId) ? rawProjectId : null;
  const personalApiKey = pickFirstEnv(env, [
    'POSTHOG_PERSONAL_API_KEY',
    'POSTHOG_PERSONAL_KEY',
    'POSTHOG_API_PERSONAL_KEY',
    'POSTHOG_PRIVATE_API_KEY',
    'POSTHOG_QUERY_KEY',
    'POSTHOG_SECRET_KEY',
    'VITE_POSTHOG_PERSONAL_API_KEY',
  ]);

  let captureKeyHint: string | null = null;
  if (apiKey.startsWith('phx_')) {
    captureKeyHint =
      'POSTHOG_API_KEY looks like a Personal API key (phx_*); use the Project API key (phc_*) for capture.';
  }

  let queryKeyHint: string | null = null;
  if (personalApiKey.startsWith('phc_')) {
    queryKeyHint =
      'POSTHOG_PERSONAL_API_KEY looks like a Project API key (phc_*); use a Personal API key (phx_*) for HogQL queries.';
  }

  return {
    captureConfigured: Boolean(apiKey),
    queryConfigured: Boolean(projectId && personalApiKey),
    apiKey,
    captureHost,
    apiHost,
    projectId,
    personalApiKey,
    captureKeyHint,
    queryKeyHint,
  };
}

export function getPostHogDeliveryStats(): PostHogDeliveryStats {
  return { ...deliveryStats };
}

export async function capturePostHogEvent(
  input: {
    event: string;
    distinctId: string;
    properties?: Record<string, unknown>;
    timestamp?: string;
    personProperties?: Record<string, unknown>;
  },
  config: PostHogConfig = resolvePostHogConfig(),
): Promise<{ sent: boolean; error?: string }> {
  if (!config.captureConfigured) {
    return { sent: false };
  }

  const cleanEvent = String(input.event || '').trim().slice(0, 120);
  const cleanDistinctId = String(input.distinctId || '').trim().slice(0, 160);
  if (!cleanEvent || !cleanDistinctId) {
    return { sent: false, error: 'Missing event name or distinctId.' };
  }

  const payload = {
    api_key: config.apiKey,
    event: cleanEvent,
    distinct_id: cleanDistinctId,
    timestamp: input.timestamp || new Date().toISOString(),
    properties: {
      ...(input.properties ?? {}),
      $lib: 'medpilot-server',
      ...(input.personProperties ? { $set: input.personProperties } : {}),
    },
  };

  try {
    const res = await fetch(`${config.captureHost}/capture/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) {
      const msg = `PostHog capture HTTP ${res.status}`;
      deliveryStats.failedSinceBoot += 1;
      deliveryStats.lastCaptureError = msg;
      return { sent: false, error: msg };
    }
    deliveryStats.capturedSinceBoot += 1;
    deliveryStats.lastCaptureAt = new Date().toISOString();
    deliveryStats.lastCaptureError = null;
    return { sent: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'PostHog capture request failed.';
    deliveryStats.failedSinceBoot += 1;
    deliveryStats.lastCaptureError = msg;
    return { sent: false, error: msg };
  }
}

async function runPostHogHogQlQuery(
  config: PostHogConfig,
  query: string,
): Promise<{ results: unknown[][]; columns: string[] }> {
  if (!config.queryConfigured || !config.projectId) {
    throw new Error('PostHog Query API credentials are not configured.');
  }
  const url = `${config.apiHost}/api/projects/${encodeURIComponent(config.projectId)}/query/`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${config.personalApiKey}`,
    },
    body: JSON.stringify({
      query: {
        kind: 'HogQLQuery',
        query,
      },
    }),
    signal: AbortSignal.timeout(10_000),
  });

  const json = (await res.json().catch(() => null)) as {
    results?: unknown[][];
    columns?: string[];
    detail?: string;
    error?: string;
  } | null;

  if (!res.ok || !json || !Array.isArray(json.results)) {
    throw new Error(
      json?.detail || json?.error || `PostHog Query API returned HTTP ${res.status}.`,
    );
  }

  return {
    results: json.results,
    columns: Array.isArray(json.columns) ? json.columns : [],
  };
}

let cachedQueryOutcome: {
  expiresAt: number;
  result: PostHogQueryAnalyticsResult;
} | null = null;

export async function fetchPostHogAnalyticsSummary(
  options?: { forceRefresh?: boolean; config?: PostHogConfig },
): Promise<PostHogQueryAnalyticsResult | null> {
  const config = options?.config ?? resolvePostHogConfig();
  if (!config.queryConfigured) {
    return null;
  }

  if (!options?.forceRefresh && cachedQueryOutcome && cachedQueryOutcome.expiresAt > Date.now()) {
    return cachedQueryOutcome.result;
  }

  const queriedAt = new Date().toISOString();
  try {
    const [totalsRes, breakdownRes, recentRes] = await Promise.all([
      runPostHogHogQlQuery(
        config,
        `SELECT count(), uniqExact(distinct_id) FROM events WHERE timestamp >= now() - INTERVAL 30 DAY AND event NOT LIKE '$%'`,
      ),
      runPostHogHogQlQuery(
        config,
        `SELECT event, count() AS cnt FROM events WHERE timestamp >= now() - INTERVAL 30 DAY AND event NOT LIKE '$%' GROUP BY event ORDER BY cnt DESC LIMIT 20`,
      ),
      runPostHogHogQlQuery(
        config,
        `SELECT uuid, event, distinct_id, timestamp, properties FROM events WHERE timestamp >= now() - INTERVAL 30 DAY AND event NOT LIKE '$%' ORDER BY timestamp DESC LIMIT 120`,
      ),
    ]);

    const firstRow = totalsRes.results[0] ?? [];
    const totalEvents30d = Number(firstRow[0] ?? 0) || 0;
    const uniqueUsers30d = Number(firstRow[1] ?? 0) || 0;

    const eventBreakdown = breakdownRes.results
      .map((row) => ({
        event: String(row[0] ?? '').trim(),
        count: Math.max(0, Number(row[1] ?? 0) || 0),
      }))
      .filter((item) => item.event.length > 0);

    const recentEvents: PostHogEventStreamItem[] = recentRes.results
      .map((row) => {
        const id = String(row[0] ?? '').trim();
        const event = String(row[1] ?? '').trim();
        const distinctId = String(row[2] ?? '').trim();
        const timestamp = String(row[3] ?? '').trim() || queriedAt;
        let properties: Record<string, unknown> = {};
        if (typeof row[4] === 'string' && row[4].trim()) {
          try {
            const parsed = JSON.parse(row[4]);
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
              properties = parsed as Record<string, unknown>;
            }
          } catch {
            properties = {};
          }
        } else if (row[4] && typeof row[4] === 'object' && !Array.isArray(row[4])) {
          properties = row[4] as Record<string, unknown>;
        }
        return {
          id: id || `ph-${event}-${distinctId}-${timestamp}`,
          event,
          distinctId,
          userEmail:
            typeof properties.userEmail === 'string' ? properties.userEmail : undefined,
          userName:
            typeof properties.userName === 'string' ? properties.userName : undefined,
          timestamp,
          properties,
        };
      })
      .filter((item) => item.event && item.distinctId);

    const result: PostHogQueryAnalyticsResult = {
      queriedAt,
      totalEvents30d,
      uniqueUsers30d,
      eventBreakdown,
      recentEvents,
      queryError: null,
    };
    cachedQueryOutcome = {
      expiresAt: Date.now() + 20_000,
      result,
    };
    return result;
  } catch (err) {
    const result: PostHogQueryAnalyticsResult = {
      queriedAt,
      totalEvents30d: null,
      uniqueUsers30d: null,
      eventBreakdown: [],
      recentEvents: [],
      queryError: err instanceof Error ? err.message : 'Unable to query PostHog analytics.',
    };
    cachedQueryOutcome = {
      expiresAt: Date.now() + 10_000,
      result,
    };
    return result;
  }
}

let cachedHealthVerify: {
  expiresAt: number;
  result: PostHogVerificationResult;
} | null = null;

export async function verifyPostHogConnection(options?: {
  sendTestEvent?: boolean;
  distinctId?: string;
  config?: PostHogConfig;
  bypassCache?: boolean;
}): Promise<PostHogVerificationResult> {
  const config = options?.config ?? resolvePostHogConfig();
  const sendTestEvent = Boolean(options?.sendTestEvent);

  if (!sendTestEvent && !options?.bypassCache && cachedHealthVerify && cachedHealthVerify.expiresAt > Date.now()) {
    return cachedHealthVerify.result;
  }

  const verifiedAt = new Date().toISOString();
  const distinctId = (options?.distinctId || '').trim() || 'medpilot-healthcheck';

  let captureOk = false;
  let captureError: string | null = null;
  let testEventSent = false;

  if (!config.captureConfigured) {
    captureError = 'POSTHOG_API_KEY is not set in server Secrets.';
  } else if (config.captureKeyHint) {
    captureError = config.captureKeyHint;
  } else {
    try {
      const flagsRes = await fetch(`${config.captureHost}/flags/?v=2`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          api_key: config.apiKey,
          distinct_id: distinctId,
        }),
        signal: AbortSignal.timeout(6_000),
      });
      const flagsJson = (await flagsRes.json().catch(() => null)) as {
        detail?: string;
        error?: string;
        errorsWhileComputingFlags?: boolean;
      } | null;

      if (!flagsRes.ok) {
        captureError =
          flagsJson?.detail ||
          flagsJson?.error ||
          `PostHog capture key check returned HTTP ${flagsRes.status}.`;
      } else if (sendTestEvent) {
        const cap = await capturePostHogEvent(
          {
            event: 'posthog_connection_verified',
            distinctId,
            timestamp: verifiedAt,
            properties: { source: 'admin_console_verify' },
          },
          config,
        );
        captureOk = cap.sent;
        testEventSent = cap.sent;
        captureError = cap.error ?? null;
      } else {
        captureOk = true;
      }
    } catch (err) {
      captureError =
        err instanceof Error ? err.message : 'Unable to reach PostHog capture endpoint.';
    }
  }

  let queryOk = false;
  let queryError: string | null = null;
  let totalEvents30d: number | null = null;
  let uniqueUsers30d: number | null = null;

  if (!config.queryConfigured) {
    queryError = config.projectId
      ? 'POSTHOG_PERSONAL_API_KEY is not set in server Secrets.'
      : config.personalApiKey
        ? 'POSTHOG_PROJECT_ID is not set in server Secrets.'
        : 'POSTHOG_PROJECT_ID and POSTHOG_PERSONAL_API_KEY are not set in server Secrets.';
  } else if (config.queryKeyHint) {
    queryError = config.queryKeyHint;
  } else {
    const queryResult = await fetchPostHogAnalyticsSummary({
      forceRefresh: true,
      config,
    });
    if (queryResult && !queryResult.queryError) {
      queryOk = true;
      totalEvents30d = queryResult.totalEvents30d;
      uniqueUsers30d = queryResult.uniqueUsers30d;
    } else {
      queryError = queryResult?.queryError || 'PostHog HogQL query failed.';
    }
  }

  const result: PostHogVerificationResult = {
    verifiedAt,
    captureConfigured: config.captureConfigured,
    queryConfigured: config.queryConfigured,
    captureHost: config.captureHost,
    apiHost: config.apiHost,
    projectIdSet: Boolean(config.projectId),
    captureOk,
    captureError,
    queryOk,
    queryError,
    totalEvents30d,
    uniqueUsers30d,
    testEventSent,
  };

  if (!sendTestEvent) {
    cachedHealthVerify = {
      expiresAt: Date.now() + 15_000,
      result,
    };
  }

  return result;
}

