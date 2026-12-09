# E-Commerce API

A secure REST API for an e-commerce application. It covers **authentication** (signup, email
verification, login, refresh, logout, password reset, profile) and the **product catalogue**
(listing and detail). Cart, checkout, orders and payments are intentionally out of scope.

## Tech stack

| Concern    | Choice                                                     | Why                                                       |
| ---------- | ---------------------------------------------------------- | --------------------------------------------------------- |
| Runtime    | Node.js ≥ 20, TypeScript (strict)                          | Type safety, wide ecosystem                               |
| HTTP       | Express 5                                                  | Stable, minimal; forwards async errors natively           |
| Database   | PostgreSQL 17 + Prisma 7 (`@prisma/adapter-pg`)            | Parameterized queries, typed client, versioned migrations |
| Validation | Zod 4                                                      | One schema gives runtime validation and TypeScript types  |
| Passwords  | Argon2id (OWASP parameters)                                | Memory-hard, current best practice                        |
| Tokens     | JWT (HS256) access tokens + opaque rotating refresh tokens |                                                           |
| Email      | Nodemailer (any SMTP provider)                             | Provider-agnostic                                         |
| Security   | Helmet, CORS allowlist, express-rate-limit                 |                                                           |
| Logging    | Pino (sensitive fields redacted)                           | Fast structured JSON logs                                 |
| Tests      | Vitest + Supertest against a real PostgreSQL database      |                                                           |
| Docs       | OpenAPI 3.1 + Swagger UI                                   |                                                           |

## Project structure

```
src/
  app.ts                  Express app (middleware, routes, error handling)
  server.ts               HTTP server bootstrap and graceful shutdown
  config/                 Validated environment config and logger
  db/prisma.ts            Shared Prisma client
  docs/swagger.ts         Swagger UI / OpenAPI JSON (non-production only)
  email/                  SMTP mailer and HTML/text email templates
  utils/                  Small helpers: errors, JWT, password hashing, tokens, responses
  types/                  Shared TypeScript types (e.g. `req.auth`)
  middlewares/            Authentication, rate limits, security headers, error handler
  modules/
    auth/                 routes → controller → service (+ validation, session and email-token services)
    products/             routes → controller → service (+ validation)
  generated/prisma/       Generated Prisma client (git-ignored, created by `prisma generate`)
prisma/
  schema.prisma           Data model
  migrations/             SQL migrations
  seed.ts                 Development seed data
tests/
  unit/                   Pure function tests
  integration/            HTTP tests against the app and a real database
  helpers/                Test fixtures
docs/openapi.yaml         API specification
```

Controllers only parse input and shape responses. Business logic lives in services, and
Prisma is used directly from services because a separate repository layer would add little here.

## Getting started

Requirements: Node.js 20.11+, Docker (for PostgreSQL and Mailpit).

```bash
npm install                 # also generates the Prisma client
cp .env.example .env        # then set JWT_ACCESS_SECRET (see below)
docker compose up -d        # PostgreSQL on :5433 (+ test database), Mailpit on :1025/:8025
npm run db:migrate          # apply migrations to the development database
npm run db:seed             # optional sample categories and products
npm run dev                 # http://localhost:3000
```

Generate a secret with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

- API docs (Swagger UI): http://localhost:3000/docs
- Emails sent in development: http://localhost:8025 (Mailpit)
- Health check: `GET /health`

### Scripts

| Script               | Description                              |
| -------------------- | ---------------------------------------- |
| `npm run dev`        | Start with auto-reload                   |
| `npm run build`      | Compile TypeScript to `dist/`            |
| `npm start`          | Run the compiled server                  |
| `npm test`           | Run all tests                            |
| `npm run lint`       | ESLint (type-aware)                      |
| `npm run format`     | Prettier                                 |
| `npm run typecheck`  | TypeScript without emitting              |
| `npm run db:migrate` | Create/apply migrations in development   |
| `npm run db:deploy`  | Apply pending migrations (production/CI) |
| `npm run db:seed`    | Seed sample data                         |

## Database and migrations

The schema is in `prisma/schema.prisma`; migrations are in `prisma/migrations`.

- **Change the schema:** edit `schema.prisma`, then run `npm run db:migrate -- --name <change>`.
  This creates a SQL migration, applies it and regenerates the client. Commit the migration.
- **Deploy:** run `npm run db:deploy` (`prisma migrate deploy`) as a release step before starting
  the new version. It only applies committed migrations and never resets data.

