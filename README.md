<div align="center">

# 🩸 BloodConnect

### AI-Powered Blood Donation & Emergency Response Platform

*When every minute matters, reach the right donor first.*

[![Live Demo](https://img.shields.io/badge/live-demo-b91c1c?style=for-the-badge)](https://bloodconnect-qzug.onrender.com)
![Next.js](https://img.shields.io/badge/Next.js-14-000000?style=for-the-badge&logo=nextdotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?style=for-the-badge&logo=mongodb&logoColor=white)
![Socket.io](https://img.shields.io/badge/Socket.io-4-010101?style=for-the-badge&logo=socketdotio)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)

**[Live demo](https://bloodconnect-qzug.onrender.com)** · **[Report a bug](https://github.com/Aheen10/blood-donation-platform/issues)** · **[Request a feature](https://github.com/Aheen10/blood-donation-platform/issues)**

</div>

> **Note on the live demo.** The demo runs on a free Render instance. After 15 minutes without traffic it goes to sleep, so the first visit can take about a minute to load.

---

## Table of contents

- [About the project](#about-the-project)
- [Key features](#key-features)
- [How it works](#how-it-works)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Deployment](#deployment)
- [API overview](#api-overview)
- [Security and privacy](#security-and-privacy)
- [AI and machine learning: what is real](#ai-and-machine-learning-what-is-real)
- [Roadmap](#roadmap)
- [Team](#team)
- [Acknowledgements](#acknowledgements)

---

## About the project

In an emergency, families usually look for blood through social-media posts and phone calls. The appeal reaches whoever happens to be online, not the donors who are compatible, eligible and close to the hospital. Requests stay "open" after the blood has been arranged, and nobody tells the donors who offered to help.

**BloodConnect** is a full-stack web platform that fixes this. A requester posts a blood request with a deadline. An autonomous, rule-based agent finds compatible, eligible and nearby donors, notifies them in real time, and automatically widens the search when nobody answers. As soon as enough donors have accepted, the request is marked covered and the alerts stop.

It was built as a Software Engineering capstone project at Daffodil International University, using only free tools and services.

## Key features

### For requesters
- **Emergency requests with a deadline** (2 to 72 hours); expired requests close automatically.
- **Targeted matching** by ABO and Rh compatibility, the 90-day donation gap, availability and distance.
- **Automatic escalation** in rounds with a growing search radius until the request is covered or expires.
- **Show-up probability** for every accepted donor, with distance and a "call first" suggestion.
- **Real-time chat** with donors and live notifications (Socket.io).
- **Full control:** confirm a donation, release a donor (blood not needed or no-show), extend the deadline, or close the request.
- **Share a request** through a public link that never reveals the patient name or phone number.

### For donors
- Optional donor profile with a **map location picker** (Leaflet and OpenStreetMap).
- **Live location** matching, strictly opt-in and never shown to anyone.
- **Eligibility tracking** with a one-time reminder when the 90-day wait ends.
- **Report a donation made elsewhere** so the waiting period is respected (no points are given for unverified donations).
- **Reward points and levels** (Bronze, Silver, Gold, Platinum), a monthly donation dashboard, a yearly ranking and a year-end reward event.

### For administrators
- Review **fraud and misuse reports**; approve to restrict or ban an account.
- Search, block and restrict users; freeze or close requests.
- **Agent decision log:** every match, notify, escalate, skip, fulfil, remind and close action is stored with a reason.
- Run the agent on demand and create yearly reward events.

### Platform
- AI assistant for donation questions (Google Gemini; requires an API key).
- Landing page with live statistics and the open requests that still need donors.
- Role-based access control, input validation, rate limiting and a responsive interface.

## How it works

```mermaid
flowchart TD
    A([Requester creates request<br/>group, units, urgency, hospital, map, deadline]) --> B[Matching engine<br/>round 1: up to 20 donors within 5, 10, 15 km]
    B --> C[Notify donors<br/>in-app and live socket signal]
    C --> D{Donor responds?}
    D -- Accept --> E{Accepted donors<br/>= units needed?}
    D -- Decline / no reply --> F{Window over?}
    E -- Yes --> G[Request covered<br/>notifications stop]
    E -- No --> F
    F -- Yes, still needed --> H[Escalation agent<br/>20 donors per round, 25 km then 50 km, max 5 rounds]
    H --> C
    F -- Deadline passed --> I([Request expires])
    G --> J{Donor donated?}
    J -- Yes --> K([Confirm donation<br/>history, 90-day wait, points])
    J -- No --> L([Release donor or close request])
```

**Matching rules**

| Step | Rule |
|---|---|
| Candidate filter | Compatible blood group, eligible (90 days since last donation), available, not the requester, not blocked or restricted, not already notified, accepted, declined or released |
| Round 1 | Up to 20 donors within 5, then 10, then 15 km. Live location is used when it was updated in the last 5 minutes, otherwise the saved location |
| Round 2 and later | 20 donors per round, radius 25 km and then 50 km, at most 5 rounds |
| Escalation window | Critical 10 minutes, high 20 minutes, normal 45 minutes |
| Stop conditions | Request covered, expired, closed or frozen by an admin |

## Architecture

```mermaid
flowchart LR
    subgraph Client[Browser]
        UI[Next.js React pages<br/>Tailwind CSS, Leaflet]
        SC[Socket.io client]
    end
    subgraph Server[Render web service - Node.js]
        MW[Middleware<br/>NextAuth JWT, admin guard]
        API[REST API routes<br/>requireUser + Zod]
        IO[server.mjs<br/>Socket.io server]
        AG[Agents and services<br/>matching, escalation, reminders, show-up model]
    end
    DB[(MongoDB Atlas)]
    EXT1[OpenStreetMap / Nominatim]
    EXT2[Google Gemini API]
    CRON[External scheduler<br/>every minute]

    UI -->|HTTPS| MW --> API
    API --> DB
    API --> AG --> DB
    API -->|emit signal| IO <-->|WebSocket| SC
    UI --> EXT1
    API --> EXT2
    CRON -->|POST /api/agent/escalate| API
```

Next.js and Socket.io run **in the same Node.js process** through a small custom server (`server.mjs`). Socket messages are only "something changed" signals and carry no private data; the browser then reloads the real data through the permission-checked REST API. If the WebSocket is not available, the app falls back to polling.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, Leaflet, OpenStreetMap |
| Backend | Next.js API routes, NextAuth.js (credentials, JWT), Zod, bcryptjs, Socket.io |
| Database | MongoDB Atlas, Mongoose |
| AI and ML | Rule-based matching and escalation, scikit-learn logistic regression (show-up model), Google Gemini (assistant) |
| Hosting | Render (web service), MongoDB Atlas, GitHub |
| Cost | Free tools and free tiers only |

## Project structure

The repository root contains one folder, `blood-donation-platform`, which holds the application.

```text
blood-donation-platform/
├── server.mjs                 # Custom server: Next.js + Socket.io in one process
├── package.json
├── scripts/
│   ├── agent-loop.mjs         # Calls the escalation agent every minute (local use)
│   └── ml/train_showup_model.py
└── src/
    ├── app/
    │   ├── (auth)/            # Login, register
    │   ├── (dashboard)/       # Account, donor, history, notifications, requests
    │   ├── admin/             # Admin overview, users, requests, reports, rewards, agent logs
    │   ├── api/               # REST route handlers
    │   └── r/[code]/          # Public shared-request page
    ├── components/            # ui, request, forms, dashboard, admin, location, chat, layout, landing
    ├── hooks/
    ├── lib/                   # matching, lifecycle, points, showUp, auth, session, validators, realtime
    ├── models/                # Mongoose models
    ├── services/              # Gemini and optional email / Telegram
    └── middleware.ts          # Route protection and admin guard
```

## Getting started

### Prerequisites
- Node.js **20 or newer** and npm
- Git
- A free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster
- Python 3 with scikit-learn (optional, only to retrain the show-up model)

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/Aheen10/blood-donation-platform.git
cd blood-donation-platform/blood-donation-platform

# 2. Install dependencies
npm install

# 3. Create your environment file and fill in the values
cp .env.example .env        # on Windows PowerShell: Copy-Item .env.example .env

# 4. Check the types and start the development server
npm run typecheck
npm run dev
```

Open <http://localhost:3000>. `npm run dev` starts Next.js and Socket.io together through `server.mjs`. To run plain Next.js without sockets, use `npm run dev:next`.

### Create an administrator
Registration always creates a normal `member`. Register a user in the app, then open the `users` collection in MongoDB Atlas and change that user's `role` from `member` to `admin`.

### Run the agent locally (optional)
In production an external scheduler calls the escalation endpoint. While developing you can do the same from a second terminal:

```bash
node --env-file=.env scripts/agent-loop.mjs
```

### Retrain the show-up model (optional)

```bash
python scripts/ml/train_showup_model.py            # synthetic data
python scripts/ml/train_showup_model.py --csv path/to/real_data.csv
```

The script writes `src/lib/showUpModel.json`, which the app reads.

## Environment variables

Create a `.env` file in the `blood-donation-platform` folder. **Never commit this file.**

| Variable | Required | Description |
|---|---|---|
| `MONGODB_URI` | Yes | MongoDB Atlas connection string (database name `blooddonation`) |
| `NEXTAUTH_SECRET` | Yes | Long random string that signs login tokens and authenticates Socket.io. Generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `NEXTAUTH_URL` | Yes | `http://localhost:3000` locally, the `https` address of the site in production |
| `CRON_SECRET` | Yes | Secret sent in the `x-cron-secret` header by the scheduler |
| `GEMINI_API_KEY` | No | Enables the AI assistant |
| `EMAIL_*`, `TELEGRAM_BOT_TOKEN` | No | Optional extra notification channels |

## Deployment

The project is deployed on **Render** (free instance) with **MongoDB Atlas**.

| Setting | Value |
|---|---|
| Service type | Web Service |
| Root directory | `blood-donation-platform` |
| Build command | `npm install && npm run build` |
| Start command | `npm start` |
| Environment | `MONGODB_URI`, `NEXTAUTH_SECRET`, `CRON_SECRET`, `NEXTAUTH_URL` (the https address), `NODE_VERSION=20` |

Also:
1. In MongoDB Atlas allow network access from the server and use a strong database password.
2. Create a scheduled job (for example on [cron-job.org](https://cron-job.org)) that sends `POST https://<your-site>/api/agent/escalate` **every minute** with the header `x-cron-secret: <CRON_SECRET>`. This runs the escalation and reminder agents and keeps the free instance awake.

> Socket.io needs a long-running Node.js process, so this app cannot run on serverless platforms such as Vercel. Without the custom server the app still works and falls back to polling.

## API overview

All protected routes call one guard, `requireUser()`, and validate input with Zod. Main routes:

| Area | Endpoints |
|---|---|
| Auth and account | `POST /api/register`, `/api/auth/[...nextauth]`, `GET/PATCH /api/account`, `POST /api/account/password` |
| Donor | `GET/POST/PATCH /api/donor-profile`, `POST /api/location`, `GET /api/donors/history`, `GET/POST /api/donations/self-report`, `GET /api/points` |
| Requests | `GET/POST /api/requests`, `GET /api/requests/[id]` |
| Request actions | `POST /api/requests/[id]/respond`, `confirm-donation`, `release`, `close`, `extend`, `standby`, `share` |
| Chat and notifications | `GET/POST /api/requests/[id]/messages`, `GET/PATCH /api/notifications` |
| Safety | `POST/GET /api/reports` |
| Admin | `/api/admin/users`, `/api/admin/requests`, `/api/admin/reports`, `/api/admin/rewards`, `/api/admin/agent-logs`, `POST /api/admin/agent` |
| Scheduler | `POST /api/agent/escalate` (requires `x-cron-secret`) |

## Security and privacy

- **Passwords** are hashed with bcrypt and are never returned by the API.
- **Sessions** are signed JWTs. Socket.io connections are accepted only with a valid login cookie.
- **Role-based access control** at three levels: the token carries the role, middleware protects `/admin`, and every API route re-checks the user in the database. A user banned by an admin loses access immediately, even with a valid token.
- **Resource checks:** only the requester can confirm, release, close or extend a request; only the two participants can read a chat.
- **Phone numbers** are shown only to donors who accepted a request. **Live location** is opt-in, only the latest point is stored, and it is never shown to other users.
- **Misuse prevention:** limits on requests per hour and on chat messages; fraud reports with admin review.
- **Atomic operations** prevent over-filling a request and double-processing an escalation round.
- Secrets live in environment variables and are not stored in the repository.

## AI and machine learning: what is real

- **Matching and escalation agent:** rule-based and fully explainable. It is not a large language model. Every decision is logged with a reason.
- **Show-up probability:** a logistic-regression model with eight features (distance, exact blood-group match, past accepts, smoothed show rate, no-shows, number of donations, urgency, live location). It is trained on **synthetic data** (accuracy and AUC about 0.69), so it is decision support and not a guarantee. Retrain it with real data before relying on it.
- **AI assistant:** uses the Google Gemini API and works only when `GEMINI_API_KEY` is set.

## Roadmap

- [x] Request lifecycle: deadline, expiry, coverage, release, close, extend
- [x] Compatibility and distance-based matching with automatic escalation
- [x] Real-time notifications and chat (Socket.io with polling fallback)
- [x] Reward points, monthly dashboard, yearly ranking, reward events
- [x] Fraud reports and admin moderation
- [ ] Hospital and blood-bank directory with real data
- [ ] Retrain the show-up model on real platform data
- [ ] Push notifications and optional SMS, email and Telegram channels
- [ ] Bangla language interface
- [ ] Automated unit and end-to-end tests with CI
- [ ] Redis adapter for multi-instance real-time delivery

## Team

| Name | GitHub |
|---|---|
| Md Aheen Khan | [@Aheen10](https://github.com/Aheen10) |
| Md. Tazin Ahamed Jesan | |
| Alamin Hossain Nayem | |

Supervised as a capstone project of the Department of Software Engineering, Daffodil International University.

## Acknowledgements

- [OpenStreetMap](https://www.openstreetmap.org/) and [Nominatim](https://nominatim.org/) for free maps and place search
- [Leaflet](https://leafletjs.com/), [Next.js](https://nextjs.org/), [MongoDB Atlas](https://www.mongodb.com/atlas), [Socket.io](https://socket.io/) and [Render](https://render.com/)
- Every voluntary blood donor. Donating blood is always voluntary and unpaid, and this platform never handles money.

<div align="right">

[Back to top ↑](#-bloodconnect)

</div>
