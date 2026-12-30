# ONE BOX GYM — LINE booking bot (portfolio project)

A LINE bot for booking an imaginary private gym: one room, one booking at a time.
Single bookings in the chat, multiple bookings and management in a LIFF page.

> Status: work in progress. Current phase: booking core.

## Tech stack

Node.js + TypeScript, Hono v5, Drizzle ORM (pg), PostgreSQL, Vitest,
AWS Lambda + EventBridge Scheduler (planned), LINE Messaging API, LIFF.

## Run locally

1. `npm install`
2. `cp .env.example .env` and fill in the LINE channel values
3. `docker compose up -d` (local PostgreSQL)
4. `npm run db:migrate` (creates the tables)
5. `npm run dev`, then `curl localhost:3000/health`

## Run the tests

The booking tests delete all bookings and users, so they use their own database,
`oneboxgym_test`. Create it once, with the local PostgreSQL running:

```bash
docker compose exec postgres createdb -U onebox oneboxgym_test
npm run db:migrate:test
```

Then run the checks:

```bash
npm test
npm run lint
npm run typecheck
```

After adding a migration, run `npm run db:migrate:test` again.

## Development tools

### Look at the database

```bash
npx drizzle-kit studio
```

Open https://local.drizzle.studio. The database has to be running.

### Test with the real LINE app

```bash
npm run dev        # terminal 1
ngrok http 3000    # terminal 2
```

1. Copy the `https://...` address that ngrok shows.
2. In the LINE Developers Console, open the Messaging API channel and set the webhook URL
   to `https://<ngrok address>/webhook`.
3. Click **Verify**, then send the bot a message.

The ngrok address can change after a restart, so update the webhook URL if it does.
All incoming requests are listed at http://127.0.0.1:4040.

## Roadmap

- [x] Project setup and CI
- [x] Echo bot with signature verification
- [ ] Booking core (double-booking prevention)
- [ ] Chat booking flow
- [ ] Rich menu
- [ ] LIFF pages
- [ ] Reminders and door codes
- [ ] Deployment to AWS
