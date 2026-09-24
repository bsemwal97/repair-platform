# Repair — AI Powered Home Services Platform (Backend)

A production-grade Node.js/Express/TypeScript backend for an Indian home-services marketplace connecting customers with verified workers (electricians, plumbers, carpenters, contractors, etc.).

**Current version:** v0.18.1 | **17 feature modules** | **39 test suites, 495 tests, 100% passing** | CI: type-check + tests + Docker build on every push | See [CHANGELOG.md](./CHANGELOG.md) for release history and [TODO.md](./TODO.md) for what's next.

---

## Tech Stack

| Layer | Choice |
|---|---|
| Runtime | Node.js, Express, TypeScript |
| Database | PostgreSQL + Prisma ORM |
| Cache | Redis (response caching, graceful fallback if unreachable) |
| Background jobs | BullMQ + Redis (safety-check scheduler, booking auto-match retry) |
| Real-time | Socket.IO (additive to REST — chat works with or without a live connection) |
| Auth | JWT (access + rotating refresh tokens) |
| File storage | Pluggable S3 / Cloudinary |
| Payments | Pluggable Razorpay / Stripe (escrow-style hold) |
| AI | Pluggable OpenAI / Gemini (text, vision, and speech-to-text) |
| SMS/Email/Push/Call | Pluggable providers, console-stubbed for dev |
| Testing | Jest + ts-jest, mocked Prisma client |
| Containerization | Docker + docker-compose |

Every third-party integration (payments, AI, SMS, storage, push, voice calls) follows the same pattern: a small interface in `src/utils/`, a real implementation with a `TODO (production)` comment showing the exact SDK call, and a console-logging dev stub — the entire API works locally with **zero paid accounts**. Redis-backed features (caching, queues) degrade gracefully to "feature disabled" rather than crashing if Redis is unreachable.

---

## Feature Modules

| Module | Covers |
|---|---|
| `auth` | Register, login, JWT refresh rotation, logout |
| `user` | Profile read/update |
| `kyc` | AES-256-GCM encrypted Aadhaar/PAN, admin verification workflow |
| `worker` | Extended worker profiles, portfolio, public search, base-location for auto-matching |
| `otp` | Hashed OTP codes, expiry, attempt-lockout, resend cooldown |
| `upload` | S3/Cloudinary file uploads |
| `booking` | Full lifecycle: create → auto-match/accept → OTP-gated start → OTP-gated completion → cancel |
| `payment` | Escrow-style payments (PENDING → HELD → RELEASED/REFUNDED) |
| `tracking` | Consent-gated GPS, route history, live job-monitoring dashboard data |
| `safety` | SOS alerts, 5-level automated escalation, trusted contacts, "Everything OK?" check-in |
| `ai` | Cost estimation, materials, smart pricing, chatbot, complaint analysis, image damage detection, job summaries, fraud detection, voice booking |
| `marketplace` | Product listings, atomic-stock multi-item orders, order lifecycle |
| `chat` | Booking-scoped messaging (text/image/video/voice/pdf/location), read receipts, real-time delivery via Socket.IO |
| `notification` | In-app notifications, wired into booking/payment/safety events |
| `admin` | User management, KYC queue, marketplace moderation, safety dashboard, earnings/analytics reports, queue health |
| `contractor` | Team roster, GPS-advisory attendance, equipment inventory, payroll (single + bulk) |
| `review` | Post-completion ratings with atomic worker-rating recompute |

Background infrastructure that isn't a REST module but backs the above:

| Path | Covers |
|---|---|
| `src/queues/` | BullMQ workers: automated safety-check scan (every `IN_PROGRESS` booking, on an interval), booking auto-match retry |
| `src/realtime/` | Socket.IO server, JWT-authenticated, reuses booking-participant access control |
| `src/utils/cache.ts` | Redis-backed response caching |

---

## Quick Start

```bash
cp .env.example .env          # fill in real secrets (see table below)
docker compose up --build
npx prisma migrate dev --name init
```

Without Docker:

```bash
npm install
npx prisma generate
npx prisma migrate dev --name init
npm run dev
```

The API starts on `http://localhost:5000`. Health check: `GET /health`.

### Running tests

```bash
npm test              # full suite — 39 suites, 495 tests
npm run test:coverage # with coverage report
```

