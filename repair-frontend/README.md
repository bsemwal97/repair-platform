# Repair — Frontend (Day 6)

React + TypeScript + Vite + Tailwind + Redux Toolkit + React Query frontend for the Repair backend.

## Design identity

**Brand concept:** the paper work-order slip a plumber or electrician has always filled out, modernized into a digital "ticket." Every booking, worker profile, and job card uses the same `.ticket` component — perforated edge, dashed-border stub — as the signature visual element throughout.

| Token | Value | Use |
|---|---|---|
| `ink` | `#14213D` | Primary text, dark surfaces, primary buttons |
| `canvas` | `#F6F3EC` | Background (warm paper, not pure white) |
| `amber` | `#F5A300` | Primary accent, CTAs |
| `circuit` | `#1B7F4C` | Success/verified states |
| `signal` | `#D6432D` | Danger/SOS/alerts |
| `steel` | `#5B6472` | Secondary text, borders |

**Type:** Space Grotesk (display), Inter (body), IBM Plex Mono (data). Status badges render as rotated "stamps."

## What's built (31 pages, code-split per role)

- Full design system, auth, JWT refresh, role-based routing
- Customer app: dashboard, bookings, marketplace with cart -> checkout -> orders, messages, trusted contacts, notifications
- Worker app: OTP job-start/completion flow, live location sharing, SOS, KYC + portfolio uploads, voice booking, seller listings/orders
- Contractor app: team roster, attendance, equipment, payroll (single + bulk)
- Admin app: overview, users, KYC queue, marketplace moderation, earnings/analytics reports, safety/emergency dashboard
- Booking detail: escrow payments, custom SVG live tracking, SOS controls, review submission
- Messaging: booking-scoped chat with image/video/PDF attachments and real-time delivery via Socket.IO (falls back to polling)
- AI chatbot widget on every authenticated page
- All pages call the real backend API - no mock data

## What was added today (Day 5)

1. **Error boundaries** - a reusable `ErrorBoundary` class component now wraps the app at two levels: once at the absolute root (`main.tsx`, catches anything including provider-level failures) and once per-route inside `AppShell` (keyed on the current path, so navigating away from a crashed page cleanly resets it). A crash on one page no longer takes down the whole app - the sidebar and header stay usable, with a "Back to dashboard" recovery action.
2. **Loading skeletons** - added `Skeleton.tsx` with four content-shaped placeholders (`TicketGridSkeleton`, `StatGridSkeleton`, `DetailPageSkeleton`, `RowListSkeleton`) matching each page type's actual layout, and swapped them in for the generic spinner on the 10 highest-traffic pages: both booking/job list pages, both role dashboards with stat cards, both role dashboards with active-item lists, the marketplace grid, both detail pages, and the admin users table. The remaining ~15 lower-traffic pages still use the plain spinner - a working fallback, just less polished; a good next-session candidate if more polish time is available.
3. **Responsive audit** - systematically checked every page for the two most common mobile-breaking patterns: `grid-cols-N` without a breakpoint, and fixed pixel widths outside a wrapping container.
   - Found and fixed the contractor payroll form: a Select + 2 date inputs forced into a hard 3-column grid with no mobile breakpoint - a real usability problem for a contractor filling this out on-site on their phone. Fixed to stack on mobile, 3 columns from `sm:` up.
   - Found and fixed the payroll list row: name/period details on the left and amount + status stamp + a "Mark paid" button all crammed into one `justify-between` row - three items competing for space with no wrap. Fixed to stack vertically on mobile, horizontal from `sm:` up, with `flex-wrap` on the button group as a second line of defense.
   - Added the same `grid-cols-1 sm:grid-cols-2` treatment to two more forms for consistency: the job-completion OTP + final-cost fields (worth the extra care since this action releases escrow payment, and the OTP input uses a wide `tracking-widest` font that benefits from more room), and the worker profile's hourly-rate + service-radius fields.
   - Checked the remaining `grid-cols-2`/fixed-width instances (seller-listing price/stock fields inside a modal, the equipment name input, the register page's 3-up role picker) and left them as-is - these hold short values (numbers, short labels) that stay comfortably usable at 2-up or 3-up even on narrow screens, so adding a breakpoint would be cosmetic rather than fixing a real problem.
   - Confirmed the Day 4 mobile fixes (Messages page conversation/chat split, admin Users table scroll wrapper) are still intact.

## What was added today (Day 6)

- **Closed the admin marketplace gap** — the backend now has `GET /admin/marketplace/products` (status + search filters, lists products of any status). The admin moderation page was rewritten to use it: status-filter tabs (All/Active/Out of stock/Delisted) and a "Reactivate" action alongside the existing "Mark OOS"/"Delist" actions — previously there was no way to find and undo a delisting.

## Verified

```bash
npx tsc --noEmit -p tsconfig.app.json   # 0 errors
npm run build                            # succeeds - per-route code-split chunks, largest ~262 KB / 82 KB gzipped (index chunk)
```

## Not yet built / next polish candidates

- Skeletons on the remaining ~15 lower-traffic pages (trusted contacts, KYC queue, reports, safety dashboard, contractor sub-pages, seller pages, order pages, profile pages) - currently a plain spinner, functional but less polished
- Cross-browser check (built and tested against a single Chromium-based toolchain; no Safari/Firefox-specific testing done)
- Automated frontend tests (the backend has a 495-test Jest suite; the frontend currently has none)

## Setup

```bash
cp .env.example .env   # point VITE_API_BASE_URL at your running backend
npm install
npm run dev
```
