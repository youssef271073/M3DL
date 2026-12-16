<p align="center">
  <img src="m3dl-website/public/brand/full-logo-800.png" alt="M3DL — معضل" width="280" />
</p>

<h1 align="center">M3DL — معضل</h1>

<p align="center">
  <strong>An Egyptian gym ecosystem that connects trainees, coaches and gym owners in one platform.</strong>
</p>

<p align="center">
  <a href="https://github.com/youssef271073/M3DL/actions/workflows/ci.yml"><img src="https://github.com/youssef271073/M3DL/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/Node-%E2%89%A520-339933.svg" alt="Node >= 20" />
  <img src="https://img.shields.io/badge/Platform-Web_%7C_Android_%7C_iOS-lightgrey.svg" alt="Web / Android / iOS" />
</p>

---

## Overview

M3DL (معضل) is a full-stack gym management and fitness ecosystem, not just a workout tracker. It serves **four roles**, each with its own dedicated experience:

| Role | What they get |
| --- | --- |
| **Trainee (متدرب)** | Workout & diet plans, workout logging, progress tracking, coach chat, subscription & store |
| **Coach (كوتش)** | Trainee management, plan builder & templates, exercise library, progress review, calendar, chat |
| **Gym Owner (مالك الجيم)** | Members & coaches management, financial reports, analytics charts, announcements, chat |
| **Super Owner** | Platform-wide control: subscriptions, pricing, master switches, direct accounts |

The product ships as a **web app (PWA)**, native **Android & iOS apps** (Capacitor), and a **marketing website**, all backed by one Express API deployed as a Vercel serverless function.

## Screenshots

<table>
  <tr>
    <td align="center"><img src="www/assets/onboarding/role-coach-manage.png" alt="Coach — trainee management" /><br /><sub>Coach — trainee management</sub></td>
    <td align="center"><img src="www/assets/onboarding/role-coach-messages.png" alt="Coach — messages" /><br /><sub>Coach — real-time messages</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="www/assets/onboarding/role-owner-charts.png" alt="Owner — analytics" /><br /><sub>Gym owner — analytics</sub></td>
    <td align="center"><img src="www/assets/onboarding/role-owner-team.png" alt="Owner — team" /><br /><sub>Gym owner — team</sub></td>
  </tr>
</table>

## Architecture

```
                         ┌─────────────────────────────────────────────┐
                         │                 Vercel                      │
                         │  api/index.js ──► Express app (serverless)  │
                         └──────────────────────┬──────────────────────┘
                                                │
        ┌───────────────┬───────────────────────┼───────────────────┬────────────────┐
        ▼               ▼                       ▼                   ▼                ▼
 ┌─────────────┐ ┌────────────────┐   ┌─────────────────┐   ┌──────────────┐  ┌──────────────┐
 │   www/      │ │ m3dl-website/  │   │  m3dl-backend/   │   │ m3dl-control/│  │   Supabase   │
 │ PWA frontend│ │ marketing site │   │  Express + Prisma│   │ Command      │  │  (storage,   │
 │ (109 pages) │ │  (Next.js 16)  │   │  + Socket.IO     │   │ Center admin │  │   config)    │
 └──────┬──────┘ └────────────────┘   └────────┬────────┘   └──────┬──────┘  └──────────────┘
        │                                       │                   │
        ▼                                       ▼                   ▼
 ┌─────────────┐                        ┌──────────────┐    ┌──────────────┐
 │  Capacitor  │                        │  PostgreSQL  │    │ Redis/Upstash│
 │ Android/iOS │                        │  (96 models) │    │  (chat +     │
 └─────────────┘                        └──────────────┘    │  realtime)   │
                                                            └──────────────┘
```

### Components

