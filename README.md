# LinkLytics

URL shortener API with click analytics, Redis caching, and rate limiting.

## What it does

- Creates short links with optional custom slugs, expiry dates, and per-link passwords
- Redirects on `GET /:slug` while writing a click event with timestamp, referrer, user-agent, and country
- Exposes aggregate stats grouped by day, country, or referrer over a 90-day window
- Caches slug lookups in Redis with a 1-hour TTL to keep the redirect path fast
- Rate-limits link creation per IP via a Redis sliding window
- Auto-generates an OpenAPI spec served at `/docs`

## Tech stack

- Node.js 20+
- TypeScript (strict mode)
- Express
- Prisma ORM with PostgreSQL
- Redis (via `ioredis`) for caching, rate limiting, and click batching
- Zod for request validation
- bcrypt for link-password hashing
- pino for structured logging
- swagger-ui-express for `/docs`
- Vitest + Supertest for integration tests
- Docker + docker-compose for local dependencies

## Architecture

```
                                   ┌──────────────┐
                                   │   /docs      │  swagger-ui
                                   └──────────────┘
                                          ▲
HTTP request                              │
   │                                      │
   ▼                                      │
┌──────────────────────────────────────────────────────┐
│ Express                                              │
│  ├─ rateLimitCreate (Redis sliding window) ──┐       │
│  ├─ requireApiKey (optional bcrypt compare) ─┤       │
│  ├─ Zod validate(body|query|params) ─────────┤       │
│  ├─ /links              POST/GET/DELETE      │       │
│  ├─ /links/:id/stats    GET                  │       │
│  └─ /:slug              302 redirect ────────┤       │
└──────────────────────────────────────────────────────┘
                       │                 │
                       ▼                 ▼
        ┌──────────────────────┐   ┌─────────────────────┐
        │ linkService          │   │ clickService        │
        │  • createLink        │   │  • enqueueClick     │
        │  • getLinkBySlug     │   │   (rpush + incr)    │
        │    (Redis read-thru) │   │  • drainClickQueue  │
        │  • verifyPassword    │   │   (lpop + createMany)
        └──────────────────────┘   │  • getStats         │
                                   └─────────────────────┘
                       │                 │       │
                       ▼                 ▼       ▼
                  ┌─────────┐      ┌──────────┐ ┌──────────┐
                  │ Postgres│◀────▶│ Prisma   │ │  Redis   │
                  │ (Link,  │      │  client  │ │ keys/lists│
                  │  Click) │      └──────────┘ └──────────┘
                  └─────────┘
                                   ▲
                                   │  (every 5s)
                          ┌──────────────────┐
                          │ clickBatcher     │  drains the click queue
                          │  setInterval     │  to Postgres in batches
                          └──────────────────┘
```

The redirect path never blocks on a database write. A click event is `RPUSH`ed to a Redis list and a per-link counter is bumped; a 5-second background interval drains the list with `LPOP` and a single `prisma.click.createMany`. This keeps redirects fast and concentrates DB load.

## Setup

**Prerequisites:** Node.js 20+, Docker (for Postgres + Redis).

```bash
cd linklytics
npm install
cp .env.example .env

# Start local Postgres and Redis (host ports 5433 and 6380 to avoid clashes)
docker-compose up -d

# Generate the Prisma client + apply migrations
npx prisma migrate dev --name init

# Optional sample data
npm run seed

npm run dev
```

The API listens on http://localhost:3000. Swagger UI is at http://localhost:3000/docs.

## API usage

```bash
# Create a short link
curl -X POST http://localhost:3000/links \
  -H "Content-Type: application/json" \
  -d '{"url":"https://example.com/article","customSlug":"a1"}'

# Visit it (302 redirect)
curl -i http://localhost:3000/a1

# Stats grouped by day
curl http://localhost:3000/links/<id>/stats?groupBy=day

# Stats by country
curl http://localhost:3000/links/<id>/stats?groupBy=country

# Health
curl http://localhost:3000/healthz
```

Response shapes:

