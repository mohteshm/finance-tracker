# Finova

A personal finance tracker for recording transactions, understanding spending, and planning recurring expenses. Finova includes a React client and an Express/MongoDB API.

## Features

- JWT-based registration and sign-in
- Transaction creation, editing, search, date/type filters, pagination, and CSV export
- Dashboard totals, category breakdowns, and six-month cash-flow chart
- Monthly category budgets with spending progress
- Recurring income and expense schedules
- Amounts stored and aggregated as integer minor units to avoid floating-point calculation drift
- Responsive client layout

## Technology

- **Client:** React, TypeScript, Vite, Recharts
- **API:** Node.js, Express, Mongoose, JWT
- **Database:** MongoDB

## Run locally

Requirements: Node.js 22.12 or later and a MongoDB instance.

1. Copy `server/.env.example` to `server/.env`.
2. Set `MONGODB_URI` to your MongoDB connection string and replace `JWT_SECRET` with a unique random value of at least 32 characters. For example:

   ```sh
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

3. In a terminal, install dependencies and start the API:

   ```sh
   cd server
   npm ci
   npm run dev
   ```

4. In a second terminal, install dependencies and start the client:

   ```sh
   cd client
   npm ci
   npm run dev
   ```

5. Open the local URL printed by Vite. Its `/api` proxy forwards requests to `http://localhost:5000`.

The client uses `VITE_CURRENCY` for amount formatting. Copy `client/.env.example` to `client/.env` to customize it. For a separately hosted client, set `VITE_API_URL` to the API base URL and configure `CLIENT_ORIGIN` on the API to the exact client origin (multiple comma-separated origins are supported).

Amounts are limited to two decimal places. The app does not perform currency conversion; configure one currency consistently for the client and the data entered into the API.

## API routes

All routes except health and authentication require `Authorization: Bearer <token>`.

| Route | Purpose |
| --- | --- |
| `GET /api/health` | Health check |
| `POST /api/auth/register`, `POST /api/auth/login` | Create an account or sign in |
| `/api/transactions` | List, create, update, and delete transactions |
| `GET /api/transactions/analytics` | Income, expenses, category totals, and monthly trends |
| `GET /api/transactions/export.csv` | Download filtered transactions |
| `/api/budgets` | Create and view monthly category budgets and progress |
| `/api/recurring` | Manage recurring transaction schedules |

## Checks

Run these from their respective directories:

```sh
# API tests (uses an ephemeral MongoDB; the first run may download its binary)
cd server
npm test
npm audit

# Client checks
cd ../client
npm run lint
npm run build
npm audit
```

GitHub Actions runs the server tests and client lint/build on pushes and pull requests.

## Updating an existing database

The current schema stores amounts as integer cents. If your MongoDB database was created with an earlier version of this project, back it up and stop the API before deploying this schema. From `server`, run `npm run migrate:amounts` with the old database configured in `MONGODB_URI`, then deploy the updated API. The migration checks all records before writing and stops if any amount has more than two decimal places; review those records rather than silently rounding financial data. A fresh database does not need this migration.

## Deployment notes

GitHub is the source repository and CI host here; GitHub Pages cannot run the Express API or MongoDB. Host the API and database on services that support them, then deploy the client to a static host.

Build the client with `npm run build` in `client` and serve `client/dist` from a static host. Run the API as a Node.js service connected to a managed MongoDB database. Set `MONGODB_URI`, a strong `JWT_SECRET`, and `CLIENT_ORIGIN` in the API host's environment; set `VITE_API_URL` when the API is not served through the same origin. Serve the app over HTTPS and configure security headers, including a Content Security Policy, on the static host.

The API rate limiter uses in-memory storage and is intended for a single API instance. For multiple replicas, configure a shared rate-limit store. If the API is behind a reverse proxy, set `TRUST_PROXY_HOPS` to the exact number of trusted proxy hops; do not enable broad proxy trust without confirming the hosting topology. Access tokens expire after one hour and users must sign in again; there is no refresh-token flow yet. Never publish `.env` files or production secrets.

This project is licensed under the MIT License; see [LICENSE](./LICENSE). Provider-specific hosting configuration is not included.