Tests run against a mocked Prisma client and don't require a live database, Redis, or `npx prisma generate` to have succeeded — see `jest.config.js` and `src/__tests__/mocks/` for how.

---

## Environment Variables

All variables are documented with inline comments in [`.env.example`](./.env.example). Required to boot: `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `KYC_ENCRYPTION_KEY` (generate with `openssl rand -hex 32`). Everything else (AI, payments, SMS, storage, push, Redis) has a working dev-stub or graceful-degradation fallback — the app runs with just those four set.

---

## Folder Structure

```
repair-backend/
├── prisma/
│   └── schema.prisma          # 25 models, 20 enums
├── src/
│   ├── config/                 # env loading, Prisma client singleton, Redis connection
│   ├── middleware/              # auth, RBAC, validation, rate limiting, error handling, upload
│   ├── modules/                 # one folder per feature (controller/service/routes/validation + __tests__)
│   ├── queues/                  # BullMQ background workers
│   ├── realtime/                # Socket.IO server
│   ├── utils/                   # ApiError, encryption, JWT, logger, geo, cache, and all pluggable provider abstractions
│   ├── types/                   # Express Request augmentation
│   ├── __tests__/               # integration tests + shared test mocks
│   ├── app.ts                   # Express app assembly, all routes mounted here
│   └── server.ts                # entrypoint, starts queues/sockets, graceful shutdown
├── .env.example
├── .github/workflows/ci.yml     # type-check + tests + Docker build, on every push/PR
├── Dockerfile / docker-compose.yml
├── jest.config.js / jest.setup.js / tsconfig.jest.json
├── CHANGELOG.md                 # what shipped, when, including bug/security fixes
├── TODO.md                      # prioritized remaining work
└── README.md                    # this file
```

Every module follows the same internal shape: `*.controller.ts` (HTTP layer, thin) → `*.service.ts` (business logic, all authorization checks live here) → `*.routes.ts` (wiring + RBAC) → `*.validation.ts` (Zod schemas) → `__tests__/` (unit tests against a mocked Prisma client).

---

## Architecture Principles

- **Authorization lives in the service layer, not just routes.** Route-level `authorize(Role.X)` restricts by role; service-level checks (e.g. "is this user a participant in this booking?") restrict by *ownership*. Shared via `src/utils/bookingAccess.ts` so chat/tracking/safety/realtime all enforce it identically.
- **Money-moving operations are server-computed.** Order totals, payment amounts, and cost estimates are never trusted from client input where a price already exists in the database.
- **Escrow, stock, and payroll operations are transactional.** Multi-step DB writes that must succeed or fail together use `prisma.$transaction`.
- **Every external paid API has a free dev path**, and every Redis-backed feature degrades gracefully rather than crashing when Redis is unreachable.
- **The scheduler and the manual admin trigger share one code path.** `safetyService.runSafetyCheck` is called identically by the BullMQ worker and by the admin manual-trigger endpoint — behavior can't silently diverge between the two.

---

## Security Notes

A full IDOR/access-control audit fixed several booking/payment/AI endpoints that didn't verify the requester was a participant or owner of the resource being accessed (see CHANGELOG v0.7.0). The pattern applied throughout: any endpoint returning or mutating a specific resource by ID re-validates ownership/participation at the service layer, not just relying on route-level role checks.

---

## Known Limitation (Development Sandbox Only)

`npx prisma generate` cannot complete in network-restricted environments that block `binaries.prisma.sh` (this affects this development sandbox, not GitHub Actions or normal development machines). This produces TypeScript errors like `Module '@prisma/client' has no exported member 'Role'` when running `npx tsc --noEmit` directly here. **The test suite is unaffected** — it's specifically designed to run without a generated client (see `jest.config.js` comments). The schema itself is verified brace-balanced with no duplicate model/enum names. The CI workflow (`.github/workflows/ci.yml`) runs `npx prisma generate` as an explicit first step and resolves this automatically on every push.

---

## Documentation

- **[CHANGELOG.md](./CHANGELOG.md)** — release history, in reverse-chronological order
- **[TODO.md](./TODO.md)** — remaining work, prioritized (🔴 high / 🟡 medium / 🟢 low)
- Inline `TODO (production)` comments throughout `src/utils/*Provider.ts` files — exact SDK swap-in instructions for going live with real payment/AI/SMS/storage/push/voice providers
