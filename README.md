# CraftPerson Event Ticket Booking API

This repository contains the Express application and the MySQL database foundation for an event ticket booking system.

## Database setup

### Prerequisites

- Node.js and npm
- MySQL 8.x (MySQL 5.7 can run migrations, but CHECK constraint enforcement is unreliable)
- A local MySQL user with permission to create databases and tables

Install dependencies:

```powershell
cd server
npm install
```

Copy `.env.example` to `.env`, then set local credentials. Never commit `.env`.

### Create local databases

Run the SQL in MySQL Workbench or the MySQL CLI:

```sql
SOURCE C:/path/to/CraftPerson/server/database/create-databases.sql;
```

The script creates `event_ticket_booking_dev` and `event_ticket_booking_test` with `utf8mb4`. Tables are created only by Knex migrations.

For MySQL Workbench, open `database/create-databases.sql`, connect to MySQL, and execute the complete script.

### Environment variables

Development:

```text
NODE_ENV=development
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=your_username
DB_PASSWORD=your_password
DB_NAME=event_ticket_booking_dev
```

Testing:

```text
TEST_DB_HOST=127.0.0.1
TEST_DB_PORT=3306
TEST_DB_USER=your_test_username
TEST_DB_PASSWORD=your_test_password
TEST_DB_NAME=event_ticket_booking_test
```

The test environment has no fallback to the development database.

The backend also requires a long, unique `JWT_SECRET` to issue and verify login tokens. Configure `CLIENT_ORIGINS` as a comma-separated list of exact frontend origins (for example `http://localhost:5173`); production has no wildcard/default CORS origins.

### Migrations

```powershell
npm run migrate:dev
npm run migrate:test
npm run migrate:status
npm run migrate:rollback
npm run migrate:rollback:test
```

Do not use normal development/test commands to migrate production. Production is intentionally separate:

```powershell
cross-env NODE_ENV=production knex migrate:latest
```

### Railway MySQL

Configure these variable references on the Railway backend service:

```text
MYSQLHOST=${{MySQL.MYSQLHOST}}
MYSQLPORT=${{MySQL.MYSQLPORT}}
MYSQLUSER=${{MySQL.MYSQLUSER}}
MYSQLPASSWORD=${{MySQL.MYSQLPASSWORD}}
MYSQLDATABASE=${{MySQL.MYSQLDATABASE}}
```

- On Railway, the backend should use MySQL private networking.
- Outside Railway, use the MySQL service TCP Proxy host and port.
- Do not expose or log production credentials.
- Automated tests always use `TEST_DB_*` and must never run against production.

### Database connectivity

```powershell
npm run db:check
```

This script executes `SELECT 1` and exits with a failure if the configured database cannot be reached.

### Development event demo data

After applying development migrations, populate or refresh the fixed demo events:

```powershell
npm run seed:dev
```

The seed upserts only `DEMO-EVT-001` through `DEMO-EVT-015`; it does not truncate tables or touch users or bookings. Re-running it updates the same demo events. If a demo event has booking history, its seat inventory is preserved. Production seeding is refused. A local test database seed is available only through the explicit `npm run seed:test` command.

### Models

- `src/models/user.model.js`: user data access and safe public projections.
- `src/models/event.model.js`: event data access, allowlisted search, pagination and conditional inventory updates.
- `src/models/booking.model.js`: booking data access and conditional confirmed-to-cancelled transitions.

All models accept an optional Knex transaction as their final argument. No model performs HTTP handling or password hashing.

### Tests

```powershell
npm test
npm run test:watch
```

Model tests require a running MySQL instance and an explicitly configured test database. Vitest does not substitute an in-memory database.

## Event API

- `GET /api/events` is public and returns upcoming events ordered by start time.
- `GET /api/events/search` is public and supports `name`, `venue`, `category`, `dateFrom`, `dateTo`, `minPrice`, `maxPrice`, `page`, `limit`, `sortBy`, and `sortOrder`.
- `name` and `venue` are case-insensitive partial matches; `category` is exact. Date filters are inclusive UTC calendar dates (`YYYY-MM-DD`; UTC ISO timestamps are also accepted).
- Pagination defaults to `page=1` and `limit=10`; limits above 100 are capped. Sorting supports `startsAt`, `ticketPrice`, or `name`, with `asc` or `desc` order and event ID as a stable tie-breaker.
- Event list/search responses use `{ data, pagination }`, where pagination includes `page`, `limit`, `totalItems`, and `totalPages` (`0` when no results match).
- `POST /api/events`, `PUT /api/events/:id`, and `DELETE /api/events/:id` require a signed Bearer JWT with the `admin` role.
- Set a long, unique `JWT_SECRET` in the local environment and hosting service; never commit the real value.
- Event inventory cannot be changed through `PUT`. An event with booking history cannot be hard-deleted.

### Authentication API

- `POST /api/auth/register` creates a customer account and returns safe user details; public registration cannot assign the admin role.
- `POST /api/auth/login` accepts `{ "email": "user@example.com", "password": "..." }` and returns a signed Bearer token plus safe user details.
- Protected routes verify the token using `JWT_SECRET`; event writes and add-seats also require the admin role.

### Booking APIs

- `POST /api/events/:id/book` requires authentication and accepts `{ "tickets": 2 }`. It returns 201 with a booking confirmation. The caller identity comes from the JWT; price is read from the event record.
- `GET /api/bookings/me` requires authentication and returns only the caller's booking history, including confirmed and cancelled records with event details and price snapshots.
- `POST /api/bookings/:id/cancel` requires the booking owner. Cancellation is allowed only before the event starts and restores inventory once.
- `POST /api/events/:id/add-seats` requires an admin and accepts `{ "seats": 50 }`. It increases total and available seats atomically without changing event details or existing booked quantity.