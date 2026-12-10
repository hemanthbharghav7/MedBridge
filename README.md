# MEDBRIDGE — Healthcare Medicine Supply Chain Platform

MEDBRIDGE is a full-stack React + Express + MySQL platform connecting hospitals, clinics, and primary healthcare centres to prevent medicine stockouts, reduce expiry waste, and coordinate inter-facility transfers.

## Folder Structure

```text
MedBridge/
├── database/
│   ├── schema.sql                  # Full MySQL 8.0+ relational schema (16 tables)
│   └── migrations/                 # Non-destructive incremental SQL migrations
├── server/
│   ├── src/
│   │   ├── config/                 # Environment loader & MySQL connection pool
│   │   ├── middleware/             # JWT auth, role/facility guards, error handler
│   │   ├── routes/                 # Modular Express REST endpoints (facility + admin)
│   │   └── utils/                  # Audit logger & shared medicine code helper
│   └── .env.example                # Backend environment template (never commit .env)
├── src/
│   ├── components/                 # Shared UI, facility layout, inventory modals, admin layout
│   ├── context/                    # Facility & Admin session context
│   ├── pages/                      # Public pages, /app/* Facility Dashboard, /admin/* Admin Portal
│   ├── services/                   # Typed API clients
│   ├── types/                      # TypeScript domain contracts
│   └── utils/                      # Form validation & CSV/Excel spreadsheet parser
└── tests/
    └── core.test.mjs               # Automated unit & API security tests (`npm test`)
```

## Key Features

- **Facility Manager Console (`/app`):**
  - Batch-level inventory with oldest-first expiry prioritization, shared cross-facility `medicine_code`, single & bulk Excel/CSV import (with AI fallback), and CSV export.
  - Expiry Monitoring (expired, 30/60/90-day horizons, safe write-offs), Stock History ledger, Demand Forecasting, Procurement Planning, and Gemini + deterministic AI Q&A assistant.
  - Facility Network Map (`leaflet`), Shortage Needs & Surplus Sharing boards, and 9-step Transfer Requests (dual approval, stock reservation, dispatch, partial receipt reconciliation).
- **Network Admin Console (`/admin`):**
  - Network-wide KPIs, interactive Centres Map & Live Stock Explorer, Transfers/Shortages/Surplus monitor, Medicine List & Request approvals, User/Centre access controls, and Activity Logs.

## Scripts

```bash
npm run dev      # Start frontend (Vite) + backend (Express)
npm run build    # TypeScript check + production Vite build
npm test         # Run automated test suite (node --test)
```

## Security Practices

- Secrets (`DB_PASSWORD`, `JWT_SECRET`, `GEMINI_API_KEY`) are kept strictly in `server/.env` (gitignored).
- Passwords are hashed with `bcryptjs`; sessions use signed JWTs (`httpOnly` cookie + Bearer).
- `helmet` HTTP security headers and `express-rate-limit` on `/api/auth` and `/api/ai`.
- Strict role (`requireRole`) and facility isolation (`requireFacilityScope`) on all protected endpoints.
