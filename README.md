# RailFinder

> Discover the fastest multi-hop train routes across India's rail network — in seconds.

---

## The Problem

India's railway timetables are enormous, and the fastest journeys are almost never direct.
A traveller from **Jogbani (JBN)** to **Rani Kamlapati (RKMP / Bhopal)** who books the obvious train ends up on a 40+ hour odyssey.
The same journey via **Kanpur Central** — board Seemanchal Express, change once — arrives in roughly **24 hours**.
No official planner surfaces this clearly.

RailFinder models the network as a **graph**, finds every viable interchange hub along a route, calculates exact layover durations with midnight-wrap arithmetic, and presents the results as a clean, grouped accordion — best connections first.

---

## Key Features

| Feature | Detail |
|---|---|
| **Graph-based routing** | Modified BFS with absolute minute arithmetic; handles midnight wraps and multi-day journeys correctly |
| **Grouped accordion UI** | Results grouped by interchange hub (e.g. KIR, CNB, NZM) — not a flat wall of cards |
| **Layover intelligence** | Per-connection layover shown with colour coding: green < 2 h, amber 2–6 h, orange > 6 h |
| **PNR Status** | Booking status, coach/berth, and journey summary for any PNR |
| **Live Train Status** | Current position, delay, and next scheduled stop for any running train |
| **API-ready architecture** | Swap the mock JSON for live IRCTC / RapidAPI credentials — zero algorithm changes required |

---

## Tech Stack

### Frontend — `frontend/`

| Layer | Technology |
|---|---|
| Framework | React 19 + React Router 7 |
| Build tool | Vite 8 |
| Styling | Tailwind CSS 3 (npm, not CDN) + PostCSS |
| Routing engine | Pure JS in-browser (`routingEngine.js`) |
| API client | Centralised `api.js` with content-type guard (no raw `fetch()` calls in components) |

### Backend — `backend/`

| Layer | Technology |
|---|---|
| Runtime | Node.js 24 |
| Framework | Express 5 |
| CORS | Explicit allowlist + Vercel preview wildcard |
| Data | Normalised JSON schedule (`mockGraphData.json`) |
| Deployment | Vercel Serverless (`@vercel/node`) |

### Monorepo root

`concurrently` runs both servers in one terminal (`npm run dev` at the root).

---

## Architecture

```
rail-finder/
├── backend/
│   └── src/
│       ├── server.js                  # Express entry-point / Vercel handler
│       ├── data/
│       │   └── mockGraphData.json     # Timetable (route-based schema)
│       └── controllers/
│           ├── routeController.js     # ETL: normalises routes → flat edges → BFS
│           ├── pnrController.js       # PNR status mock / API stub
│           └── liveStatusController.js
└── frontend/
    └── src/
        ├── data/
        │   └── mockRailwayData.json   # 45 JBN connection entries
        ├── services/
        │   ├── routingEngine.js       # In-browser graph engine
        │   └── api.js                 # Hardened fetch wrapper
        └── pages/
            ├── Home.jsx
            ├── SearchResults.jsx      # Accordion grouped by hub
            ├── PnrStatus.jsx
            └── LiveStatus.jsx
```

**ETL pipeline:** `routeController.js` normalises the raw timetable JSON into flat directed edges (`from → to`, departure/arrival times, running days).
The routing algorithm (`buildAdjacency` + BFS) receives only this edge array — swap the file for a live API call and nothing else changes.

**Absolute time math:** every time is converted to `calendarDay × 1440 + clockMinutes` before any comparison, eliminating string-comparison bugs and handling multi-day journeys transparently.

---

## Run Locally

### Prerequisites

- Node.js 18+
- npm 9+

### Install

```bash
git clone https://github.com/AarzooKhan7/rail-finder.git
cd rail-finder
npm run install:all          # installs root + backend + frontend deps
```

### Start development servers

```bash
npm run dev
```

This starts both servers concurrently:

| Server | URL |
|---|---|
| Express API | `http://localhost:3000` |
| Vite frontend | `http://localhost:5173` |

Vite proxies `/api/*` to port 3000 in development — no CORS or manual port-switching needed.

### Build for production

```bash
npm run build                # outputs frontend/dist/
```

---

## Deployment

The project deploys as **two independent Vercel projects**:

| Project | Root directory | Config |
|---|---|---|
| Backend (API) | repo root | `vercel.json` → `@vercel/node` |
| Frontend (UI) | `frontend/` | `frontend/vercel.json` → Vite + SPA rewrites |

The frontend reads `import.meta.env.PROD` at build time to switch between the Vite proxy (dev) and the absolute backend URL (prod).

---

## Live Demo

**[railfinder-ui.vercel.app](https://railfinder-ui.vercel.app/)**

Try searching **JBN → RKMP** or **JBN → BPL** with any date.

---

## Author

Built by **Arzoo Khan** — [github.com/AarzooKhan7](https://github.com/AarzooKhan7)
