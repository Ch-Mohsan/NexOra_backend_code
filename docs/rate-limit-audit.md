# Rate Limit Audit — Nexora Backend

Map of external operations and rate-limiting recommendations.

Operations:

- AI Generation
  - Path: `POST /api/messages/generate` and campaign message generation
  - Providers: OpenAI, Gemini, OpenRouter
  - Risks: high token costs and provider rate limits
  - Controls: per-user and per-organization quotas, token accounting in `ApiUsage`, per-minute limiter, and retries on `429` with `Retry-After`.
  - Required mapping: `AI` → limiter/quota
  - Suggested env vars: `AI_RATE_LIMIT_PER_MIN`, `AI_DAILY_QUOTA`

- Business Search (Places)
  - Path: `services/googlePlacesService.js`
  - Providers: Google Maps, Geoapify
  - Controls: cache query results (TTL), server-side rate limit, and provider quota accounting.
  - Required mapping: `Business Search` → limiter + caching
  - Suggested env vars: `PLACES_RATE_LIMIT_PER_MIN`, `PLACES_CACHE_TTL_SECONDS`

- Email Sending
  - Path: `services/communication/` → `resendProvider` (or other providers)
  - Controls: per-user throttles, global concurrency caps, batch sending with `campaignSender`, and honoring provider `429`/rate-limit headers. Track sends in `ApiUsage`.
  - Required mapping: `Email` → limiter + provider limits
  - Suggested env vars: `EMAIL_RATE_LIMIT_PER_MIN`, `EMAIL_CONCURRENCY`

- Follow-up Sending
  - Path: `services/followUpScheduler.js`
  - Controls: scheduler batch size, concurrency, and exponential backoff for retries; track attemptCount and nextRetryAt in `FollowUp`.
  - Required mapping: `Follow-up Email` → provider limits
  - Suggested env vars: `FOLLOWUP_CONCURRENCY`, `FOLLOWUP_BATCH_SIZE`

General recommendations:

- Centralize limits via environment variables (e.g. `EMAIL_RATE_LIMIT_PER_MIN`, `AI_RATE_LIMIT_PER_MIN`, `FOLLOWUP_CONCURRENCY`, `CAMPAIGN_BATCH_SIZE`).
- Implement provider-aware backoff: if provider returns `Retry-After`, respect it.
- Add per-user daily caps to limit blast risk and abuse.
- Instrument `ApiUsage` and `ActivityLog` to trigger alerts when thresholds are approached.
- Use caching for idempotent external requests (Places API) to reduce calls.
