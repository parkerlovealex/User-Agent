import "server-only";
import { neon } from "@neondatabase/serverless";

export type DatabaseClient = ReturnType<typeof neon<false, false>>;

let cachedClient: DatabaseClient | undefined;

export function getDatabase(): DatabaseClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured.");
  }

  if (!cachedClient) {
    cachedClient = neon<false, false>(connectionString, {
      arrayMode: false,
      fullResults: false,
    });
  }

  return cachedClient;
}
