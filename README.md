# Gathr — Event Ticket Booking

[![CI](https://github.com/Gauri-2044/CraftPerson/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Gauri-2044/CraftPerson/actions/workflows/ci.yml)

Gathr is a full-stack event booking app. Visitors can browse and search events; registered users can book tickets and manage bookings; administrators can manage events and inventory.

**Live demo:** [event-booking-phi-one.vercel.app](https://event-booking-phi-one.vercel.app)

## Screenshots

| Events | Sign up |
| --- | --- |
| ![Event listing](ss/Screenshot%202026-12-14%20162223.png) | ![Sign-up form](ss/Screenshot%202026-12-14%20162237.png) |

| Event booking | My bookings |
| --- | --- |
| ![Event booking](ss/Screenshot%202026-12-14%20162306.png) | ![My bookings](ss/Screenshot%202026-12-14%20162327.png) |

## Tech stack

- **Frontend:** React, React Router, Vite, Tailwind CSS
- **Backend:** Node.js, Express
- **Database:** MySQL and Knex
- **Authentication:** JWT and bcrypt
- **Tests:** Vitest and Supertest

## Run locally

### Requirements

- Node.js 20 LTS recommended, npm
- MySQL 8.x

### Backend

```powershell
cd server
npm install
Copy-Item .env.example .env
```

Set the MySQL credentials and a strong `JWT_SECRET` in `server/.env`. For production, set `CLIENT_ORIGINS` to the exact frontend origin. If deployed behind a trusted reverse proxy, set `TRUST_PROXY_HOPS` to its hop count. Create the development and test databases using `server/database/create-databases.sql`. Then run:

```powershell
npm run migrate:dev
npm run seed:dev
npm run dev
```

The API starts at `http://localhost:3000`.

### Frontend

In another terminal:

```powershell
cd client
npm install
Copy-Item .env.example .env
npm run dev
```

Set `VITE_API_BASE_URL=http://localhost:3000/api` in `client/.env`. The app runs at `http://localhost:5173`.

Public registration creates customer accounts only. To grant administrator access, an authorized database operator must promote the account in the local database.

## API

All API routes use the `/api` prefix. Browser requests use an `HttpOnly` session cookie; bearer tokens are also accepted by the API.

| Method and route | Purpose |
| --- | --- |
| `POST /auth/register`, `POST /auth/login` | Register and sign in |
| `GET /events`, `GET /events/search` | Browse, filter, and sort events |
| `POST /events`, `PUT /events/:id`, `DELETE /events/:id` | Admin event management |
| `POST /events/:id/add-seats` | Add event inventory |
| `POST /events/:id/book` | Book tickets (`Idempotency-Key` header required; reuse it to safely retry the same request) |
| `GET /bookings/me`, `POST /bookings/:id/cancel` | View or cancel bookings |
| `GET /health` | Check API availability |

## Tests

**Backend (December 14, 2026):** 143 passed, 0 failed (16 test files). Tests cover authentication, cookie security, event search and inventory, booking and cancellation, models, CORS, rate limiting, health checks, and database configuration.

**Coverage:** 87.11% statements · 77.88% branches · 94.26% functions · 89.34% lines.

Run `npm test -- --coverage` from `server` after configuring `TEST_DB_*` in `server/.env`. The frontend production build also passed.

GitHub Actions runs MySQL migrations, backend tests with coverage, and the frontend build on pushes and pull requests to `main`.

## Security notes

Browser sessions use an `HttpOnly` JWT cookie instead of storing the token in `localStorage`. Production cookies use `Secure` and `SameSite=None`; state-changing cookie requests require an allowed `Origin`. The API limits traffic to 300 requests per IP per 15 minutes, login to 10 attempts per 15 minutes, and registration to 5 attempts per hour. Limits use in-memory storage per server process; use a shared store when running multiple instances. Configure `TRUST_PROXY_HOPS` only for known reverse proxies so client IP-based limits work correctly.

## AI usage

GitHub Copilot in VS Code assisted with implementation, tests, debugging, and documentation. Suggestions were reviewed and adapted.