| Component | Description |
| --- | --- |
| **`www/`** | The main app: **109 HTML pages** across 4 roles (32 trainee, 20 coach, 18 owner, 13 super-owner, 9 auth/landing). Served as a PWA with offline support and wrapped by Capacitor for native builds. |
| **`m3dl-backend/`** | Express 5 API with layered structure (`auth/`, `controllers/`, `services/`, `middlewares/`, `routes/`, `engine/`). Prisma 6 ORM over PostgreSQL with **96 models**. |
| **`api/index.js`** | Vercel serverless entry point — reuses the Express app and skips `listen`/Socket.IO/schedulers when running on Vercel. |
| **`m3dl-website/`** | Official marketing site (Next.js 16, App Router, TypeScript, Framer Motion) — mirrored in its own repo: [M3DL-Website](https://github.com/youssef271073/M3DL-Website). |
| **`m3dl-control/`** | Standalone **Command Center** admin app: PostgreSQL access, JWT auth, **TOTP two-factor auth** (otplib + QR codes). |
| **`android/`, `ios/`** | Capacitor native shells; release APKs are published from CI (v2.1.x series). |
| **`supabase/`** | Supabase project configuration (storage/auth integration). |
| **`tests/`, `tools/`** | Playwright **security & regression suites** and k6 **load-testing** setup. |

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | Vanilla HTML/CSS/JS PWA (109 pages), service worker offline mode |
| Backend | Node.js ≥ 20, Express 5, Prisma 6, PostgreSQL |
| Realtime | Socket.IO with Redis adapter (Upstash/ioredis) — chat, presence, streaks |
| Validation & security | Zod + express-validator, Helmet, rate limiting, JWT/OAuth |
| Push & messaging | Web Push notifications, in-app announcements, chat moderation |
| Mobile | Capacitor 8 (Android & iOS) |
| Website | Next.js 16, React 19, TypeScript, Framer Motion |
| Admin | m3dl-control — pg, JWT, TOTP 2FA |
| Monitoring | GlitchTip (Sentry-compatible), Winston logging with daily rotation |
| Testing | Playwright (security + regression), k6 (load) |
| Hosting | Vercel (serverless API + website), Supabase |

## Features

- **Four-role dashboards** — tailored workflows for trainee, coach, gym owner and super owner
- **Real-time chat** with moderation tools (block/report), chat streaks and unread counters
- **Training plans** — workout plans, diet plans, plan templates, exercise library, progress photos & charts
- **Gym management** — member/coach rosters, coach calendar, financial reports, analytics
- **Subscriptions & store** — subscription tiers, per-user pricing, M3DL Store for diet meals, payment flows
- **Announcements** — platform-wide announcements with a personal inbox
- **Offline mode** — service-worker-based selective offline support and a maintenance screen
- **Auth** — email/password + OAuth, token refresh, hardened session handling
- **Push notifications** — Web Push for plans, messages and announcements
- **Security posture** — Helmet, rate limiting, input validation, automated security test inventory
- **Observability** — GlitchTip error tracking, structured logs, metrics endpoint

## Getting Started

### Prerequisites

- Node.js ≥ 20
- PostgreSQL database (or a [Supabase](https://supabase.com) project)
- (Optional) Supabase CLI, Android Studio / Xcode for native builds

### Setup

```bash
git clone https://github.com/youssef271073/M3DL.git
cd M3DL

npm install                             # root deps + `prisma generate` (postinstall)
npm --prefix m3dl-backend install       # API dependencies

# configure the API
cp m3dl-backend/.env.example m3dl-backend/.env
#    → fill DATABASE_URL, SUPABASE_* and other keys

npm run dev:web                         # frontend → http://localhost:3000
npm run dev:api                         # API dev server (nodemon)
```

### Production

- **API** deploys to Vercel as a serverless function (`vercel.json` routes `/api/*` → `api/index.js`).
- **Frontend** is static and can be served from any static host / CDN.
- **Mobile apps** are built through Capacitor; published APKs live in `m3dl-website/public/downloads/`.

## Repository Structure

```
M3DL/
├── www/                    # Main PWA frontend (109 pages, 4 roles)
├── m3dl-backend/           # Express + Prisma API (96 models)
├── api/                    # Vercel serverless entry point
├── m3dl-website/           # Marketing site (Next.js 16) → github.com/youssef271073/M3DL-Website
├── m3dl-control/           # Command Center admin app (JWT + TOTP 2FA)
├── supabase/               # Supabase project config
├── android/, ios/          # Capacitor native shells
├── docs/                   # UI/UX specification & design docs
├── tests/                  # Playwright security & regression suites
├── tools/, scripts/        # k6 load testing, maintenance scripts
└── vercel.json             # Vercel deployment config
```

## Documentation

- [`docs/UI_UX_SPECIFICATION.md`](docs/UI_UX_SPECIFICATION.md) — full design system & UI/UX blueprint (themes, typography, components)
- [`m3dl-website/README.md`](m3dl-website/README.md) — marketing website details
- [`m3dl-control/README.md`](m3dl-control/README.md) — Command Center admin app

## License

MIT — see [`LICENSE`](LICENSE).
