import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  assignments,
  classes,
  enrollments,
  scoreChanges,
  scores,
  students,
  users,
} from "@/db/schema";
import { insertSampleSchool } from "@/db/seed";
import { checkNewPassword, type CurrentUser } from "./auth";
import { UserError } from "./errors";
import { hashPassword } from "./password";

/** Hosted sites must opt in. The local development database always is one. */
export function isDemo(): boolean {
  return process.env.DEMO_MODE === "true" || !process.env.DATABASE_URL;
}

/**
 * Erases everything except administrator accounts, then adds the sample school
 * again. If any part fails, nothing is changed.
 */
export async function resetDemo(user: CurrentUser, teacherPassword: string) {
  if (user.role !== "admin") {
    throw new UserError("Only administrators can do this.");
  }
  if (!isDemo()) {
    throw new UserError("Resetting is only available on demo sites.");
  }
  checkNewPassword(teacherPassword);
  const passwordHash = await hashPassword(teacherPassword);
  const db = await getDb();
  await db.transaction(async (tx) => {
    // Restarting the ids keeps links such as /classes/1 working.
    await tx.execute(
      sql`truncate ${scoreChanges}, ${scores}, ${assignments}, ${enrollments}, ${classes}, ${students} restart identity`,
    );
    await tx.delete(users).where(eq(users.role, "teacher"));
    await insertSampleSchool(tx, passwordHash);
  });
}
