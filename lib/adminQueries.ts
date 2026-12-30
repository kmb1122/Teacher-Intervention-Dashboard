import { and, asc, eq, notExists, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { classes, enrollments, students, users } from "@/db/schema";
import type { CurrentUser } from "./auth";

function assertAdmin(user: CurrentUser) {
  if (user.role !== "admin") throw new Error("Administrators only");
}

export async function getStaff(user: CurrentUser) {
  assertAdmin(user);
  const db = await getDb();
  return db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      active: users.active,
    })
    .from(users)
    .orderBy(asc(users.role), asc(users.name));
}

export type StaffMember = Awaited<ReturnType<typeof getStaff>>[number];

export async function getActiveTeachers(user: CurrentUser) {
  return (await getStaff(user))
    .filter(({ role, active }) => role === "teacher" && active)
    .map(({ id, name }) => ({ id, name }));
}

/** Students with no class yet in the same subject as this class. */
export async function getEligibleStudents(user: CurrentUser, classId: number) {
  assertAdmin(user);
  const db = await getDb();
  const taken = db
    .select({ one: sql`1` })
    .from(enrollments)
    .where(
      and(
        eq(enrollments.studentId, students.id),
        eq(enrollments.subject, classes.subject),
      ),
    );
  return db
    .select({ id: students.id, name: students.name })
    .from(students)
    .innerJoin(classes, eq(classes.id, classId))
    .where(notExists(taken))
    .orderBy(asc(students.name));
}
