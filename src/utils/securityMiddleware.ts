import crypto from 'node:crypto';
import type { CookieOptions, Request } from 'express';

export const SAFE_GENERIC_SERVER_ERROR = 'Something went wrong. Please try again.';
export const DEFAULT_JSON_BODY_LIMIT = '256kb';
export const LARGE_JSON_BODY_LIMIT = '4mb';

export const LARGE_JSON_ROUTE_PREFIXES = [
  '/api/admin/modules',
  '/api/admin/tests',
  '/api/admin/tests/generate-from-modules',
  '/api/payments/selar/gmail-sync',
] as const;

/**
 * Only non-score, non-completion client telemetry is accepted from /api/analytics/track.
 * Scores, completions, and purchase flags are strictly derived server-side.
 */
export const CLIENT_ALLOWED_ANALYTICS_EVENTS = new Set<string>([
  'module_opened',
  'case_started',
  'page_viewed',
]);

export function resolveJsonBodyLimitForPath(pathname: string): string {
  const normalized = (pathname || '').trim();
  for (const prefix of LARGE_JSON_ROUTE_PREFIXES) {
    if (normalized === prefix || normalized.startsWith(`${prefix}/`)) {
      return LARGE_JSON_BODY_LIMIT;
    }
  }
  return DEFAULT_JSON_BODY_LIMIT;
}

export function sanitizeHttpErrorMessage(
  statusCode: number,
  rawMessage?: string | null,
  fallback = SAFE_GENERIC_SERVER_ERROR,
): string {
  if (statusCode >= 500 || !Number.isFinite(statusCode)) {
    return SAFE_GENERIC_SERVER_ERROR;
  }
  const trimmed = typeof rawMessage === 'string' ? rawMessage.trim() : '';
  return trimmed || fallback;
}

/**
 * Bounded in-memory cache with per-entry TTL expiration and deterministic LRU eviction.
 */
export class BoundedTtlCache<V> {
  private readonly store = new Map<string, { value: V; expiresAt: number }>();
  private readonly maxSize: number;
  private readonly nowFn: () => number;

  constructor(options?: { maxSize?: number; nowFn?: () => number }) {
    this.maxSize = Math.max(1, Math.floor(options?.maxSize ?? 2000));
    this.nowFn = options?.nowFn ?? (() => Date.now());
  }

  get size(): number {
    return this.store.size;
  }

  get(key: string): V | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= this.nowFn()) {
      this.store.delete(key);
      return undefined;
    }
    // Refresh LRU order
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  set(key: string, value: V, ttlMs: number): void {
    const now = this.nowFn();
    if (this.store.has(key)) {
      this.store.delete(key);
    }
    if (this.store.size >= this.maxSize) {
      this.pruneExpired(now);
    }
    while (this.store.size >= this.maxSize) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey === undefined) break;
      this.store.delete(oldestKey);
    }
    this.store.set(key, {
      value,
      expiresAt: now + Math.max(1, Math.floor(ttlMs)),
    });
  }

  delete(key: string): boolean {
    return this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
  }

  entries(): Array<[string, V]> {
    const now = this.nowFn();
    const out: Array<[string, V]> = [];
    for (const [key, entry] of this.store.entries()) {
      if (entry.expiresAt <= now) {
        this.store.delete(key);
        continue;
      }
      out.push([key, entry.value]);
    }
    return out;
  }

  pruneExpired(nowOverride?: number): number {
    const now = nowOverride ?? this.nowFn();
    let purged = 0;
    for (const [key, entry] of this.store.entries()) {
      if (entry.expiresAt <= now) {
        this.store.delete(key);
        purged += 1;
      }
    }
    return purged;
  }
}

export interface CookieStoredSessionPayload {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  expiresIn: number;
}

export const SESSION_COOKIE_NAME = 'medpilot_session';

export function deriveSessionCookieKey(secret: string): Buffer {
  return crypto.createHash('sha256').update(secret, 'utf8').digest();
}

