# Med Pilot AI — Pre-Launch Security, Reliability & Bug Audit

> **Scope Note:** Automated offensive hacking or stress-testing tools cannot be implemented or run against the application. Instead, this document summarizes a thorough manual audit of the backend (`server.ts`), frontend (`src/`), payment logic, Firestore security rules (`firestore.rules`), and runtime configuration (`package.json`, `.env.example`), listing verified vulnerabilities, reliability bugs, and pre-launch checks ordered by priority.

---

## Priority 1 — Launch Blockers (Fix Before Opening to Real Users)

### 1. Unauthenticated Module Pricing Modification
- **Where:** `server.ts` (lines `1088–1131`), `src/services/api.ts` (lines `1051–1089`)
- **What is wrong:** `POST /api/modules/pricing` and `DELETE /api/modules/pricing/:moduleId` do not verify who is calling them. Anyone on the internet can send a request to mark paid modules as free (`isPaid: false`, `creditCost: 0`), inflate credit prices, or delete pricing overrides.
- **Impact:** Any visitor can unlock paid curriculum modules for free or disrupt pricing for all other learners.
- **How to fix:**
  1. Require `authenticateMedPilotRequest(req, { fresh: true })` and verify `user.isAdmin === true` on both `POST /api/modules/pricing` and `DELETE /api/modules/pricing/:moduleId`.
  2. Update `pushModulePricingToServer` and `deleteModulePricingFromServer` in `src/services/api.ts` to include the signed-in administrator's `Authorization: Bearer <token>` header.

### 2. Unauthenticated Streak & Reputation Read/Write
- **Where:** `server.ts` (lines `1219–1310`), `src/utils/streakAndReputationStore.ts` (lines `186–247`)
- **What is wrong:** `GET /api/reputation-streak` and `POST /api/reputation-streak/sync` have no authentication and trust the `userId`, `email`, and full `bucket` payload sent by the caller.
- **Impact:** Anyone who knows or guesses a user ID or email can read another user's streak/location history or overwrite their `rareCredits`, `regularCredits`, `currentStreak`, and `longestStreak` values with arbitrary numbers.
- **How to fix:**
  1. Require `authenticateMedPilotRequest(req)` on both routes and derive the user identity exclusively from the verified session (`user.id`, `user.email`) rather than query/body parameters.
  2. Move daily streak claim validation and rare/regular credit increments to a server-side endpoint (`POST /api/reputation-streak/claim`) instead of trusting a client-merged `bucket` object.
  3. Update `fetchReputationBucketFromServer` and `pushReputationBucketToServer` in `src/utils/streakAndReputationStore.ts` to send the `Authorization: Bearer <token>` header.

### 3. Unauthenticated Practice Test Questions & Answer Key Exposure
- **Where:** `server.ts` (lines `5037–5088`)
- **What is wrong:** `GET /api/tests/seeded` and `GET /api/tests/seeded/:testId` require no login and ignore whether a test is paid (`found.isPaid`). For untimed tests (`!found.isTimed`), the endpoint returns the full question bank, `correctIndex`, and `explanation` upfront to any caller.
- **Impact:** Paid tests and answer keys can be retrieved directly from the server without signing in or spending credits.
- **How to fix:**
  1. Require `authenticateMedPilotRequest(req)` on `/api/tests/seeded/:testId`.
  2. Check server-side purchase/entitlement status before returning questions for any test where `isPaid` is true.
  3. Omit `correctIndex` and `explanation` when delivering test questions, and grade/reveal answers server-side only after the user submits their attempt.

### 4. Client-Trusted Credit Deductions & Browser-Only Paywalls
- **Where:** `server.ts` (lines `6163–6206`, `6244`, `6543`, `6599`), `src/services/api.ts` (lines `444–574`), `src/utils/modulesStore.ts` (lines `482–564`), `src/utils/practiceTestsStore.ts` (lines `653–745`)
- **What is wrong:**
  - In `POST /api/credits/chat-charge` (`server.ts:6163–6188`), the server trusts `remoteCharged` and `remoteCreditsBefore` supplied by the browser. If a client reports `remoteCharged >= 1`, the server skips deducting from the user's server credit ledger while returning `200 OK`.
  - Module and local test purchases (`purchaseModuleLocally`, `purchaseStoredPracticeTest`) and `localModuleDeduction` (`server.ts:6192, 6244, 6543`) are stored only in browser `localStorage` and forwarded by the client.
  - Seeded curriculum content and seeded practice tests are bundled directly inside frontend JavaScript files, meaning paywall gates on bundled items are enforced only in the browser UI.
