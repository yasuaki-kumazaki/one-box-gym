import { defineConfig } from "drizzle-kit";

// Load .env for drizzle-kit (Node built-in; no dotenv needed).
try {
  process.loadEnvFile();
} catch {
  // No .env file — rely on the environment.
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts", // create this when you add tables
  out: "./drizzle",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "",
  },
});
