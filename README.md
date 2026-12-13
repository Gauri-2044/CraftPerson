# Event Ticket Booking System

A full-stack application for discovering upcoming events, managing event inventory, and booking tickets.

## Overview

The application lets visitors browse and search upcoming events, then register or log in to book tickets and view their booking history. A booking reserves seats and records the price at the time of purchase.

There are two roles: customers can book and cancel eligible bookings, while administrators can create, update, and delete events and add seats. The React client communicates with an Express REST API backed by MySQL.

## Features

### Authentication

- Register and log in with email and password.
- Passwords are hashed before storage; login returns a signed JWT.
- Protected routes require authentication; event management and inventory changes require the administrator role.
- Public registration always creates a customer account.

### Event management

- List upcoming events and search by name, venue, category, date range, and price.
- Paginate and sort event results.
- Administrators can create, update, and delete events. Events with booking history cannot be deleted.

### Ticket booking

- Book multiple tickets for an upcoming event.
- Validate available seats and reserve inventory transactionally to prevent overselling.
- Save the unit-price snapshot and total price on each booking.
- View booking history and cancel a confirmed booking before the event starts. Cancellation restores seats once.

### Admin operations

- Manage events from the admin dashboard.
- Add seats while preserving already-booked inventory.
- View upcoming event inventory.

## Technology stack

| Area | Technologies |
| --- | --- |
| Frontend | React 18, React Router 6, Vite 5, Tailwind CSS 3 |
| Backend | Node.js (ES modules), Express 5 |
| Database | MySQL 8.x, `mysql2` |
| Query builder and migrations | Knex 3 |
| Authentication | JSON Web Tokens (`jsonwebtoken`), password hashing (`bcryptjs`) |
| Testing | Vitest 5, Supertest 7 |
| Development tools | npm, Vite, Nodemon, dotenv |

The package manifests do not pin a Node.js engine range. Node.js 20 LTS is recommended.

## System architecture

The Vite-built React single-page application calls the Express API. CORS and JSON parsing are applied in the app; authentication and administrator authorization are route middleware. Controllers delegate business rules to services, which use Knex-backed models to access MySQL.

```mermaid
flowchart LR
    UI[React frontend] -->|HTTP / JSON| API[Express REST API]
    API --> APP[App middleware: CORS, JSON]
    APP --> ROUTES[API routes]
    ROUTES -. protected routes .-> AUTH[JWT authentication and admin authorization]
    ROUTES --> CTRL[Controllers]
    CTRL --> SVC[Services]
    SVC --> MODELS[Knex database models]
    MODELS --> DB[(MySQL)]
```

## Project structure

```text
CraftPerson/
├── client/
│   ├── src/
│   │   ├── components/       # Shared UI components
│   │   ├── context/          # Client authentication state
│   │   ├── pages/            # Event, booking, login, registration, and admin pages
│   │   ├── services/         # API client and optional in-memory mock API
│   │   └── utils/            # Client formatting helpers
│   ├── .env.example          # Vite environment variable template
│   ├── package.json
│   └── vite.config.js
├── server/
│   ├── database/             # Local database creation SQL
│   ├── scripts/              # Development event seed script
│   ├── src/
│   │   ├── config/           # Database configuration
│   │   ├── controllers/      # HTTP request handlers
│   │   ├── db/migrations/    # Knex schema migrations
│   │   ├── middleware/       # JWT and administrator authorization
│   │   ├── models/           # Database access
│   │   ├── routes/           # Express API routes
│   │   └── services/         # Authentication, event, and booking rules
│   ├── tests/                # API integration, model, CORS, and health tests
│   ├── .env.example          # Backend environment variable template
│   ├── app.js                # Express application and route registration
│   ├── knexfile.js           # Knex environment configuration
│   ├── package.json
│   └── server.js             # HTTP server entry point
├── README.md
└── .gitignore
```

The backend also includes `server/Backend_Requirements_and_Design_v1.pdf`, a project requirements and design document.

## Database design

Knex migrations create three tables:

| Table | Purpose and constraints |
| --- | --- |
| `users` | User identity, password hash, and `customer` or `admin` role. Email is unique; new accounts default to `customer`. |
| `events` | Event details, start time, price, total seats, and available seats. Event code is unique; checks prevent negative prices or seat counts and prevent available seats exceeding total seats. |
| `bookings` | User and event references, ticket quantity, unit-price snapshot, total price, status, and booking/cancellation times. User and event foreign keys restrict deletion. |

One user can have many bookings, and one event can have many bookings. Booking transactions coordinate seat reservation and booking creation. Cancellation changes the booking status and restores inventory in a transaction. The price snapshot preserves the purchase price if the event price changes later.

## API documentation

The API is mounted at `/api`. Unless noted, request bodies are JSON. Protected endpoints require `Authorization: Bearer <JWT>`.

