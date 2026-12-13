# Event Ticket Booking: Client

React + Vite + Tailwind single-page app.

## Run
```bash
npm install
Copy-Item .env.example .env
npm run dev              # http://localhost:5173
npm run build
```
- `VITE_API_BASE_URL`: backend base URL (default `http://localhost:3000/api`).
- `VITE_USE_MOCK_DATA=true`: show in-memory sample events only. Registration and login still use the backend; booking sample events is disabled. Sample events are not saved to the database. Admin access requires a real administrator account.

## Connect to the backend

1. Start the server and MySQL database using the setup instructions in `../README.md`.
2. Set `JWT_SECRET` in the server's local environment to a long, random secret. Set `CLIENT_ORIGINS` to the exact frontend origin(s), comma-separated; for example, `http://localhost:5173` for local Vite.
3. Keep `VITE_USE_MOCK_DATA=false` and set `VITE_API_BASE_URL=http://localhost:3000/api` in this directory's `.env`.
4. Restart Vite after changing `.env`, then register or log in through the UI.

Public registration always creates a customer account. To provision an administrator, first register that person's account normally, verify their identity, then have an authorized database operator promote only that account (`UPDATE users SET role = 'admin' WHERE email = '<verified-email>';`). Do not expose this database operation as a public endpoint or use it against an unintended database.

The admin event table and event detail fallback use the backend's upcoming-event listing. The backend currently has no single-event read endpoint, so a directly opened detail URL can only be resolved from the first 100 upcoming events; links clicked from the listing pass the event through navigation state.

## Structure
`services/api.js` is the only file that talks to the backend and the only place that maps backend field names. Adjust its mappers if your responses differ.
