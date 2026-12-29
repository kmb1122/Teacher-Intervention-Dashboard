import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { sessions, users } from "@/db/schema";
import { UserError } from "./errors";
import { hashPassword, verifyPassword } from "./password";

export type CurrentUser = {
  id: number;
  name: string;
  role: "admin" | "teacher";
  mustChangePassword: boolean;
};

export const SESSION_HOURS = 12;
const MAX_FAILED_LOGINS = 10;
const LOCK_MINUTES = 15;

const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

let dummyHash: Promise<string> | undefined;

/** Checks the credentials and returns a new session token, or null. */
export async function signIn(
  email: string,
  password: string,
): Promise<string | null> {
  const db = await getDb();
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, email.trim().toLowerCase()));

  // Always check a password, so timing does not reveal which emails exist.
  dummyHash ??= hashPassword("unused");
  const matches = await verifyPassword(
    password,
    user?.passwordHash ?? (await dummyHash),
  );
  if (!user || !user.active) return null;
  if (user.lockedUntil && user.lockedUntil > new Date()) return null;

  if (!matches) {
    const reachedLimit = sql`${users.failedLogins} + 1 >= ${MAX_FAILED_LOGINS}`;
    await db
      .update(users)
      .set({
        failedLogins: sql`case when ${reachedLimit} then 0 else ${users.failedLogins} + 1 end`,
        lockedUntil: sql`case when ${reachedLimit} then now() + make_interval(mins => ${LOCK_MINUTES}) else null end`,
      })
      .where(eq(users.id, user.id));
    return null;
  }

  await db
    .update(users)
    .set({ failedLogins: 0, lockedUntil: null })
    .where(eq(users.id, user.id));
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));

  const token = randomBytes(32).toString("base64url");
  await db.insert(sessions).values({
    tokenHash: hashToken(token),
    userId: user.id,
    expiresAt: new Date(Date.now() + SESSION_HOURS * 60 * 60 * 1000),
  });
  return token;
}

export async function findSessionUser(
  token: string,
): Promise<CurrentUser | null> {
  const db = await getDb();
  const [user] = await db
    .select({
      id: users.id,
      name: users.name,
      role: users.role,
      mustChangePassword: users.mustChangePassword,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(
      and(
        eq(sessions.tokenHash, hashToken(token)),
        gt(sessions.expiresAt, new Date()),
        eq(users.active, true),
      ),
    );
  return user ?? null;
}

export async function signOut(token: string) {
  const db = await getDb();
  await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
}

export function checkNewPassword(password: string) {
  if (password.length < 10 || password.length > 200) {
    throw new UserError("Use a password of at least 10 characters.");
  }
}

/** Changes the user's own password and signs them out everywhere. */
export async function changePassword(
  user: CurrentUser,
  current: string,
  next: string,
) {
  checkNewPassword(next);
  const db = await getDb();
  const [row] = await db.select().from(users).where(eq(users.id, user.id));
  if (!(await verifyPassword(current, row.passwordHash))) {
    throw new UserError("Your current password is not correct.");
  }
  if (current === next) {
    throw new UserError("Choose a password you are not already using.");
  }
  const passwordHash = await hashPassword(next);
  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({ passwordHash, mustChangePassword: false })
      .where(eq(users.id, user.id));
    await tx.delete(sessions).where(eq(sessions.userId, user.id));
  });
}