export function encryptSessionCookieValue(
  payload: CookieStoredSessionPayload,
  key: Buffer,
): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${ciphertext.toString('base64url')}`;
}

export function decryptSessionCookieValue(
  rawCookie: string | undefined | null,
  key: Buffer,
): CookieStoredSessionPayload | null {
  if (!rawCookie || typeof rawCookie !== 'string') return null;
  const parts = rawCookie.trim().split('.');
  if (parts.length !== 3) return null;
  try {
    const iv = Buffer.from(parts[0], 'base64url');
    const tag = Buffer.from(parts[1], 'base64url');
    const ciphertext = Buffer.from(parts[2], 'base64url');
    if (iv.length !== 12 || tag.length !== 16 || ciphertext.length === 0) {
      return null;
    }
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString(
      'utf8',
    );
    const parsed = JSON.parse(decrypted) as Partial<CookieStoredSessionPayload>;
    if (
      typeof parsed.accessToken !== 'string' ||
      !parsed.accessToken.trim() ||
      typeof parsed.refreshToken !== 'string' ||
      !parsed.refreshToken.trim()
    ) {
      return null;
    }
    return {
      accessToken: parsed.accessToken.trim(),
      refreshToken: parsed.refreshToken.trim(),
      expiresAt: typeof parsed.expiresAt === 'number' && Number.isFinite(parsed.expiresAt) ? parsed.expiresAt : 0,
      expiresIn: typeof parsed.expiresIn === 'number' && Number.isFinite(parsed.expiresIn) ? parsed.expiresIn : 3600,
    };
  } catch {
    return null;
  }
}

export function isHttpsRequest(req: Pick<Request, 'secure' | 'headers'>): boolean {
  if (req.secure) return true;
  const rawProto = req.headers['x-forwarded-proto'];
  const protoStr = Array.isArray(rawProto) ? rawProto[0] : rawProto;
  if (typeof protoStr === 'string') {
    const first = protoStr.split(',')[0]?.trim().toLowerCase();
    if (first === 'https') return true;
  }
  const rawOrigin = req.headers.origin;
  if (typeof rawOrigin === 'string' && rawOrigin.trim().toLowerCase().startsWith('https://')) {
    return true;
  }
  return false;
}

export function buildSessionCookieOptions(
  req: Pick<Request, 'secure' | 'headers'>,
  maxAgeMs = 1000 * 60 * 60 * 24 * 30,
): CookieOptions & { partitioned?: boolean } {
  const https = isHttpsRequest(req);
  return {
    httpOnly: true,
    secure: https,
    sameSite: https ? 'none' : 'lax',
    ...(https ? { partitioned: true } : {}),
    path: '/',
    maxAge: maxAgeMs,
  };
}

export function isValidCookieMutationCsrf(req: Pick<Request, 'headers'>): boolean {
  const requestedWith = String(req.headers['x-requested-with'] || '').trim();
  if (requestedWith === 'MedPilotAI') {
    return true;
  }
  const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    ?.trim()
    .toLowerCase();
  const originHeader = String(req.headers.origin || '').trim();
  if (originHeader && hostHeader) {
    try {
      const originHost = new URL(originHeader).host.toLowerCase();
      if (originHost === hostHeader) return true;
    } catch {
      return false;
    }
  }
  const refererHeader = String(req.headers.referer || '').trim();
  if (refererHeader && hostHeader) {
    try {
      const refHost = new URL(refererHeader).host.toLowerCase();
      if (refHost === hostHeader) return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function sanitizeSafeHref(rawUrl: string | undefined | null): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  // Allow clean relative paths & hash fragments
  if (
    (trimmed.startsWith('/') && !trimmed.startsWith('//')) ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('?')
  ) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    const protocol = parsed.protocol.toLowerCase();
    if (protocol === 'http:' || protocol === 'https:' || protocol === 'mailto:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function extractTrustedClientIp(req: Pick<Request, 'ip' | 'socket'>): string {
  const ip = typeof req.ip === 'string' && req.ip.trim() ? req.ip.trim() : '';
  if (ip) return ip;
  const remote = req.socket?.remoteAddress;
  return typeof remote === 'string' && remote.trim() ? remote.trim() : 'unknown';
}