- **Impact:**
  - **User experience bug:** If a user switches browsers/devices or clears browser data, their locally unlocked modules, local test purchases, and local module credit deductions disappear.
  - **Billing bypass:** Client-supplied `remoteCharged` or `localModuleDeduction` values can be altered to avoid deducting Selar/server credits, and bundled module/test content can be read from client assets without paying.
- **How to fix:**
  1. Move `module_unlock` and `test_unlock` purchases into the authoritative server credit ledger (`.medpilot-credit-ledger.json` / database) so unlocks persist across devices and cannot be altered in `localStorage`.
  2. Proxy `chat.send` through `server.ts` (or verify upstream profile credit changes strictly on the server before and after chat calls) instead of trusting client-reported `remoteCharged`.
  3. Serve paid module content and paid tests exclusively from authenticated server endpoints after confirming server-side entitlement, rather than bundling paid items in client JavaScript.

### 5. Ephemeral Local JSON File Storage & Silent Save Failures
- **Where:** `server.ts` (lines `1031–1495`, plus `.medpilot-*.json` store writers across `server.ts`)
- **What is wrong:** Nine core application datasets are stored as local JSON files on container disk:
  - `.medpilot-selar-payments.json` (Selar orders, receipts, and credited purchases)
  - `.medpilot-credit-ledger.json` (server-side credit spend ledger)
  - `.medpilot-reputation-streak.json` (daily streaks and reputation points)
  - `.medpilot-admin-users.json` (user directory, overrides, and deleted-account tombstones)
  - `.medpilot-user-activity.json` (module and test completion records)
  - `.medpilot-analytics-events.json` (analytics events and attempt logs)
  - `.medpilot-module-pricing.json` (module pricing overrides)
  - `.medpilot-pharmacy-cases.json` (community/daily case pool and unlock states)
  - `.medpilot-release-notices.json` (admin release pop-ups and user dismissals)
  Additionally, all `write*` functions silently swallow filesystem errors (`// Ignore read-only fs errors`).
- **Impact:** On Cloud Run or any multi-instance/containerized host, local disk files are wiped on redeploys or container restarts and are not shared between instances. Real users can lose purchased credits, streaks, case unlocks, and account updates without any error logged.
- **How to fix:**
  1. Before scaling beyond a single instance or launching broadly, migrate these stores to a shared persistent database (for example, Firestore via `firebase-admin` on the server, or a managed SQL/PostgreSQL database).
  2. Until migration is complete, configure production hosting for a single instance with a persistent volume mount and log filesystem write failures loudly instead of catching them silently.

---

## Priority 2 — Medium Security & Reliability Hardening

### 6. Missing Rate Limiting, Reverse-Proxy Trust & Connection Caps
- **Where:** `server.ts` (lines `390–398`, `1510`, `7192–7257`)
- **What is wrong:**
  - Express has no rate limiting on authentication routes (`/api/auth/signin`, `/api/auth/signup`), AI generation routes (`/api/ai/*`, `/api/admin/tests/generate-from-modules`), receipt submission (`/api/payments/selar/submit-receipt`), or webhooks.
  - `app.set('trust proxy', 1)` is not configured, so behind a reverse proxy like Cloud Run, `req.ip` reflects the proxy rather than the caller's IP.
  - The Server-Sent Events stream (`/api/release-notices/stream`) adds connections to `releaseNoticeSubscribers` with no maximum connections per user or global cap.
