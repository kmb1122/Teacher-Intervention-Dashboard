/**
 * Sets up the hosted database in DATABASE_URL.
 *   npm run db:migrate       create or update the tables
 *   npm run db:create-admin  add the first administrator
 *   npm run db:seed          fill an empty database with sample data
 *
 * Settings are read from .env.hosted. Next.js does not load that file, so
 * local development never touches the hosted database.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { openHostedDb } from "@/db";
import { users } from "@/db/schema";
import { seedSampleData } from "@/db/seed";
import { hashPassword } from "@/lib/password";

if (existsSync(".env.hosted")) process.loadEnvFile(".env.hosted");

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name} in .env.hosted first. See the README.`);
  return value;
}

function newPassword(name: string): string {
  const value = env(name);
  if (value.length < 10) throw new Error(`${name} needs 10 or more characters.`);
  return value;
}

async function main() {
  const { db, close } = await openHostedDb(env("DATABASE_URL"));
  try {
    switch (process.argv[2]) {
      case "migrate":
        await migrate(db, {
          migrationsFolder: path.join(process.cwd(), "drizzle"),
        });
        console.log("Tables are up to date.");
        break;
      case "create-admin": {
        const created = await db
          .insert(users)
          .values({
            name: process.env.ADMIN_NAME || "Administrator",
            email: env("ADMIN_EMAIL").trim().toLowerCase(),
            role: "admin",
            passwordHash: await hashPassword(newPassword("ADMIN_PASSWORD")),
          })
          .onConflictDoNothing({ target: users.email })
          .returning({ id: users.id });
        console.log(
          created.length > 0
            ? "Administrator created. They choose a new password on first sign-in."
            : "That email already has an account. Nothing was changed.",
        );
        break;
      }
      case "seed":
        // Never the default from seed.ts: that one is public in the repository.
        console.log(
          (await seedSampleData(db, newPassword("SEED_PASSWORD")))
            ? "Sample data added."
            : "The database already has accounts. Nothing was changed.",
        );
        break;
      default:
        throw new Error("Use migrate, create-admin or seed.");
    }
  } finally {
    await close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
