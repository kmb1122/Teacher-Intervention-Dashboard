import { and, eq, gt, inArray, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db";
import {
  assignments,
  classes,
  enrollments,
  scoreChanges,
  scores,
  sessions,
  students,
  users,
} from "@/db/schema";
import { checkNewPassword, type CurrentUser } from "./auth";
import { UserError } from "./errors";
import { parseScore, SUBJECTS } from "./grades";
import { hashPassword } from "./password";

function assertAdmin(user: CurrentUser) {
  if (user.role !== "admin") {
    throw new UserError("Only administrators can do this.");
  }
}

/** Only the teacher of a class can change its assignments and scores. */
async function assertTeaches(user: CurrentUser, classId: number) {
  const db = await getDb();
  const [found] = await db
    .select({ id: classes.id })
    .from(classes)
    .where(and(eq(classes.id, classId), eq(classes.teacherId, user.id)));
  if (!found) throw new UserError("You can only grade classes you teach.");
}

type Transaction = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Makes score changes in a class take turns, so the history stays accurate. */
async function lockClass(tx: Transaction, classId: number) {
  await tx
    .select({ id: classes.id })
    .from(classes)
    .where(eq(classes.id, classId))
    .for("update");
}

async function assertActiveTeacher(teacherId: number | null) {
  if (teacherId === null) return;
  const db = await getDb();
  const [found] = await db
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        eq(users.id, teacherId),
        eq(users.role, "teacher"),
        eq(users.active, true),
      ),
    );
  if (!found) throw new UserError("Choose an active teacher.");
}

function requireText(value: string, label: string) {
  const text = value.trim();
  if (!text) throw new UserError(`${label} is required.`);
  if (text.length > 100) {
    throw new UserError(`${label} must be 100 characters or fewer.`);
  }
  return text;
}

// ---- Teachers ----

export type AssignmentInput = {
  title: string;
  pointsPossible: number;
  dueDate: string | null;
};

function checkAssignment(input: AssignmentInput): AssignmentInput {
  const { pointsPossible, dueDate } = input;
  if (!(pointsPossible > 0 && pointsPossible <= 1000)) {
    throw new UserError("Points must be more than 0 and at most 1000.");
  }
  if (
    dueDate !== null &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || !isRealDate(dueDate))
  ) {
    throw new UserError("Enter a valid due date.");
  }
  return { title: requireText(input.title, "Title"), pointsPossible, dueDate };
}