```jsonc
// POST /links 201
{
  "id": "clz...",
  "slug": "a1",
  "shortUrl": "http://localhost:3000/a1",
  "url": "https://example.com/article",
  "expiresAt": null,
  "createdAt": "2024-01-01T00:00:00.000Z",
  "passwordProtected": false
}

// GET /links/:id/stats?groupBy=country
{
  "totalClicks": 42,
  "groupBy": "country",
  "windowDays": 90,
  "breakdown": [
    { "key": "US", "count": 27 },
    { "key": "DE", "count": 9 },
    { "key": "Unknown", "count": 6 }
  ]
}
```

## Project structure

```
linklytics/
├── README.md
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── .env.example
├── Dockerfile
├── docker-compose.yml
├── prisma/
│   ├── schema.prisma
│   └── seed.ts
├── src/
│   ├── index.ts                bootstrap + signal handlers
│   ├── app.ts                  Express assembly (importable for tests)
│   ├── routes/
│   │   ├── links.ts            create / get / delete
│   │   ├── redirect.ts         GET /:slug
│   │   └── stats.ts            GET /links/:id/stats
│   ├── services/
│   │   ├── linkService.ts      Prisma + Redis cache + bcrypt
│   │   ├── clickService.ts     enqueue + drain + getStats
│   │   └── geoService.ts       header-only country lookup
│   ├── middleware/
│   │   ├── apiKey.ts           optional X-API-Key check
│   │   ├── rateLimit.ts        Redis sliding window
│   │   ├── errorHandler.ts     HttpError + Zod → JSON
│   │   └── validate.ts         Zod runner
│   ├── lib/
│   │   ├── prisma.ts
│   │   ├── redis.ts            client + key helpers + TTLs
│   │   ├── slug.ts             nanoid alphabet + regex
│   │   └── logger.ts
│   ├── workers/
│   │   └── clickBatcher.ts     setInterval drain loop
│   ├── schemas/
│   │   └── links.ts            Zod schemas
│   └── openapi.ts
└── tests/
    ├── helpers.ts
    ├── links.test.ts
    ├── redirect.test.ts
    └── stats.test.ts
```

## Tests

```bash
docker-compose up -d
npx prisma migrate deploy
npm test
```

Tests run against the same Postgres + Redis containers as dev. Each test gets a clean slate — `beforeEach` truncates `clicks` and `links` tables and `FLUSHDB`s Redis. Coverage includes happy-path link creation, validation errors, slug collisions, redirects, expiry and password gates, and stats aggregation across grouping modes.

## Geo lookup note

Geo data is derived from `cf-ipcountry` and `x-vercel-ip-country` request headers when present. Anything without those headers is reported as `"Unknown"`. **No third-party geo-IP service is called.** To enable real country lookups you can wire in a local GeoLite2 database (or similar offline dataset) — that is intentionally not bundled here.

## Screenshots

Capture `GET /docs` (Swagger UI) at `docs/screenshots/swagger.png`. A nice extra would be a small Postman / HTTPie session showing a created link, a redirect, and a stats response.

## Limitations

- Country detection is header-only (Cloudflare / Vercel proxies); without those, every click is `Unknown`
- Click batching is at-most-once within the in-memory window; if Redis crashes between RPUSH and the next drain, the unflushed events in the list survive but the per-link counter could drift. There is no transactional outbox.
- The Redis cache TTL is fixed (1 hour) and there is no proactive invalidation on URL update — only on delete
- Password protection is a simple bcrypt compare per request; there's no rate limiting on password attempts
- No link editing endpoint (only create / read / delete)
- Single-region in-memory cache; no clustering or HA story
- The `/docs` endpoint is enabled in all environments — disable for production

## Future improvements

- Analytics dashboard frontend (Next.js or React + Recharts)
- Real geo via local GeoLite2 lookup
- Link editing endpoint with cache invalidation
- Link tags or folders for organization
- Custom domains
- Generated QR code per link
- OG-tag preview scraping for safer redirects
- Abuse / phishing URL screening (e.g. Google Safe Browsing offline list)
- Bulk import / export
- Prometheus `/metrics` endpoint and structured Pino logs piped to Loki

## License

MIT
