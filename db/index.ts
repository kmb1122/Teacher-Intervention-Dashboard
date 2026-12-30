import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import path from "node:path";
import * as schema from "./schema";

export type Db = NodePgDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Db["transaction"]>[0]>[0];

const migrationsFolder = path.join(process.cwd(), "drizzle");

/** Opens an embedded Postgres. With no folder, the data only lives in memory. */
export async function openLocalDb(folder?: string): Promise<Db> {
  const [{ PGlite }, { drizzle }, { migrate }] = await Promise.all([
    import("@electric-sql/pglite"),
    import("drizzle-orm/pglite"),
    import("drizzle-orm/pglite/migrator"),
  ]);
  const db = drizzle(new PGlite(folder), { schema });
  await migrate(db, { migrationsFolder });
  return db as unknown as Db;
}

export async function openHostedDb(url: string) {
  const [{ Pool }, { drizzle }] = await Promise.all([
    import("pg"),
    import("drizzle-orm/node-postgres"),
  ]);
  const pool = new Pool({ connectionString: url, max: 5 });
  // An idle connection dropped by the host must not crash the server.
  pool.on("error", (error) => console.error("Database connection lost", error));
  return { db: drizzle(pool, { schema }) as Db, close: () => pool.end() };
}

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) return (await openHostedDb(url)).db;

  if (process.env.NODE_ENV === "production") {
    throw new Error("DATABASE_URL is not set. See the README for setup steps.");
  }

  const db = await openLocalDb(path.join(process.cwd(), ".data"));
  const { seedSampleData } = await import("./seed");
  await seedSampleData(db);
  return db;
}

// Kept on globalThis so hot reloads in development reuse one connection.
const store = globalThis as typeof globalThis & { __db?: Promise<Db> };

export function getDb(): Promise<Db> {
  store.__db ??= connect().catch((error) => {
    store.__db = undefined;
    throw error;
  });
  return store.__db;
}