| Method and route | Access | Purpose | Success |
| --- | --- | --- | --- |
| `POST /api/auth/register` | Public | Create a customer account | `201` |
| `POST /api/auth/login` | Public | Verify credentials and issue a JWT | `200` |
| `GET /api/events` | Public | List upcoming events; supports pagination and sorting | `200` |
| `GET /api/events/search` | Public | Search upcoming events with filters, pagination, and sorting | `200` |
| `POST /api/events` | Admin | Create an event | `201` |
| `PUT /api/events/:id` | Admin | Update event details; inventory cannot be changed here | `200` |
| `DELETE /api/events/:id` | Admin | Delete an event without booking history | `204` |
| `POST /api/events/:id/add-seats` | Admin | Increase event capacity and available seats | `200` |
| `POST /api/events/:id/book` | Authenticated user | Book tickets | `201` |
| `GET /api/bookings/me` | Authenticated user | View the caller's booking history | `200` |
| `POST /api/bookings/:id/cancel` | Booking owner | Cancel an eligible booking | `200` |
| `GET /health` | Public | Check whether the API is responding | `200` |

Validation errors generally return `400`; missing or invalid authentication returns `401`; insufficient permissions return `403`; missing records return `404`; duplicate or conflicting operations return `409`. Deleting an event with booking history returns `409`.

### Authentication examples

Register with a name, valid email, and password of at least eight characters:

```http
POST /api/auth/register
Content-Type: application/json

{
  "name": "Asha Patel",
  "email": "asha@example.com",
  "password": "replace-with-a-password"
}
```

Registration returns `message`, `user`, and the user fields (`id`, `name`, `email`, and `role`) at the top level. Passwords and password hashes are not returned. New registrations always have the `customer` role.

```http
POST /api/auth/login
Content-Type: application/json

{
  "email": "asha@example.com",
  "password": "replace-with-a-password"
}
```

Successful login returns a `token` and a `user` object containing `id`, `name`, `email`, and `role`.

### Event examples

Create an event. `startsAt` must be a valid timestamp; `ticketPrice` must be non-negative; `seatsAvailable` must be a positive integer.

```http
POST /api/events
Authorization: Bearer <admin-jwt>
Content-Type: application/json

{
  "eventCode": "MUSIC-2027-001",
  "name": "Live Music Night",
  "venue": "City Arena",
  "category": "concert",
  "startsAt": "2027-06-20T18:00:00.000Z",
  "ticketPrice": 799,
  "seatsAvailable": 100
}
```

The response contains the event fields: `id`, `eventCode`, `name`, `venue`, `category`, `startsAt`, `ticketPrice`, `totalSeats`, and `seatsAvailable`. Listing and search responses have the shape `{ "data": [...], "pagination": { "page", "limit", "totalItems", "totalPages" } }`.

`GET /api/events` accepts `page`, `limit`, `sortBy`, and `sortOrder`. Defaults are page `1`, limit `10`, `startsAt`, and `asc`; the maximum limit is `100`. `sortBy` supports `startsAt`, `ticketPrice`, or `name`.

`GET /api/events/search` also accepts `name` and `venue` (case-insensitive partial matches), `category` (exact match), `dateFrom`, `dateTo`, `minPrice`, and `maxPrice`. Dates use UTC `YYYY-MM-DD` or UTC ISO timestamp values.

### Booking and inventory examples

Book tickets; the price is read from the event, not from the request:

```http
POST /api/events/42/book
Authorization: Bearer <user-jwt>
Content-Type: application/json

{
  "tickets": 2
}
```

The `201` response contains `message` and a `booking` with `id`, `eventId`, `tickets`, `unitPrice`, `totalPrice`, `status`, and `bookedAt`.

View booking history with `GET /api/bookings/me`. The response is `{ "data": [...] }`; each booking includes its event details, ticket count, saved prices, status, and booking time.

Cancel a booking before its event starts. Only the booking owner can cancel it:

```http
POST /api/bookings/123/cancel
Authorization: Bearer <user-jwt>
```

The `200` response contains `message` and `booking` with `id`, `status`, and `cancelledAt`. The endpoint accepts no required request body.

Add seats as an administrator:

```http
POST /api/events/42/add-seats
Authorization: Bearer <admin-jwt>
Content-Type: application/json

{
  "seats": 50
}
```

The `200` response contains `message` and an `event` with `id`, `totalSeats`, and `availableSeats`. There is currently no `GET /api/events/:id` endpoint.

## Installation and local setup

### Prerequisites

- Git
- Node.js 20 LTS (recommended) and npm
- MySQL 8.x. MySQL 5.7 can run the migrations, but its check-constraint enforcement is unreliable.

### 1. Clone the repository

```bash
git clone https://github.com/Gauri-2044/CraftPerson.git
cd CraftPerson
```

### 2. Install and configure the backend

In a terminal:

```powershell
cd server
npm install
Copy-Item .env.example .env
```

