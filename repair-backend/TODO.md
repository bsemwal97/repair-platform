# Repair Backend — TODO

Spec reference: original 10-phase brief (auth, worker profiles, bookings, GPS/safety, AI, marketplace, chat/notifications, contractor module, admin panel, testing/deployment).

**Note on this file's history:** an earlier session found the codebase considerably more advanced (v0.16.0, 17 modules, 485 passing tests) than prior documentation reflected, and rewrote this file against the verified actual state rather than assumption. Today's session continued that practice: two items previously marked outstanding (GPS-verified attendance, and the "Temple category" item) turned out to already be resolved on inspection — corrected below.

## ✅ Completed & Verified

- [x] Project scaffold — Express, TypeScript, Prisma, PostgreSQL, Docker
- [x] Auth — register/login/refresh(rotation)/logout, JWT access+refresh
- [x] RBAC — 6 roles, route-level + service-level enforcement
- [x] KYC — AES-256-GCM encryption, admin review workflow
- [x] Worker profile — skills, portfolio, pricing, availability, base location, public search
- [x] OTP verification — hashed, expiry, attempt-lockout, resend cooldown
- [x] File uploads — pluggable S3/Cloudinary
- [x] Booking system — instant/scheduled/emergency, 3 pricing types, OTP-gated start/completion
- [x] Escrow-style payments — HELD/RELEASED/REFUNDED, pluggable Razorpay/Stripe
- [x] GPS tracking — consent-gated pings, timeline, route history, live status
- [x] Safety/SOS — manual trigger, 5-level automated escalation, trusted contacts
- [x] AI Assistant — cost estimate, materials, smart pricing, chatbot, complaint analysis, image damage detection, job summary, fraud detection (5 signals — see below), voice booking
- [x] Marketplace — product CRUD, atomic-stock multi-item orders, order lifecycle
- [x] Chat — booking-scoped threads, multi-media message types, read receipts, real-time Socket.IO layer
- [x] Notifications — in-app notification system, wired into booking/payment/safety triggers
- [x] Worker auto-matching — distance-ranked candidate notification for instant bookings
- [x] Admin Panel — user management, KYC queue, marketplace moderation, safety dashboard, earnings report, analytics overview, queue health endpoint
- [x] Contractor Module — team roster, attendance (with advisory GPS location verification against the booking address), equipment inventory + assignment, payroll (single-member **and bulk**), contractor dashboard
- [x] Ratings & Reviews — submit-once-per-completed-booking, atomic rating-average recompute, access-controlled read
- [x] Background job infrastructure (BullMQ + Redis) — automated safety-check scanner, booking auto-match retry, both degrade gracefully without Redis
- [x] Redis response caching — graceful fallback to uncached on connection failure
- [x] Shared `assertBookingParticipant` utility — DRY refactor across chat/tracking/safety/realtime
- [x] Security audit — IDOR/access-control fixes across booking, payment, and AI job-summary endpoints; escrow auto-refund on cancellation
- [x] Automated test suite — 39 test suites, **495 tests**, all passing, mocked-Prisma-client pattern that works without a generated client
- [x] **Temple/Religious Services category** — verified: categories are free-text everywhere (booking, worker profile), not a fixed enum, so this "just works" with no code change needed
- [x] **CI pipeline (GitHub Actions)** — `.github/workflows/ci.yml`: type-check + test suite (with coverage artifact upload) + Docker build validation, runs on every push/PR to `main`
- [x] **Bulk payroll generation** — `POST /contractor/payroll/bulk`: runs payroll for every eligible team member in one call for a given period, collecting per-member failures (no attendance, overlapping record, no rate set) without aborting the whole batch. Reuses the single-member `generatePayroll` method internally so the two code paths can't drift apart. 4 new tests.
- [x] **Expanded fraud detection** (3 → 5 signals) — added disputed-bookings (graduated severity: 1 dispute = low, 2+ = high) and refund-abuse-pattern (3+ refunded payments, distinct from failed-payment count) signals alongside the existing cancellation-rate, failed-payments, and new-account-high-volume checks. 3 new tests, all 7 pre-existing tests updated for the new call sequence.
- [x] **Admin marketplace product listing** — `GET /admin/marketplace/products` (optional status + search filters), closing a gap the frontend team flagged: admins previously had no way to find and reactivate a `DELISTED`/`OUT_OF_STOCK` product, only to delist currently-active ones. 3 new tests.
- [x] **Critical: `npm run dev` failed to boot at all** — reported from an actual local run (not caught by this project's own `tsc`/CI checks — see CHANGELOG v0.18.1 for the full root-cause explanation). Fixed with a one-line `tsconfig.json` addition (`"ts-node": { "files": true }`), verified against an isolated reproduction pinned to this repo's exact dependency versions before touching the real code.

## 🔴 High Priority (next session)

- [ ] **Real payment gateway integration** — Razorpay/Stripe are fully stubbed (console-log only); needs real API keys + webhook signature verification before any real money can move
- [ ] **Real AI provider key** — works today via dev-stub; needs an actual OpenAI or Gemini key for non-placeholder responses
- [ ] **Real FCM push + Voice-call integration** — `pushProvider`/`callProvider` (used by Escalation Levels 1 & 3) are console-stubbed; swap for `firebase-admin` and Twilio Voice/MSG91 Voice API respectively
- [ ] **Load/staleness-test the background queues against a real Redis instance** — behavior is unit-tested and the graceful-degradation path is verified, but actual BullMQ repeatable-job timing hasn't been exercised against a live Redis (this sandbox has none)

## 🟡 Medium Priority

- [ ] Expand rule-based fraud detection further as real fraud patterns emerge from production data (now at 5 signals — good foundation, not exhaustive)
- [ ] API documentation (OpenAPI/Swagger) — currently documented only via README + inline route comments; CI now exists to validate the build, docs generation is the next documentation investment
- [ ] Wire the new CI workflow's Docker build job against a real registry push (currently validates the build succeeds locally in CI, doesn't publish an image anywhere yet)

## 🟢 Low Priority / Nice-to-have

- [ ] Attendance GPS verification is advisory-only by design (never blocks check-in/out) — if stricter enforcement is ever wanted, that's a deliberate policy change, not a bug
- [ ] Fraud detection's new disputed/refund signals use simple count thresholds like the pre-existing ones; a future pass could weight signals by recency (a 6-month-old dispute vs. one from last week) once there's enough production data to justify the added complexity

## ⚠️ Known Environment Limitation (not a code bug)

- This sandbox's network egress blocks `binaries.prisma.sh`, so `npx prisma generate` cannot download its query engine here. This produces TypeScript errors like `Module '@prisma/client' has no exported member 'Role'` when running `npx tsc --noEmit` directly — these are 100% environment-caused, not code bugs (schema verified brace-balanced, no duplicate model/enum names, checked again this session). **The test suite works around this entirely** and passes 100% clean without needing the generated client. On any machine with normal internet access (including the new GitHub Actions CI runner), `npx prisma generate` resolves the `tsc` errors immediately — the CI workflow runs it as an explicit step for exactly this reason.

**Don't confuse the above with the `ts-node`/`req.user` bug fixed in v0.18.1** — that one was a real code/config bug (missing `"ts-node": { "files": true }`) that affected every environment, sandbox or not, and has been fixed. The sandbox limitation above is different: it's specific to this sandbox's blocked network egress, not something to "fix" in the repo.