Tables: `users`, `sessions` (one per login, holds the current refresh-token hash), `user_tokens`
(email verification and password reset tokens, hashed), `categories`, `products`.
Unique constraints cover user email, product slug, category slug and token hash. Indexes support
listing published products by date or price and filtering by category.

## Environment variables

All variables are validated at startup. The app refuses to start if any is invalid, and the error
names the variable without printing its value. See `.env.example`.

| Variable                       | Default                              | Description                                             |
| ------------------------------ | ------------------------------------ | ------------------------------------------------------- |
| `NODE_ENV`                     | `development`                        | `development`, `test` or `production`                   |
| `PORT`                         | `3000`                               | HTTP port                                               |
| `LOG_LEVEL`                    | `info`                               | Pino log level                                          |
| `DATABASE_URL`                 | required                             | PostgreSQL connection string                            |
| `JWT_ACCESS_SECRET`            | required                             | HMAC secret for access tokens (≥ 32 chars)              |
| `JWT_ISSUER` / `JWT_AUDIENCE`  | `ecommerce-api` / `ecommerce-client` | Checked on every token                                  |
| `ACCESS_TOKEN_TTL_SECONDS`     | `900`                                | Access token lifetime                                   |
| `REFRESH_TOKEN_TTL_DAYS`       | `7`                                  | Session lifetime (fixed from login)                     |
| `MAX_FAILED_LOGINS`            | `5`                                  | Wrong passwords before the account is locked            |
| `LOCKOUT_MINUTES`              | `15`                                 | Lock duration                                           |
| `EMAIL_VERIFICATION_TTL_HOURS` | `24`                                 | Verification link lifetime                              |
| `PASSWORD_RESET_TTL_MINUTES`   | `30`                                 | Reset link lifetime                                     |
| `APP_URL`                      | required                             | Frontend base URL used in email links                   |
| `EMAIL_FROM`                   | required                             | Sender, e.g. `Shop <no-reply@example.com>`              |
| `SMTP_HOST` / `SMTP_PORT`      | required / `587`                     | SMTP server                                             |
| `SMTP_SECURE`                  | `false`                              | `true` for implicit TLS (port 465)                      |
| `SMTP_USER` / `SMTP_PASS`      | empty                                | SMTP credentials                                        |
| `TRUST_PROXY_HOPS`             | `0`                                  | Number of reverse proxies in front of the app           |
| `CORS_ORIGINS`                 | empty                                | Comma-separated allowlist of browser origins            |
| `RATE_LIMIT_WINDOW_MS`         | `900000`                             | Rate-limit window                                       |
| `RATE_LIMIT_MAX`               | `300`                                | Requests per window per IP (all API routes)             |
| `AUTH_RATE_LIMIT_MAX`          | `10`                                 | Requests per window per IP, per sensitive auth endpoint |

In production the app also requires an `https` `APP_URL`, a non-empty `https` `CORS_ORIGINS`, and
a `JWT_ACCESS_SECRET` that is not the example value.

## API overview

Base path: `/api/v1`. The full specification with schemas is in `docs/openapi.yaml`
(also served at `/docs` outside production).

| Method | Path                        | Auth           | Description                            |
| ------ | --------------------------- | -------------- | -------------------------------------- |
| POST   | `/auth/signup`              | –              | Register; sends verification email     |
| POST   | `/auth/verify-email`        | –              | Verify email with token                |
| POST   | `/auth/resend-verification` | –              | Send a new verification email          |
| POST   | `/auth/login`               | –              | Log in                                 |
| POST   | `/auth/refresh`             | refresh cookie | Rotate refresh token, new access token |
| POST   | `/auth/logout`              | refresh cookie | End current session                    |
| POST   | `/auth/forgot-password`     | –              | Email a password reset link            |
| POST   | `/auth/reset-password`      | –              | Set a new password with token          |
| GET    | `/auth/me`                  | Bearer token   | Current user profile                   |
| GET    | `/products`                 | –              | List published products                |
| GET    | `/products/:idOrSlug`       | –              | Product detail                         |

### Response format

```json
{ "success": true, "data": { "...": "..." }, "meta": { "...": "only on lists" } }
```

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [{ "field": "email", "message": "Invalid email address" }]
  }
}
```

### Examples

**Signup** (the same response is returned if the email is already registered)

```bash
curl -X POST localhost:3000/api/v1/auth/signup \
  -H 'Content-Type: application/json' \
  -d '{"name":"Jane Doe","email":"jane@example.com","password":"Str0ngPassword"}'