Edit `server/.env` with local MySQL credentials. Use the variable names shown in the [Environment variables](#environment-variables) section.

### 3. Create local databases

In MySQL Workbench, open and execute `server/database/create-databases.sql`. This creates `event_ticket_booking_dev` and `event_ticket_booking_test`. The migrations create the tables.

### 4. Run migrations and optional development seed

From the `server` directory:

```powershell
npm run migrate:dev
npm run db:check
npm run seed:dev
```

`npm run seed:dev` inserts or updates the fixed demo events. It does not truncate tables or modify users and bookings. Production seeding is deliberately refused.

### 5. Start the backend

From `server`:

```powershell
npm run dev
```

The API listens on port `3000` by default. `npm start` starts the same server without Nodemon.

### 6. Install and configure the frontend

Open a second terminal at the repository root:

```powershell
cd client
npm install
Copy-Item .env.example .env
npm run dev
```

The frontend is available at `http://localhost:5173`. Its `.env` should point `VITE_API_BASE_URL` to `http://localhost:3000/api` and set `VITE_USE_MOCK_DATA=false` to use the backend. Restart Vite after changing environment variables.

To create a production frontend build, run `npm run build` from `client`.

### Administrator account

Public registration cannot assign the admin role. Register normally, verify the account, then have an authorized database operator promote that specific account in the intended database:

```sql
UPDATE users
SET role = 'admin'
WHERE email = 'verified-admin@example.com';
```

Log in again after promotion so the new JWT contains the updated role. Do not expose this database operation through a public endpoint.

## Environment variables

Use the tracked `.env.example` files as templates. Replace placeholders locally; never commit `.env`, `.env.local`, passwords, or real JWT secrets. The backend `.gitignore` excludes local environment files while allowing `.env.example`.

### Backend: `server/.env`

```dotenv
NODE_ENV=development
PORT=3000
JWT_SECRET=<long-random-local-secret>
JWT_EXPIRES_IN=1h
CLIENT_ORIGINS=http://localhost:5173,http://127.0.0.1:5173

DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=<local-mysql-user>
DB_PASSWORD=<local-mysql-password>
DB_NAME=event_ticket_booking_dev

TEST_DB_HOST=127.0.0.1
TEST_DB_PORT=3306
TEST_DB_USER=<local-test-mysql-user>
TEST_DB_PASSWORD=<local-test-mysql-password>
TEST_DB_NAME=event_ticket_booking_test
```

Production uses `MYSQL_URL` or all five variables `MYSQLHOST`, `MYSQLPORT`, `MYSQLUSER`, `MYSQLPASSWORD`, and `MYSQLDATABASE`. `CLIENT_ORIGINS` is a comma-separated allowlist of exact browser origins; production has no default allowed origins.

### Frontend: `client/.env`

```dotenv
VITE_API_BASE_URL=http://localhost:3000/api
VITE_USE_MOCK_DATA=false
```

Set `VITE_USE_MOCK_DATA=true` to show in-memory sample events while keeping registration, login, bookings, and admin operations connected to the backend. Booking sample events is disabled, and sample events are not saved to MySQL.

### Optional Railway and Vercel deployment

No hosting configuration file is checked into this repository. For a Railway backend service, set the root directory to `/server`, use `npm start`, and configure production database variables, `JWT_SECRET`, `JWT_EXPIRES_IN`, and `CLIENT_ORIGINS` in Railway. The Railway MySQL variable references shown in `server/.env.example` can be used when the database service is named `MySQL`. Run production migrations with:

```bash
npx knex migrate:latest --env production
```

For Vercel, use `client` as the root directory and set `VITE_API_BASE_URL` to the backend URL ending in `/api`; set `VITE_USE_MOCK_DATA=false`. Rebuild/redeploy the frontend after changing Vite environment variables. No live deployment URL is documented here.

## Testing

The backend uses Vitest and Supertest. Tests cover authentication and registration, events and search, booking and cancellation, inventory updates, CORS, health checks, models, and database configuration.

Configure a separate local test database using all `TEST_DB_*` variables in `server/.env`, then, from `server`, run:

```powershell
npm run migrate:test
npm test
```

`npm test` sets `NODE_ENV=test`. The test database configuration refuses non-local hosts; tests must not use a production database. `npm run test:watch` runs Vitest in watch mode. The client package currently has no test script; use `npm run build` from `client` to verify its production build.

## Screenshots

No application screenshots are currently included in the repository. Add genuine screenshots of the event listing, event details/booking flow, booking history, and admin event management, then link them here.

## My AI Usage

GitHub Copilot in VS Code was used during development to discuss requirements and architecture, suggest and review implementation and tests, help debug issues, and assist with documentation. Suggestions were reviewed, tested where applicable, and modified to fit the project; AI output was not accepted as a substitute for understanding or verification.

There is currently no `prompts/` directory in the repository. The internship requires complete AI interaction records in `prompts/`; maintain and include those records separately rather than replacing them with this summary.

## Future improvements

- Add email verification and password reset workflows.
- Expand automated frontend tests.
- Add production monitoring and database backup procedures.
- Review additional API abuse protections, such as rate limiting.

## Author

Gauri-2044
