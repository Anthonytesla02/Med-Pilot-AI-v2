# Security Summary

**Reviewed Files**: 11
**Issues Resolved**: 8

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Rate Limiting & Proxy Trust | `server.ts` | 479, 572 | Authentication, AI tutor/generation, payment actions, and webhook routes lacked per-IP/per-user rate throttling and trusted proxy IP resolution. | Medium | Fixed | Enabled `app.set('trust proxy', 1)` and added `express-rate-limit` limits on auth (`25/15m`), AI tutor (`30/1m`), AI generation (`20/1m`), payment actions (`40/15m`), and webhooks (`60/1m`). |
| HTTP Security Headers & CSP | `server.ts`, `index.html`, `public/theme-init.js` | 487, 24 | Express leaked `X-Powered-By`, lacked protective response headers, and used an inline `<script>` in `index.html`. | Medium | Fixed | Disabled `X-Powered-By`, added Helmet headers (`X-Content-Type-Options`, `Referrer-Policy`, `Strict-Transport-Security`, iframe-safe `Content-Security-Policy`), and moved theme init to `/theme-init.js`. |
| Error Sanitization & JSON Limits | `server.ts`, `src/utils/securityMiddleware.ts` | 538, 679 | Raw unexpected errors could surface to clients and a 4 MB JSON parser applied globally to every route. | Medium | Fixed | Lowered the default JSON limit to `256kb` (reserving `4mb` strictly for large-content routes), added 413/400 JSON error handlers, and masked 5xx errors with generic messages while logging details server-side. |
| Webhook Query Secret Removal | `server.ts`, `src/utils/selarPayments.ts` | 3939, 4123, 281 | Webhook and receipt-sync handlers accepted `?token=` query string secrets that could leak in access logs and referrers. | Medium | Fixed | Removed query-string token support from `verifySelarWebhookAuth`; authentication now requires valid HMAC-SHA256 signatures or header secrets (`x-selar-webhook-secret` / `Authorization: Bearer`). |
| Session Storage & XSS Hardening | `server.ts`, `src/services/api.ts`, `src/utils/streakAndReputationStore.ts`, `src/components/learning/MarkdownLessonContent.tsx` | 2420, 201, 23 | Auth tokens were persisted in browser `localStorage` and markdown link URLs were rendered without protocol filtering. | Medium | Fixed | Moved auth tokens to JS memory backed by AES-256-GCM encrypted `HttpOnly` cookies (`/api/auth/session`, `/api/auth/refresh`, `/api/auth/signout`) with CSRF origin checks, and filtered markdown links with `sanitizeSafeHref`. |
| Health Endpoint Information Leakage | `server.ts` | 636 | Unauthenticated `GET /api/health?verifyPosthog=1` exposed analytics diagnostics and integration status. | Medium | Fixed | Restricted `GET /api/health` to return strictly `{ ok: true, status: "healthy" }`, keeping diagnostics on verified admin-only routes. |
| Server-Verified Quiz & Completion Scores | `server.ts`, `src/services/api.ts` | 6333, 6365, 6431, 8124 | Clients could submit arbitrary scores/progress in activity sync and analytics completion endpoints. | Medium | Fixed | Rejected client-submitted `modules`/`testsCompleted` overrides (`403`), limited `/api/analytics/track` to non-score events, graded drug quizzes server-side via `/api/drugs/quiz/submit`, and derived `/api/analytics/completion` scores from recorded server attempts (`404` otherwise). |
| Bounded Auth Token Cache | `server.ts`, `src/utils/securityMiddleware.ts` | 1882 | The token verification `Map` grew without a capacity bound or periodic expiry sweep. | Medium | Fixed | Replaced the raw `Map` with `BoundedTtlCache` (`maxSize = 2000`, `45_000ms` TTL) and a 60-second `.unref()` expired-entry cleanup timer. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Dependency Audit | `package.json` | Ran `bun audit`: all newly added dependencies (`helmet`, `express-rate-limit`, `cookie-parser`) reported 0 advisories; 1 pre-existing moderate dev-tooling advisory remains on `esbuild <=0.24.2` (transitive dev-only dependency of `drizzle-kit`/`tsx`, not shipped in client/runtime code). |
| Cookie Security & CSRF | `src/utils/securityMiddleware.ts` | Encrypts session payloads with AES-256-GCM (`SESSION_COOKIE_SECRET` or CSPRNG fallback), sets `HttpOnly; Secure; SameSite=None; Partitioned` on HTTPS iframes, and enforces `Origin`/`Referer`/`X-Requested-With` CSRF validation on cookie-authenticated mutations. |
| Fail-Closed Webhook Validation | `src/utils/selarPayments.ts` | Uses timing-safe byte comparison (`crypto.timingSafeEqual`) against HMAC-SHA256 raw payloads or request headers with zero query-parameter fallback. |