function isRealDate(value: string) {
  const parsed = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

export async function createAssignment(
  user: CurrentUser,
  classId: number,
  input: AssignmentInput,
) {
  await assertTeaches(user, classId);
  const db = await getDb();
  await db.insert(assignments).values({ classId, ...checkAssignment(input) });
}

export async function updateAssignment(
  user: CurrentUser,
  classId: number,
  assignmentId: number,
  input: AssignmentInput,
) {
  await assertTeaches(user, classId);
  const values = checkAssignment(input);
  const db = await getDb();
  const [tooHigh] = await db
    .select({ points: scores.points })
    .from(scores)
    .where(
      and(
        eq(scores.assignmentId, assignmentId),
        gt(scores.points, values.pointsPossible),
      ),
    )
    .limit(1);
  if (tooHigh) {
    throw new UserError(
      `Some students already scored more than ${values.pointsPossible}. Lower those scores first.`,
    );
  }
  await db
    .update(assignments)
    .set(values)
    .where(
      and(eq(assignments.id, assignmentId), eq(assignments.classId, classId)),
    );
}

export async function deleteAssignment(
  user: CurrentUser,
  classId: number,
  assignmentId: number,
) {
  await assertTeaches(user, classId);
  const db = await getDb();
  await db.transaction(async (tx) => {
    await lockClass(tx, classId);
    const lost = await tx
      .select({
        classId: assignments.classId,
        studentId: scores.studentId,
        assignmentTitle: assignments.title,
        pointsPossible: assignments.pointsPossible,
        oldPoints: scores.points,
      })
      .from(scores)
      .innerJoin(assignments, eq(assignments.id, scores.assignmentId))
      .where(
        and(eq(assignments.id, assignmentId), eq(assignments.classId, classId)),
      );
    if (lost.length > 0) {
      await tx
        .insert(scoreChanges)
        .values(lost.map((row) => ({ ...row, changedBy: user.id })));
    }
    await tx
      .delete(assignments)
      .where(
        and(eq(assignments.id, assignmentId), eq(assignments.classId, classId)),
      );
  });
}

export type ScoreChange = {
  assignmentId: number;
  studentId: number;
  /** As typed. Blank clears the score. */
  value: string;
};

export async function saveScores(
  user: CurrentUser,
  classId: number,
  changes: ScoreChange[],
) {
  await assertTeaches(user, classId);
  const db = await getDb();
  await db.transaction(async (tx) => {
    await lockClass(tx, classId);
    const work = await tx
      .select()
      .from(assignments)
      .where(eq(assignments.classId, classId));
    const roster = await tx
      .select({ id: enrollments.studentId })
      .from(enrollments)
      .where(eq(enrollments.classId, classId));
    const existing = await tx
      .select({
        assignmentId: scores.assignmentId,
        studentId: scores.studentId,
        points: scores.points,
      })
      .from(scores)
      .innerJoin(assignments, eq(assignments.id, scores.assignmentId))
      .where(eq(assignments.classId, classId));
    const cell = (assignmentId: number, studentId: number) =>
      `${assignmentId}:${studentId}`;
    const current = new Map(
      existing.map((s) => [cell(s.assignmentId, s.studentId), s.points]),
    );
    const history: (typeof scoreChanges.$inferInsert)[] = [];
    const assignmentById = new Map(work.map((a) => [a.id, a]));
    const enrolled = new Set(roster.map(({ id }) => id));

    for (const { assignmentId, studentId, value } of changes) {
      const assignment = assignmentById.get(assignmentId);
      if (!assignment || !enrolled.has(studentId)) {
        throw new UserError(
          "This class has changed. Refresh the page and try again.",
        );
      }
      const parsed = parseScore(value, assignment.pointsPossible);
      if ("error" in parsed) throw new UserError(parsed.error);

      const key = cell(assignmentId, studentId);
      const oldPoints = current.get(key) ?? null;
      if (parsed.points === oldPoints) continue;
      history.push({
        classId,
        studentId,
        assignmentTitle: assignment.title,
        pointsPossible: assignment.pointsPossible,
        oldPoints,
        newPoints: parsed.points,
        changedBy: user.id,
      });

      if (parsed.points === null) {
        await tx
          .delete(scores)
          .where(
            and(
              eq(scores.assignmentId, assignmentId),
              eq(scores.studentId, studentId),
            ),
          );
        current.delete(key);
      } else {
        await tx
          .insert(scores)
          .values({ assignmentId, studentId, points: parsed.points })
          .onConflictDoUpdate({
            target: [scores.assignmentId, scores.studentId],
            set: { points: parsed.points },
          });
        current.set(key, parsed.points);
      }
    }
    if (history.length > 0) await tx.insert(scoreChanges).values(history);
  });
}

// ---- Administrators ----

export async function createStaff(
  user: CurrentUser,
  input: { name: string; email: string; role: string; password: string },
) {
  assertAdmin(user);
  const name = requireText(input.name, "Name");
  const email = requireText(input.email, "Email").toLowerCase();
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) {
    throw new UserError("Enter a valid email address.");
  }
  if (input.role !== "admin" && input.role !== "teacher") {
    throw new UserError("Choose a role.");
  }
  checkNewPassword(input.password);
  const db = await getDb();
  const created = await db
    .insert(users)
    .values({
      name,
      email,
      role: input.role,
      passwordHash: await hashPassword(input.password),
    })
    .onConflictDoNothing({ target: users.email })
    .returning({ id: users.id });
  if (created.length === 0) {
    throw new UserError("Someone already has an account with that email.");
  }
}

