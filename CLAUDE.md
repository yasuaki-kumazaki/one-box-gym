# ONE BOX GYM: LINE booking bot

Portfolio project to learn the LINE platform (Messaging API, LIFF) for a LINE engineer interview.
Imaginary private gym: one room, one booking at a time. Chat = single bookings and notifications,
LIFF = multiple bookings, My bookings, cancel.

## Stack

- Node.js + TypeScript (strict), Hono v5
- Lambda adapter is the separate package @hono/aws-lambda (not hono/aws-lambda)
- Local dev server: @hono/node-server (tested via ngrok)
- Drizzle ORM over pg (node-postgres, drizzle-orm/node-postgres); Docker Postgres locally,
  Neon pooled connection string in production; interactive transactions are required
- AWS Lambda (Function URL) + EventBridge Scheduler, deployed with AWS SAM
- React (Vite) for LIFF, Vitest for tests (API tests via app.request())

## Division of work

- I write myself: webhook handler and signature verification, event routing, booking service and rules,
  DB schema and exclusion constraint, LIFF auth and ID token verification, scheduled jobs.
- You may write: scaffolding and config, Flex Message JSON, rich menu JSON, LIFF UI and styling,
  additional tests after I write the first one, README drafts.
- When I ask, explain concepts before writing code. Review my code for bugs, security and edge cases.
- If a task touches the "I write myself" parts, explain or review instead of writing the code.

## Conventions

- Business rules live in src/config/rules.ts.
- Store times in UTC, display in Asia/Tokyo.
- Never log channel secrets, access tokens or ID tokens. Never commit .env.
- Branches: feat/, fix/, chore/, docs/; one PR per phase or feature.

## Review checklist (apply in every code review)

- Review only; don't rewrite my code unless I ask.
- Security: signature verified on the raw body, ID token verified on the server,
  no secrets or tokens in logs.
- LINE: reply token used once and quickly, push for anything later,
  webhook events deduplicated by webhookEventId.
- Database: transactions where writes belong together, 23P01 (exclusion
  constraint) handled, no N+1 queries.
- Tests: point out untested new logic.
- End with 2–3 questions an interviewer might ask about this code.
