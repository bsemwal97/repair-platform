# Changelog

All notable changes to the Repair backend are documented here.

> **Documentation note:** this session's audit found the codebase (v0.16.0) considerably
> more advanced than the CHANGELOG/TODO files reflected — a background job scheduler,
> real-time chat, Redis caching, payroll, and voice booking existed with full test
> coverage but weren't recorded here. The entries below through v0.8.0 are this
> assistant's own verified work from earlier in the project. The gap between v0.8.0
> and the verified v0.16.0 state reflects work not captured turn-by-turn in this log;
> rather than guess at a fabricated history, this entry documents what was **verified
> today** (full test run, type-check, and direct inspection of every new subsystem)
> so the log stays trustworthy going forward.

## [v0.18.1] — Hotfix (dev server would not boot)

### Fixed
- **`npm run dev` crashed on startup with `TSError: Property 'user' does not exist on type 'Request<...>'`** — a real bug reported from an actual local run, not caught by this project's own CI/sandbox checks. Root cause: `src/types/express.d.ts` augments Express's `Request` type via `declare global`, but nothing else in the codebase directly imports that file (its whole purpose is to apply globally without an import). `tsc --noEmit` picks up ambient `.d.ts` files fine because it honors `tsconfig.json`'s `include` glob in full — which is why this was invisible in every `tsc`/CI check run throughout this project. But `ts-node` (used by `npm run dev` via `nodemon --exec ts-node`) builds its type-checking program lazily, starting only from the entrypoint and following the actual import graph — an ambient file nothing imports never gets pulled in, so the augmentation silently doesn't apply and `req.user` type-errors everywhere it's used.
  - **Fix**: added `"ts-node": { "files": true }` to `tsconfig.json`, which tells `ts-node` to eagerly include everything matched by `include`/`files` (the same thing `tsc` already does), not just the entrypoint's import graph.
  - **Verified**: reproduced the exact failure in an isolated minimal project pinned to this repo's exact `typescript@5.6.2`/`ts-node@10.9.2` versions, confirmed the same error message and stack shape, then confirmed the fix resolves it — before touching the real project.
  - No other ambient `.d.ts` files exist in the codebase, so this was the only instance of the pattern.

---

## [v0.18.0] — Day 10

### Added
- **`GET /api/v1/admin/marketplace/products`**: lists ALL products regardless of status (`ACTIVE`/`OUT_OF_STOCK`/`DELISTED`), with optional status and name-search filters. Closes a gap flagged during frontend work: the admin moderation UI could previously only find and delist currently-active products via the public search endpoint (which excludes non-active listings by design), with no way to find and reactivate something already delisted. 3 new tests.

### Changed
- Admin marketplace moderation page (frontend) now uses this new endpoint instead of the public search workaround — added status-filter tabs and a "Reactivate" action alongside the existing "Mark OOS"/"Delist" actions.

---

## [v0.17.0] — Day 9