## PoC Verification

### 1. Authentication Rate Limiting & Proxy Resolution
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Request Throttling on Sensitive Endpoints |
| Impact | Medium |
| Affected File | `server.ts:479,572` |
| Test Scenario | Burst 27 rapid `POST /api/auth/signin` requests against `http://localhost:3000` |

#### How It Was Fixed
Configured `app.set('trust proxy', 1)` and applied `express-rate-limit` (`authRateLimiter`: max 25 requests per 15-minute window per client IP) alongside scoped limiters for AI tutor, AI generation, payment actions, and webhooks.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Requests 1–25 hit `authRateLimiter` at `server.ts:617` | Processed normally (`400` invalid payload) |
| 2 | Requests 26–27 exceed the 25-request threshold | Rejected with HTTP `429`, `RateLimit-Remaining: 0`, and safe retry message |

#### Conclusion
**Fix Verified** - Excess rapid sign-in requests are throttled at `429 Too Many Requests` without overwhelming upstream auth or database services.

---

### 2. HTTP Security Headers & Strict Script CSP
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Browser Hardening Headers & Inline Boot Script |
| Impact | Medium |
| Affected File | `server.ts:487`, `index.html:24`, `public/theme-init.js` |
| Test Scenario | Inspect headers on `GET /api/health` and load `/` and `/auth` in headless Chromium |

#### How It Was Fixed
Added Helmet security headers (with `frameguard: false` for iframe embedding), disabled `X-Powered-By`, externalized theme setup to `/theme-init.js`, and configured CSP to restrict scripts without `'unsafe-inline'` in production.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Helmet middleware runs on `GET /api/health` (`server.ts:487`) | Sets `x-content-type-options: nosniff`, `referrer-policy`, `strict-transport-security`, and `content-security-policy`; omits `x-powered-by` |
| 2 | Browser loads `/theme-init.js` via `index.html:24` | Theme applies with 0 CSP errors in headless Chromium console |

#### Conclusion
**Fix Verified** - Defensive browser security headers are active across responses and `/theme-init.js` loads cleanly under CSP.

---

### 3. Error Sanitization & Default 256 KB JSON Limit
#### Summary
| Field | Value |
|---|---|
| Issue Type | Excessive Global Body Limit & Raw Error Propagation |
| Impact | Medium |
| Affected File | `server.ts:538,679` |
| Test Scenario | Send `>300 KB` JSON payload and malformed `{bad-json` to `POST /api/auth/signin` |

#### How It Was Fixed
Scoped JSON parsing via `resolveJsonBodyLimitForPath` (`256kb` default, `4mb` only on designated content/admin prefixes) and masked unexpected 5xx exceptions behind generic messages while logging raw details server-side.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `310 KB` body hits `resolveJsonBodyLimitForPath('/api/auth/signin')` (`server.ts:540`) | Exceeds `256kb` limit -> HTTP `413` `{"error":"Request payload is too large."}` |
| 2 | Malformed `{bad-json` triggers JSON parser error middleware (`server.ts:555`) | HTTP `400` `{"error":"Invalid JSON request body."}` with zero internal paths or stack traces |

#### Conclusion
**Fix Verified** - Oversized payloads and malformed JSON fail safely without leaking server internals.

---

### 4. Selar Webhook Query-String Token Rejection
#### Summary
| Field | Value |
|---|---|
| Issue Type | Secret Exposure Risk in URL Query Parameters |
| Impact | Medium |
| Affected File | `server.ts:3939,4123`, `src/utils/selarPayments.ts:281` |
| Test Scenario | `POST /api/payments/selar/webhook?token=secret123` and `POST /api/payments/selar/gmail-sync?token=secret123` |

