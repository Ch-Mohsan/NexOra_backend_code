# Nexora Backend

This repository contains the Nexora backend (Node.js + Express + MongoDB).

WARNING: Secrets must never be committed. If any provider keys are present in `backend/.env`, rotate them immediately and remove the file from Git history.

## Quick setup

1. Open the `backend` folder.
2. Copy `.env.example` to `.env` and populate values (do not commit `.env`).
3. Install dependencies:

```powershell
cd backend
npm ci
```

4. Run server (development):

```powershell
npm run dev
```

5. Run tests (in-memory MongoDB):

```powershell
npm test
```

## Environment variables

- `MONGO_URI` - MongoDB connection string
- `PORT` - Server port (default 5000)
- `JWT_SECRET` - JWT signing secret
- `AI_PROVIDER` - `openai` or `gemini`
- `RESEND_API_KEY` or `Email_Api_key` - Resend API key (production only)
- `EMAIL_FROM` - From address for emails
- `OPENROUTER_API_KEY` / `OPENAI_API_KEY` - AI provider keys
- `GOOGLE_MAPS_API_KEY` - Google Maps / Places API key

## Authentication

- JWT-based auth. Provide `Authorization: Bearer <token>` header for protected endpoints.

## API Endpoints (overview)

All routes are under `/api`.

Auth
- `POST /api/auth/login` — login

Leads
- `GET /api/leads` — list leads
- `POST /api/leads` — create lead

Messages
- `POST /api/messages/generate` — generate AI text
  - Body: `{ leadId, campaignId?, messageType, tone?, language?, goal?, maxWords? }`
  - Response: `{ messageContent, subject?, messageId? }`
- `POST /api/messages/send` — send a prepared message
  - Body: `{ messageId }`
  - Behavior: atomic lock on `Message` document; message updated to `sent` only when provider confirms success and returns `providerMessageId`.

Campaigns
- `POST /api/campaigns` — create campaign
- `POST /api/campaigns/:id/messages` — prepare campaign messages (AI)
- `POST /api/campaigns/:id/send` — send campaign messages (batch sender)

Follow-ups
- `GET /api/followups` — list follow-ups
- `GET /api/followups/:id` — get follow-up
- `POST /api/followups/:id/cancel` — cancel follow-up

## Request/Response and validation

- Validation uses `zod` validators in `backend/validators/`.
- Common response shapes:
  - Success: `{ success: true, data: ... }`
  - Error: `{ success: false, error: { code, message, details? } }`

## Error codes

- `400` — validation error
- `401` — unauthenticated
- `403` — unauthorized
- `404` — not found
- `409` — conflict / already processed
- `429` — rate limited
- `500` — server error

## Rate limits

- Rate limiting middleware exists in `backend/middleware/rateLimiter.js`. Tune per-route limits in environment or middleware config.

Mapping and required controls:

- `AI` → enforce per-user and per-org limiter / daily quota (env: `AI_RATE_LIMIT_PER_MIN`, `AI_DAILY_QUOTA`).
- `Business Search` → limiter + caching (env: `PLACES_RATE_LIMIT_PER_MIN`, cache TTL via `PLACES_CACHE_TTL_SECONDS`).
- `Email` → limiter + provider limits (env: `EMAIL_RATE_LIMIT_PER_MIN`, `EMAIL_CONCURRENCY`).
- `Follow-up Email` → respect provider limits and scheduler concurrency (`FOLLOWUP_CONCURRENCY`, `FOLLOWUP_BATCH_SIZE`).

Implementation notes:

- Use `backend/middleware/rateLimiter.js` to apply per-route controls for AI generation, business search, and send endpoints.
- Track usage in `ApiUsage` for quota accounting and alerting.
- For `Business Search`, implement a cache layer (in-memory or Redis) keyed by normalized query to reduce provider calls.

## Campaign flow

1. Create `Campaign` and add leads.
2. Prepare messages: `POST /api/campaigns/:id/messages` saves `Message` documents (status `pending`).
3. Send campaign: `POST /api/campaigns/:id/send` — `campaignSender` locks and sends messages in batches. On send success `Message.status` → `sent`, `providerMessageId` saved.

## Follow-up flow

1. Follow-ups are created after an initial message is `sent` (via `followUpService.createFollowUpsForMessage`).
2. `FollowUp` stores scheduling and retry metadata (`attemptCount`, `nextRetryAt`, `sendingAt`).
3. `followUpScheduler` locks due follow-ups and sends them; it retries with exponential backoff and recovers stale `sending` states.

## Security notes

- Never store secrets in Git. If a secret is found, rotate it and remove it from history (see `docs/security-audit.md`).
- Use a secrets manager for production deployments.

## Where to find code

- Communication providers: `backend/services/communication/`
- Campaign sender: `backend/services/campaignSender.js`
- Follow-up scheduler/service: `backend/services/followUpScheduler.js`, `backend/services/followUpService.js`
- Validators: `backend/validators/`
- Routes/controllers: `backend/routes/` and `backend/controllers/`

For more operational guidance see `backend/docs/`.