```

```json
{
  "success": true,
  "data": { "message": "Registration received. Please check your email to verify your account." }
}
```

**Verify email:** the emailed link is `<APP_URL>/verify-email?token=<token>`. The frontend posts the token:

```bash
curl -X POST localhost:3000/api/v1/auth/verify-email \
  -H 'Content-Type: application/json' -d '{"token":"<token from email>"}'
```

**Login**

```bash
curl -i -X POST localhost:3000/api/v1/auth/login -c cookies.txt \
  -H 'Content-Type: application/json' \
  -d '{"email":"jane@example.com","password":"Str0ngPassword"}'
```

```json
{
  "success": true,
  "data": {
    "accessToken": "eyJhbGciOi...",
    "tokenType": "Bearer",
    "expiresIn": 900,
    "user": {
      "id": "39ddffd0-71dd-438c-8e05-3c4d8f8e1f0a",
      "name": "Jane Doe",
      "email": "jane@example.com",
      "role": "USER",
      "emailVerifiedAt": "2026-12-08T10:00:00.000Z",
      "createdAt": "2026-12-08T09:58:00.000Z"
    }
  }
}
```

The response also sets `refresh_token=...; Path=/api/v1/auth; HttpOnly; SameSite=Strict` (plus `Secure` in production).

**Profile**

```bash
curl localhost:3000/api/v1/auth/me -H 'Authorization: Bearer <accessToken>'
```

**Refresh / logout** (browsers send the cookie automatically when requests use `credentials: 'include'`)

```bash
curl -X POST localhost:3000/api/v1/auth/refresh -b cookies.txt -c cookies.txt
curl -X POST localhost:3000/api/v1/auth/logout -b cookies.txt
```

**Products**

```bash
curl 'localhost:3000/api/v1/products?search=phone&category=electronics&minPrice=10&maxPrice=500&sort=price_asc&page=1&limit=20'
curl localhost:3000/api/v1/products/wireless-headphones
```

```json
{
  "success": true,
  "data": [
    {
      "id": "ec5227a3-1bab-492d-bb3c-581e6de676b0",
      "name": "Wireless Headphones",
      "slug": "wireless-headphones",
      "description": "…",
      "price": "129.99",
      "imageUrl": null,
      "createdAt": "2026-12-07T21:50:28.799Z",
      "category": { "name": "Electronics", "slug": "electronics" }
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 1,
    "totalPages": 1,
    "hasNextPage": false,
    "hasPreviousPage": false
  }
}
```

List query parameters: `page` (1–1000), `limit` (1–100), `search` (name, case-insensitive),
`category` (slug), `minPrice`/`maxPrice` (decimal strings, inclusive),
`sort` (`newest` default, `oldest`, `price_asc`, `price_desc`, `name_asc`, `name_desc`).
Prices are returned as strings to keep decimal precision.

## Authentication flow

```
signup ──► email link ──► verify-email ──► login ──► access token (15 min, in memory)
                                              └──► refresh cookie (httpOnly, rotating)
access token expired ──► POST /auth/refresh ──► new access token + new refresh cookie
logout ──► session revoked; refresh and access tokens stop working immediately
forgot-password ──► email link ──► reset-password ──► all sessions revoked
```

- **Access tokens** are short-lived JWTs carrying the user id, session id and role. Every
  authenticated request also checks that the session is still active, so logout and password
  resets take effect immediately.
- **Refresh tokens** have the form `<sessionId>.<secret>`. Only a SHA-256 hash of the current
  secret is stored. Each refresh swaps it for a new one in a single compare-and-set update. If a
  previously used token is presented again, it was likely stolen, so the whole session is revoked.
- **Email tokens** (verification, reset) are 256-bit random values, stored hashed, single-use,
  time-limited, and bound to their purpose. Requesting a new one invalidates the previous one.
  Consuming a token and applying its effect happen in one transaction.
- **Unverified users** cannot log in. That check runs only after the password is verified, so it
  does not reveal which emails are registered. Resetting the password also verifies the email,
  because the reset proves control of the mailbox. This also lets an owner recover an address
  that someone else registered first.

## Security measures

| Threat                            | Mitigation                                                                                                                              |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| SQL/NoSQL injection               | Prisma parameterized queries; Zod requires primitive types; `simple` query parser (no nested objects)                                   |
| Mass assignment                   | `.strict()` body schemas reject unknown fields (e.g. `role`); explicit `select` on every query                                          |
| XSS                               | JSON-only API, Helmet CSP, `nosniff`; names reject `<>`/control chars; email templates escape HTML                                      |
| CSRF                              | Access token in `Authorization` header; refresh cookie is `SameSite=Strict`, path-scoped, and refresh/logout reject untrusted `Origin`s |
| Broken authentication             | Argon2id, short-lived JWTs with pinned algorithm/issuer/audience, session checks, rotation with reuse detection                         |
| Account enumeration               | Identical responses for signup/forgot/resend/login failures; dummy hash when the email is unknown                                       |
| Brute force / credential stuffing | Per-IP limits (strict on auth endpoints) plus per-account lockout                                                                       |
| Rate-limit bypass                 | `trust proxy` set to an exact hop count, so a spoofed `X-Forwarded-For` is ignored                                                      |
| HTTP parameter pollution          | Repeated query params become arrays and fail validation                                                                                 |
| Broken access control / IDOR      | Profile uses the user id from the verified token, never from the request; `authorize()` for roles                                       |
| Oversized / malicious payloads    | 10 kB JSON limit, length limits on all fields, 128-char password cap (bounded hashing cost)                                             |
| Information leakage               | Central error handler returns generic 500s; tokens and hashes never returned; logs redact auth headers, cookies, passwords and tokens   |
| Race conditions                   | Unique constraints (duplicate signup); compare-and-set updates for token use and refresh rotation                                       |
| Caching of secrets                | `Cache-Control: no-store` on all auth responses                                                                                         |
| Insecure configuration            | Startup validation; production requires https URLs, a CORS allowlist and a real secret                                                  |

No API is immune to attack. These controls follow current best practice, and the operational
items below are still required.

## Production deployment checklist

- [ ] Serve only over **HTTPS** (terminate TLS at a load balancer or reverse proxy). HSTS is sent by Helmet.
- [ ] Set `NODE_ENV=production` (enables `Secure` cookies and production config checks; disables `/docs`).
- [ ] Set `TRUST_PROXY_HOPS` to the exact number of proxies in front of the app.
- [ ] Generate a unique random `JWT_ACCESS_SECRET` and keep all secrets in a secret manager, not in files.
- [ ] Set `CORS_ORIGINS` to your frontend origin(s) only.
- [ ] Use a dedicated database user with least privilege and TLS (`?sslmode=require`). Enable backups.
- [ ] Run `npm run db:deploy` as a release step before starting the new version.
- [ ] Configure a real SMTP provider with SPF, DKIM and DMARC for the sender domain.
- [ ] Running more than one instance? Move rate limiting to a shared store such as Redis (`rate-limit-redis`). The default store is per-process.
- [ ] Ship logs to central storage and alert on errors and on spikes in 401/429 responses.
- [ ] Schedule cleanup of expired rows, for example daily:
      `DELETE FROM sessions WHERE "expiresAt" < now() - interval '1 day';`
      `DELETE FROM user_tokens WHERE "expiresAt" < now() - interval '1 day';`
- [ ] The frontend pages `/verify-email` and `/reset-password` should send `Referrer-Policy: no-referrer`, since the token is in the URL.
- [ ] Keep dependencies patched (`npm audit`, Dependabot/Renovate).

### Docker

```bash
docker build -t ecommerce-api .
docker run --env-file .env.production -p 3000:3000 ecommerce-api
```

The image runs as the non-root `node` user and contains only production dependencies. Run
migrations from your CI/CD pipeline (`npm run db:deploy`) with the full dev dependencies installed.

### Known trade-offs

- **Account lockout** stops password guessing, but an attacker can lock out a known account for
  `LOCKOUT_MINUTES`. Keep the lock short and watch the logs.
- **Strict refresh-token reuse detection** means two tabs refreshing with the same token at the
  same instant will sign that session out. Clients should share one refresh in flight.
- **Refresh tokens live in a cookie**, so the frontend and API must be same-site (e.g.
  `shop.example.com` and `api.example.com`) for `SameSite=Strict` cookies to be sent.

## Testing

Tests run against the `ecommerce_test` database created by `docker compose`. Override it with
`TEST_DATABASE_URL`. Migrations are applied automatically, and outgoing email is captured by a mock.

```bash
docker compose up -d
npm test
```

The suite covers signup, verification, login, lockout, refresh rotation and reuse, logout,
password reset, expired, reused and concurrent token use, validation and injection attempts,
mass assignment, CSRF origin checks, rate limiting, error leakage, configuration checks, and
product listing and detail (filters, sorting, pagination, hidden unpublished products).
