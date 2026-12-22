// Drizzle client over a node-postgres Pool. Works with local Docker Postgres and Neon's pooled connection string.
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

export const db = drizzle(new pg.Pool({ connectionString: url }));
