import { Hono } from "hono";

// Shared Hono app — used by the Lambda handler (handlers/http.ts) and the local server (server.ts).
export const app = new Hono();

app.get("/health", (c) => c.json({ status: "ok" }));