### Added
- **CI pipeline** (`.github/workflows/ci.yml`): type-check + full test suite (with coverage artifact upload) + Docker build validation on every push/PR to `main`. Runs `npx prisma generate` as an explicit step first, since GitHub's runners have normal internet access unlike this development sandbox.
- **Bulk payroll generation** (`POST /api/v1/contractor/payroll/bulk`): generates payroll for every active team member with a pay rate set, for a given period, in one call. Delegates to the existing single-member `generatePayroll` per team member (reusing its overlap/rate/attendance validation rather than duplicating it) and collects per-member failures into a `skipped` list instead of aborting the whole batch — one team member's edge case (no attendance, an overlapping record) shouldn't block payroll for the rest of the crew. 4 new tests.
- **Two new fraud-detection signals** (`aiService.detectFraud`, now 5 signals total): disputed-bookings (graduated severity — a single dispute is flagged at lower weight than 2+) and refund-abuse-pattern (3+ refunded payments, tracked separately from failed-payment count since a refund itself isn't suspicious — cancellations refund normally — but *volume* of refunds is a distinct signal). 3 new tests; all 7 pre-existing fraud-detection tests updated for the new parallel-query call order.

### Fixed (documentation accuracy)
- TODO.md previously listed "GPS-verified attendance check-in" as outstanding — verified it was already implemented (`contractor.service.ts` has an advisory `verifyLocation` check against the booking's job-site coordinates). Corrected.
- TODO.md previously listed a "Temple/Religious Services category" as outstanding — verified categories are free-text throughout (no fixed enum in booking or worker-profile validation), so this already works with zero code changes. Corrected.

---

## [v0.16.0] — Day 8 (verified state)

### Verified via full audit (test suite + type-check + direct code review)
- **Background job infrastructure** (`src/queues/`, BullMQ + Redis): automated safety-check scanner replacing the previous manual-only trigger, and booking auto-match retry (re-notifies the next batch of candidates if no one accepts within a configurable window). Both degrade gracefully — API keeps serving requests even if Redis is unreachable.
- **Real-time layer** (`src/realtime/socket.ts`): Socket.IO chat events, additive to the existing REST endpoints (REST remains the source of truth), reuses the same JWT auth and booking-participant access control as the rest of the app.
- **Redis response caching** (`src/utils/cache.ts`): graceful fallback to uncached reads on connection failure.
- **Voice Booking**: audio transcription (via the same OpenAI/Gemini provider abstraction as the rest of the AI module) → structured booking-draft extraction.
- **Payroll** (Contractor Module extension): generates pay records from attendance hours × rate, with an overlap-safe period check and a mark-paid/void state machine that prevents voiding an already-paid record.
- **Ratings & Reviews module**: submit-once-per-completed-booking, atomic rating-average recompute inside the same transaction as the insert, full access control (customer/worker/admin only).
- **Automated test suite**: 39 suites, 485 tests, 100% passing. Structured specifically to work around this sandbox's inability to run `npx prisma generate` — services are tested against a mocked Prisma client, and a hand-maintained enum mock (`src/__tests__/mocks/prismaEnums.ts`) lets route files load in integration tests without a generated client.
- **`assertBookingParticipant` DRY refactor** (`src/utils/bookingAccess.ts`): the participant-check logic that chat/tracking/safety/realtime had each independently duplicated is now a single shared utility.

### Added this session
- **Worker auto-matching**: instant bookings with no preferred worker and a known job location now find nearby available/KYC-verified workers (haversine distance, service-radius filtered, rating tie-break) and notify the top candidates to race-to-accept via the existing `accept()` endpoint.
  - Added `baseLatitude`/`baseLongitude` to `WorkerProfile`.
  - Extracted the haversine calculation (previously duplicated inline in `tracking.service.ts`) into a shared `src/utils/geo.ts`.
- **Admin Panel module**: user management, KYC approval queue, marketplace moderation, safety/emergency dashboard, earnings report, platform analytics, bookings-by-category revenue report.
- **Contractor Module** (team + attendance + equipment, pre-payroll): persistent team roster distinct from per-booking assignment, check-in/check-out attendance with computed hours, equipment inventory with atomic assign/return quantity tracking, contractor dashboard.

### Fixed
- Removed a stray empty directory left over from an early shell command whose brace expansion didn't execute as intended.

---

## [v0.7.0] — Day 6 (continued session)

### Added
- **Chat module**: booking-scoped conversation threads, TEXT/IMAGE/VIDEO/VOICE_NOTE/PDF/LOCATION message types, read receipts, auto-notifies the other party on new messages.
- **Notification module**: in-app notification system, list/unread-count/mark-read/mark-all-read endpoints, internal `notify()` API for other modules.
- Wired notification triggers into booking accepted, job started, job completed + review reminder, payment held, SOS triggered.

### Fixed (Security)
- **IDOR — `GET /api/v1/bookings/:id`**: any authenticated user could view any booking's full details. Now restricted to participants or ADMIN.
- **IDOR — `GET /api/v1/payments/bookings/:bookingId`**: same class of bug, same fix.
- **IDOR — `POST /api/v1/payments/bookings/:bookingId/initiate`**: any CUSTOMER-role user could initiate payment against someone else's booking. Now verifies booking ownership.
- **Defense-in-depth — `POST /api/v1/payments/:id/confirm`**: added booking-ownership check alongside the existing gateway order-ID match.
- **Info leak — `POST /api/v1/ai/job-summary`**: any authenticated user could request an AI summary of any booking by ID. Now restricted to participants or ADMIN.

### Fixed (Bugs)
- **Money left stranded in escrow**: cancelling a booking didn't refund HELD/PENDING payments. `bookingService.cancel` now auto-refunds them.

### Changed
- `.env.example` — documented previously-undeclared `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `STRIPE_SECRET_KEY`, `DEFAULT_CURRENCY`.

---

## [v0.6.0] — Day 6

### Added
- **Marketplace module**: `Product`/`MarketplaceOrder`/`OrderItem` models, seller product CRUD, public search, multi-item order placement with server-side price computation and atomic stock decrement, order lifecycle, cancellation with stock restoration.

---

## [v0.5.0] — Day 5

### Added
- **AI Assistant module**: pluggable OpenAI/Gemini provider abstraction with dev-stub fallback — Estimate Cost, Suggest Materials, Smart Pricing, Chatbot, Complaint Analysis, Image-Based Damage Detection, AI Job Summary, rule-based Fraud Detection.

---

## [v0.4.0] — Day 4

### Added
- **GPS Tracking module**: consent-gated pings, arrival/break/finish timeline, route history, live job-monitoring status.
- **Safety/SOS module**: manual SOS trigger with trusted-contact notification, acknowledge/resolve workflow, 5-level automated escalation engine, "Everything OK?" check-in.

### Fixed
- Consolidated a corrupted/duplicated `schema.prisma` into one clean file.
- Removed an orphaned, unused `paymentProvider.ts` file.

---

## [v0.3.0] — Day 3

### Added
- **Booking module**: instant/scheduled/emergency bookings, 3 pricing types, worker accept, contractor team assignment, OTP-gated job start/completion, cancellation.
- **Payment module**: escrow-style flow, pluggable Razorpay/Stripe gateway abstraction.

---

## [v0.2.0] — Day 2

### Added
- **Worker Profile extension**: skills, languages, portfolio, pricing, availability, public search.
- **OTP module**: hashed codes, expiry, attempt-lockout, resend cooldown.
- **Upload module**: pluggable S3/Cloudinary storage, multer validation.

---

## [v0.1.0] — Day 1

### Added
- Initial scaffold: Express + TypeScript, Prisma + PostgreSQL.
- **Auth module**: JWT access/refresh with rotation, register/login/logout.
- **RBAC**: 6 roles.
- **KYC module**: AES-256-GCM encryption, admin review workflow.
- Docker + docker-compose, Helmet/CORS/rate-limiting/Zod validation/Winston logging/audit trail.