- **Impact:** Vulnerable to brute-force login attempts, signup spam, automated Gemini API cost spikes, and server memory/socket exhaustion from excessive open SSE connections.
- **How to fix:**
  1. Add `app.set('trust proxy', 1)`.
  2. Add per-IP and per-user rate limiting (e.g., `express-rate-limit`) with strict thresholds on auth, AI chat/test generation, and receipt submission routes.
  3. Cap active SSE connections per `userId` (e.g., max 3–5 tabs, closing the oldest stream when exceeded).

### 7. Missing HTTP Security Headers & Exposed Framework Header
- **Where:** `server.ts` (line `390`)
- **What is wrong:** Express leaves `X-Powered-By: Express` enabled and does not set protective response headers (`X-Content-Type-Options`, `Strict-Transport-Security`, `Referrer-Policy`, `Permissions-Policy`, or `Content-Security-Policy`).
- **Impact:** Minor information disclosure and weaker browser-level defense against MIME sniffing or unexpected script execution if a rendering flaw is ever introduced.
- **How to fix:** Call `app.disable('x-powered-by')` and configure security headers (e.g., via `helmet` with CSP and `frame-ancestors` tailored to your hosting domain / embedded preview requirements).

### 8. Global 4 MB JSON Limit & Raw Error Message Forwarding
- **Where:** `server.ts` (lines `392–398`, `2975`, `3178`, `3472`, `3736`)
- **What is wrong:** `express.json({ limit: '4mb' })` applies to every route rather than only large upload/generation routes, and several `catch` blocks return raw `err.message` strings directly in JSON responses.
- **Impact:** Increases memory overhead on unauthenticated endpoints and can occasionally leak internal stack/upstream/network details to clients.
- **How to fix:** Lower the default `express.json` limit (e.g., `100kb`), apply a larger limit only to admin module/test generation routes, log full `err` details server-side, and return generic safe error messages to clients.

### 9. Webhook Secret Accepted via URL Query String
- **Where:** `src/utils/selarPayments.ts` (lines `323–328`), `server.ts` (lines `3596`, `3779`)
- **What is wrong:** `verifySelarWebhookAuth` accepts the shared `SELAR_WEBHOOK_SECRET` in the URL query string (`?token=...`) in addition to request headers/HMAC signatures.
- **Impact:** Secrets placed in query strings are routinely recorded in reverse-proxy logs, browser/tool histories, and Google Apps Script execution logs.
- **How to fix:** Send the secret via the `x-selar-webhook-secret` or `Authorization: Bearer` header (or HMAC signature header) in Selar and Google Apps Script, then deprecate and remove `?token=` query authentication.

### 10. Session Tokens Stored in Browser `localStorage`
- **Where:** `src/services/api.ts` (lines `182–220`)
- **What is wrong:** `medpilot-auth-session` saves raw `accessToken` and `refreshToken` strings in `localStorage`.
- **Impact:** Any third-party script or future cross-site scripting flaw on the same origin could read long-lived session tokens directly.
- **How to fix:** Enforce a strict Content-Security-Policy, keep all user-facing markdown/HTML rendering strictly sanitized, and consider moving refresh/access tokens into `HttpOnly; Secure; SameSite=Lax` cookies handled by `server.ts`.

### 11. Unauthenticated PostHog Diagnostic Metrics in `/api/health`
- **Where:** `server.ts` (lines `400–441`)
- **What is wrong:** Any unauthenticated caller can request `/api/health?verifyPosthog=1` to trigger live HogQL queries against PostHog and read back `totalEvents30d`, `uniqueUsers30d`, and error messages.
- **Impact:** Exposes internal usage metrics and lets anonymous callers trigger outbound PostHog API queries.
- **How to fix:** Keep `GET /api/health` minimal (`{ ok: true, status: 'healthy' }`) for public uptime checks and move `?verifyPosthog=1` and detailed telemetry diagnostics behind an admin-authenticated endpoint.

### 12. Client-Trusted Activity & Analytics Score Reporting
- **Where:** `server.ts` (lines `1645–1674`, `5137–5220`)
- **What is wrong:** `POST /api/user-activity/sync` and `POST /api/analytics/track` accept self-reported test scores, completion percentages, and pass statuses directly from the client without checking server-graded results.
- **Impact:** A user can submit fabricated `100%` scores or completed module metrics into their profile history and admin analytics dashboards.
- **How to fix:** Compute and record module quiz and practice test scores directly on the server when answers are submitted, and restrict `/api/user-activity/sync` from overwriting authoritative scores.