export async function resetPassword(
  user: CurrentUser,
  staffId: number,
  password: string,
) {
  assertAdmin(user);
  if (staffId === user.id) {
    throw new UserError("Change your own password from the Account page.");
  }
  checkNewPassword(password);
  const passwordHash = await hashPassword(password);
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({
        passwordHash,
        mustChangePassword: true,
        failedLogins: 0,
        lockedUntil: null,
      })
      .where(eq(users.id, staffId));
    await tx.delete(sessions).where(eq(sessions.userId, staffId));
  });
}

export async function setStaffActive(
  user: CurrentUser,
  staffId: number,
  active: boolean,
) {
  assertAdmin(user);
  if (staffId === user.id) {
    throw new UserError("You cannot deactivate your own account.");
  }
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx.update(users).set({ active }).where(eq(users.id, staffId));
    await tx.delete(sessions).where(eq(sessions.userId, staffId));
  });
}

export async function createStudent(
  user: CurrentUser,
  input: { name: string; homeroomTeacherId: number | null },
) {
  assertAdmin(user);
  const name = requireText(input.name, "Name");
  await assertActiveTeacher(input.homeroomTeacherId);
  const db = await getDb();
  await db
    .insert(students)
    .values({ name, homeroomTeacherId: input.homeroomTeacherId });
}

export async function updateStudent(
  user: CurrentUser,
  studentId: number,
  input: { name: string; homeroomTeacherId: number | null },
) {
  assertAdmin(user);
  const name = requireText(input.name, "Name");
  await assertActiveTeacher(input.homeroomTeacherId);
  const db = await getDb();
  await db
    .update(students)
    .set({ name, homeroomTeacherId: input.homeroomTeacherId })
    .where(eq(students.id, studentId));
}

export async function createClass(
  user: CurrentUser,
  input: { name: string; subject: string; teacherId: number | null },
) {
  assertAdmin(user);
  const name = requireText(input.name, "Class name");
  if (!SUBJECTS.some(({ key }) => key === input.subject)) {
    throw new UserError("Choose a subject.");
  }
  await assertActiveTeacher(input.teacherId);
  const db = await getDb();
  await db
    .insert(classes)
    .values({ name, subject: input.subject, teacherId: input.teacherId });
}

export async function updateClass(
  user: CurrentUser,
  classId: number,
  input: { name: string; teacherId: number | null },
) {
  assertAdmin(user);
  const name = requireText(input.name, "Class name");
  await assertActiveTeacher(input.teacherId);
  const db = await getDb();
  await db
    .update(classes)
    .set({ name, teacherId: input.teacherId })
    .where(eq(classes.id, classId));
}

export async function enrollStudents(
  user: CurrentUser,
  classId: number,
  studentIds: number[],
) {
  assertAdmin(user);
  if (studentIds.length === 0) {
    throw new UserError("Choose at least one student.");
  }
  const db = await getDb();
  await db.transaction(async (tx) => {
    const [found] = await tx
      .select({ subject: classes.subject })
      .from(classes)
      .where(eq(classes.id, classId));
    if (!found) throw new UserError("That class no longer exists.");
    const added = await tx
      .insert(enrollments)
      .select(
        tx
          .select({
            classId: sql<number>`${classId}::int`.as("class_id"),
            studentId: students.id,
            subject: sql<string>`${found.subject}::text`.as("subject"),
          })
          .from(students)
          .where(inArray(students.id, studentIds)),
      )
      .onConflictDoNothing()
      .returning();
    if (added.length !== new Set(studentIds).size) {
      // Thrown inside the transaction, so nobody is added.
      throw new UserError(
        "One of those students already has a class in this subject.",
      );
    }
  });
}

/** Scores are kept, and come back if the student is added again. */
export async function unenrollStudent(
  user: CurrentUser,
  classId: number,
  studentId: number,
) {
  assertAdmin(user);
  const db = await getDb();
  await db
    .delete(enrollments)
    .where(
      and(
        eq(enrollments.classId, classId),
        eq(enrollments.studentId, studentId),
      ),
    );
}