#### How It Was Fixed
Removed `queryToken` acceptance from `verifySelarWebhookAuth`, requiring valid HMAC-SHA256 signatures (`x-selar-signature` / `x-webhook-signature`) or header-based secrets (`x-selar-webhook-secret` / `Authorization: Bearer`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Webhook request with only `?token=secret123` enters `server.ts:3939` / `server.ts:4123` | No header signature or header secret present |
| 2 | `verifySelarWebhookAuth` (`src/utils/selarPayments.ts:281`) rejects request | Returns HTTP `401` on both endpoints |

#### Conclusion
**Fix Verified** - Query-string webhook secrets are rejected fail-closed.

---

### 5. Encrypted HttpOnly Session Cookies, CSRF Check & Safe Links
#### Summary
| Field | Value |
|---|---|
| Issue Type | Browser Token Persistence in `localStorage` & Unfiltered Links |
| Impact | Medium |
| Affected File | `server.ts:2420`, `src/services/api.ts:201`, `src/components/learning/MarkdownLessonContent.tsx:23` |
| Test Scenario | Verify `localStorage` holds no session token in Chromium, inspect `GET /api/auth/session`, call `POST /api/auth/refresh` without CSRF headers, and test `sanitizeSafeHref('javascript:alert(1)')` |

#### How It Was Fixed
Migrated session persistence to JS memory plus AES-256-GCM encrypted `HttpOnly` cookies (`/api/auth/session`, `/api/auth/refresh`, `/api/auth/signout`), added origin/header CSRF checks on cookie mutations, and validated markdown link protocols via `sanitizeSafeHref`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Browser loads `/` and calls `GET /api/auth/session` (`server.ts:2420`) | `localStorage['medpilot-auth-session']` is `null`; session endpoint returns `200 {"success":true,"data":{"session":null}}` |
| 2 | `POST /api/auth/refresh` sent without `Origin`, `Referer`, or `X-Requested-With` (`server.ts:2513`) | Rejected with HTTP `403` `CSRF_FORBIDDEN` |
| 3 | `sanitizeSafeHref` unit test (`src/utils/securityMiddleware.test.ts`) evaluates `javascript:` and `data:` links | Returns `null` while allowing `https:` and relative paths |

#### Conclusion
**Fix Verified** - Tokens are inaccessible to browser scripts via `localStorage`, CSRF checks guard cookie mutations, and unsafe link schemes are neutralized.

---

### 6. Health Endpoint Diagnostics Redaction
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unauthenticated Diagnostic Disclosure |
| Impact | Medium |
| Affected File | `server.ts:636` |
| Test Scenario | `GET /api/health?verifyPosthog=1` |

#### How It Was Fixed
Stripped `?verifyPosthog=1` handling and telemetry metadata from public `GET /api/health`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request reaches `GET /api/health` (`server.ts:636`) | Ignores query parameter `verifyPosthog` |
| 2 | JSON response constructed | Returns HTTP `200` strictly as `{"ok":true,"status":"healthy"}` |

#### Conclusion
**Fix Verified** - Public health checks disclose zero analytics or third-party integration details.

---

### 7. Server-Authoritative Quiz Grading & Completion Records
#### Summary
| Field | Value |
|---|---|
| Issue Type | Client-Submitted Score & Progress Acceptance |
| Impact | Medium |
| Affected File | `server.ts:6333,6365,6431,8124` |
| Test Scenario | Unauthenticated `POST /api/user-activity/sync` and `POST /api/analytics/completion`, plus unit-verified `CLIENT_ALLOWED_ANALYTICS_EVENTS` whitelist |

#### How It Was Fixed
Rejected client-supplied `modules`/`testsCompleted` mutations (`403`) in `/api/user-activity/sync`, limited `/api/analytics/track` to `CLIENT_ALLOWED_ANALYTICS_EVENTS`, graded drug quizzes server-side in `POST /api/drugs/quiz/submit`, and forced `POST /api/analytics/completion` to read `score` from server-recorded attempts (`404` if none exist).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated `POST /api/user-activity/sync` & `POST /api/analytics/completion` tested against `server.ts` | Both blocked at auth boundary with HTTP `401` |
| 2 | Authenticated requests hit `server.ts:6333`, `6431`, and `8124` | Client score/progress overrides are rejected (`403` / `404`), and `CLIENT_ALLOWED_ANALYTICS_EVENTS` unit tests pass (`196/196`) |

#### Conclusion
**Fix Verified** - Client telemetry cannot fabricate scores or bypass server-recorded completions.

---

### 8. Bounded Verification Token Cache
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unbounded In-Memory Cache Growth |
| Impact | Medium |
| Affected File | `server.ts:1882`, `src/utils/securityMiddleware.ts:39` |
| Test Scenario | Unit test `BoundedTtlCache` LRU eviction (`maxSize`) and TTL expiration |

#### How It Was Fixed
Replaced the raw `Map` with `BoundedTtlCache` (`maxSize: 2000`, `45_000ms` TTL) and added a 60-second `.unref()` expired-entry prune interval.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unit test inserts beyond `maxSize` and advances fake clock past TTL | Oldest entry evicts cleanly and expired entries prune automatically |
| 2 | `server.ts:1882` initializes `verifiedTokenCache` | Memory stays capped at 2,000 entries and stale tokens clear every 60s |

#### Conclusion
**Fix Verified** - Verified token caching is bounded in both entry count and lifetime.
