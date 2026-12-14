# Gathr — Event Ticket Booking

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

Set the MySQL credentials and a strong `JWT_SECRET` in `server/.env`. Create the development and test databases using `server/database/create-databases.sql`. Then run:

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

All API routes use the `/api` prefix. Protected routes require a bearer token.

| Method and route | Purpose |
| --- | --- |
| `POST /auth/register`, `POST /auth/login` | Register and sign in |
| `GET /events`, `GET /events/search` | Browse, filter, and sort events |
| `POST /events`, `PUT /events/:id`, `DELETE /events/:id` | Admin event management |
| `POST /events/:id/add-seats` | Add event inventory |
| `POST /events/:id/book` | Book tickets |
| `GET /bookings/me`, `POST /bookings/:id/cancel` | View or cancel bookings |
| `GET /health` | Check API availability |

## Tests

**Backend (December 14, 2026):** 138 passed, 0 failed (14 test files). Tests cover authentication, event search and inventory, booking and cancellation, models, CORS, health checks, and database configuration.

**Coverage:** 87.6% statements · 80.31% branches · 93.85% functions · 89.7% lines.

Run `npm test -- --coverage` from `server` after configuring `TEST_DB_*` in `server/.env`. The frontend build could not be verified: Windows Application Control blocked Rollup's native module.

## Security notes

The current client stores its JWT in `localStorage`, which can expose it to successful cross-site scripting. The API does not currently have rate limiting. Address both before exposing the app to untrusted production traffic.

## AI usage

GitHub Copilot in VS Code assisted with requirements, implementation, tests, debugging, and documentation. Suggestions were reviewed and adapted; generated output was not treated as a substitute for testing or understanding the code.