### 13. Unbounded In-Memory Token Cache
- **Where:** `server.ts` (lines `1731`, `1867–1870`)
- **What is wrong:** `verifiedTokenCache` stores hashed tokens in an in-memory `Map` with a 45-second TTL, but expired entries are only deleted if the same token is re-checked later. There is no periodic cleanup or max-size cap.
- **Impact:** Under high user traffic or many distinct tokens, memory usage can grow continuously over long server uptimes.
- **How to fix:** Add a size limit (evicting oldest entries when exceeded) or a periodic sweep to prune expired entries.

---

## Priority 3 — Pre-Launch Configuration & Operational Checks

1. **Verify Selar Live Mode Environment Variables (`src/utils/selarPayments.ts:186–192`, `server.ts:3478–3586`):**
   - If `SELAR_MODE` is anything other than `"live"`, OR if any of `SELAR_BASIC_URL`, `SELAR_STANDARD_URL`, or `SELAR_PREMIUM_URL` is missing/invalid, the server stays in `"test"` mode where `POST /api/payments/selar/test-complete` awards free test credits. Confirm all 4 variables are set in production secrets and that `"test"` mode returns `403` before opening signups.
2. **Hardcoded Bootstrap Admin Email (`firestore.rules:31–36`, `src/lib/firebase.ts:14`):**
   - `anthonyteslajnr@gmail.com` is hardcoded as the bootstrapped Firebase admin in both `firestore.rules` and `src/lib/firebase.ts`. If ownership changes or you add team admins, update the `admins` collection / rules and redeploy `firestore.rules`.
3. **Firestore Modules Visibility (`firestore.rules`):**
   - Uploaded `.md` curriculum modules stored in Firestore are currently restricted to admins for AI test generation. Confirm whether learners should only see bundled/Lovable modules or if custom Firestore modules should also be published for student read access.
4. **Production Build & Node Version (`package.json:8–9`):**
   - `"start": "node server.ts"` relies on Node.js native TypeScript type-stripping (requires Node `>= 22.18`; current environment is `v22.24.0`). Ensure your production host runs Node 22.24+ and runs `npm run build` prior to startup so `dist/index.html` exists.
5. **Backups & Secret Rotation:**
   - Enable automated Firestore backups/point-in-time recovery, and rotate `SELAR_WEBHOOK_SECRET`, `GEMINI_API_KEY`, and `POSTHOG_PERSONAL_API_KEY` if any were shared or tested during development.

---

## Verified Safeguards Already Working Well

- **Clean Frontend Rendering:** No raw HTML injection sinks (`dangerouslySetInnerHTML`, `innerHTML`) or dynamic code execution (`eval`, `new Function`) exist in `src/` or `server.ts`; markdown rendering (`MarkdownLessonContent.tsx`) validates `http`/`https` links and uses safe React elements.
- **Clean Dependency Tree:** Dependency audit reported 0 known package advisories across installed dependencies.
- **Firestore Security Rules (`firestore.rules`):** Uses default-deny catch-all rules, requires verified email + admin membership (`isAdmin()`), validates strict field allow-lists/types/lengths, and enforces immutable `ownerUid` and `createdAt` fields.
- **Payment Anti-Replay & Concurrency Protections (`src/utils/selarPayments.ts`, `server.ts`):** Uses constant-time signature/secret comparison, an authoritative server-side credit pack catalog (`resolveAuthoritativePack`), processed receipt deduplication (`processedSelarReceipts`), and per-user/per-order async serialization (`runSerialized`) to prevent double-crediting race conditions.
- **Secret Isolation:** `GEMINI_API_KEY`, `POSTHOG_PERSONAL_API_KEY`, and `SELAR_WEBHOOK_SECRET` stay strictly on the Express backend and are never exposed as `VITE_` client environment variables.
