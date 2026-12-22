# ONE BOX GYM — LINE booking bot (portfolio project)

A LINE bot for booking an imaginary private gym: one room, one booking at a time.
Single bookings in the chat, multiple bookings and management in a LIFF page.

> Status: work in progress. Current phase: project setup.

## Tech stack

Node.js + TypeScript, Hono v5, Drizzle ORM (pg), PostgreSQL, Vitest,
AWS Lambda + EventBridge Scheduler (planned), LINE Messaging API, LIFF.

## Run locally

1. `cp .env.example .env` and fill in the LINE channel values
2. `docker compose up -d` (local PostgreSQL)
3. `npm install`
4. `npm run dev`, then `curl localhost:3000/health`

## Roadmap

- [x] Project setup and CI
- [ ] Echo bot with signature verification
- [ ] Booking core (double-booking prevention)
- [ ] Chat booking flow
- [ ] Rich menu
- [ ] LIFF pages
- [ ] Reminders and door codes
- [ ] Deployment to AWS
