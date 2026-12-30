// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { openLocalDb, type Db } from "@/db";
import { classes, enrollments, students, users } from "@/db/schema";
import { SAMPLE_PASSWORD, seedSampleData } from "@/db/seed";
import sampleData from "@/data/students.json";
import { getEligibleStudents, getStaff } from "./adminQueries";
import {
  changePassword,
  findSessionUser,
  signIn,
  signOut,
  type CurrentUser,
} from "./auth";
import { resetDemo } from "./demo";
import * as change from "./mutations";
import {
  getClasses,
  getGradebook,
  getScoreHistory,
  getStudent,
  getStudents,
} from "./queries";

let db: Db;
let admin: CurrentUser;
let teacher: CurrentUser;
let otherTeacher: CurrentUser;

vi.mock("@/db", async (original) => ({
  ...(await original<typeof import("@/db")>()),
  getDb: async () => db,
}));

beforeAll(async () => {
  db = await openLocalDb();
  await seedSampleData(db);
  const find = async (email: string) => {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user;
  };
  admin = await find("admin@school.test");
  teacher = await find("carter@school.test");
  otherTeacher = await find("thompson@school.test");
}, 60_000);

describe("viewing", () => {
  it("shows administrators every student with the original sample grades", async () => {
    const all = await getStudents(admin);
    expect(all.map(({ name, grades }) => ({ name, grades }))).toEqual(
      sampleData.students.map(({ name, grades }) => ({ name, grades })),
    );
    expect(all[0].GPA).toBeCloseTo(3.745);
    expect(await getClasses(admin)).toHaveLength(16);
  });

  it("gives every sample teacher classes, but not the whole school", async () => {
    const everyone = (await getStudents(admin)).length;
    const teachers = await db.select().from(users).where(eq(users.role, "teacher"));
    expect(teachers).toHaveLength(5);
    for (const user of teachers) {
      expect((await getClasses(user)).length).toBeGreaterThan(0);
      expect((await getStudents(user)).length).toBeLessThan(everyone);
    }
  });

  it("limits teachers to homeroom students and students they teach", async () => {
    const homeroom = await db
      .select({ id: students.id })
      .from(students)
      .where(eq(students.homeroomTeacherId, teacher.id));
    const taught = await db
      .select({ id: enrollments.studentId })
      .from(enrollments)
      .innerJoin(classes, eq(classes.id, enrollments.classId))
      .where(eq(classes.teacherId, teacher.id));
    const expected = new Set([...homeroom, ...taught].map(({ id }) => id));
    const visible = await getStudents(teacher);
    expect(new Set(visible.map(({ id }) => id))).toEqual(expected);
  });

  it("shows all grades for homeroom students, else only the teacher's own", async () => {
    const homeroomIds = new Set(
      (
        await db
          .select({ id: students.id })
          .from(students)
          .where(eq(students.homeroomTeacherId, teacher.id))
      ).map(({ id }) => id),
    );
    const ownClasses = (await getClasses(teacher)).map(({ id }) => id);
    const visible = await getStudents(teacher);
    expect(visible.some(({ id }) => !homeroomIds.has(id))).toBe(true);

    for (const { id, GPA } of visible) {
      const detail = (await getStudent(teacher, id))!;
      if (homeroomIds.has(id)) {
        expect(detail.classes).toHaveLength(8);
        expect(GPA).not.toBeNull();
      } else {
        expect(detail.classes.length).toBeGreaterThan(0);
        expect(detail.classes.every((c) => ownClasses.includes(c.id))).toBe(true);
        expect(GPA).toBeNull();
      }
    }
  });

  it("hides unrelated students and other teachers' classes", async () => {
    await change.createStudent(admin, { name: "New", homeroomTeacherId: null });
    const added = (await getStudents(admin)).at(-1)!;
    expect(await getStudent(teacher, added.id)).toBeNull();
    expect(await getStudent(admin, added.id)).toMatchObject({ classes: [], GPA: null });

    const [other] = await getClasses(otherTeacher);
    expect(await getGradebook(teacher, other.id)).toBeNull();
    expect((await getGradebook(admin, other.id))?.canGrade).toBe(false);
    expect((await getGradebook(otherTeacher, other.id))?.canGrade).toBe(true);
  });
});

describe("grading", () => {
  const input = { title: "Essay", pointsPossible: 100, dueDate: null };

  it("adds an assignment, scores it, and clears a score", async () => {
    const [{ id: classId }] = await getClasses(teacher);
    await change.createAssignment(teacher, classId, input);
    let book = (await getGradebook(teacher, classId))!;
    const work = book.assignments.find(({ title }) => title === "Essay")!;
    const studentId = book.students[0].id;
    const cell = { assignmentId: work.id, studentId };
    const before = (await getStudent(teacher, studentId))!.classes.find((c) => c.id === classId)!;

    await change.saveScores(teacher, classId, [{ ...cell, value: "0" }]);
    const after = (await getStudent(teacher, studentId))!.classes.find((c) => c.id === classId)!;
    expect(after.grade).toBeCloseTo((before.grade! * 2) / 3, 0);

    await change.saveScores(teacher, classId, [{ ...cell, value: "95.5" }]);
    await expect(
      change.updateAssignment(teacher, classId, work.id, { ...input, pointsPossible: 90 }),
    ).rejects.toThrow("already scored more");

    await change.saveScores(teacher, classId, [{ ...cell, value: "" }]);
    book = (await getGradebook(teacher, classId))!;
    expect(book.scores.some((s) => s.assignmentId === work.id)).toBe(false);
  });

  it("saves nothing when one score is invalid", async () => {
    const [{ id: classId }] = await getClasses(teacher);
    const book = (await getGradebook(teacher, classId))!;
    const [a, b] = book.students;
    const assignmentId = book.assignments[0].id;
    await expect(
      change.saveScores(teacher, classId, [
        { assignmentId, studentId: a.id, value: "1" },
        { assignmentId, studentId: b.id, value: "9999" },
      ]),
    ).rejects.toThrow("or less");
    expect((await getGradebook(teacher, classId))!.scores).toEqual(book.scores);
  });

  it("rejects changes to classes the user does not teach", async () => {
    const [{ id: theirs }] = await getClasses(otherTeacher);
    const [{ id: mine }] = await getClasses(teacher);
    const book = (await getGradebook(otherTeacher, theirs))!;
    const assignmentId = book.assignments[0].id;
    const cell = { assignmentId, studentId: book.students[0].id, value: "1" };

    for (const user of [teacher, admin]) {
      await expect(change.saveScores(user, theirs, [cell])).rejects.toThrow("classes you teach");
      await expect(change.createAssignment(user, theirs, input)).rejects.toThrow("classes you teach");
      await expect(change.deleteAssignment(user, theirs, assignmentId)).rejects.toThrow("classes you teach");
    }
    // Naming your own class does not give access to another class's assignment.
    await expect(change.saveScores(teacher, mine, [cell])).rejects.toThrow("has changed");
    await change.deleteAssignment(teacher, mine, assignmentId);
    await change.updateAssignment(teacher, mine, assignmentId, input);
    expect(await getGradebook(otherTeacher, theirs)).toEqual(book);
  });
});

describe("grade history", () => {
  const summary = (history: Awaited<ReturnType<typeof getScoreHistory>>) =>
    history!.changes.map((c) => [c.student, c.assignmentTitle, c.oldPoints, c.newPoints, c.changedBy]);

  it("records each real change, and keeps it after the assignment is deleted", async () => {
    const classId = (await getClasses(teacher))[1].id;
    await change.createAssignment(teacher, classId, { title: "History check", pointsPossible: 20, dueDate: null });
    const book = (await getGradebook(teacher, classId))!;
    const work = book.assignments.find(({ title }) => title === "History check")!;
    const [first, second] = book.students;
    const save = (studentId: number, value: string) =>
      change.saveScores(teacher, classId, [{ assignmentId: work.id, studentId, value }]);

    await save(first.id, "10");
    await save(first.id, "10.0"); // The same score, so not a change.
    await save(first.id, "15");
    await save(first.id, "");
    await save(second.id, "20");
    await expect(save(second.id, "21")).rejects.toThrow("or less");
    await change.deleteAssignment(teacher, classId, work.id);

    const history = await getScoreHistory(teacher, classId);
    expect(summary(history)).toEqual([
      [second.name, "History check", 20, null, "Mrs. Carter"],
      [second.name, "History check", null, 20, "Mrs. Carter"],
      [first.name, "History check", 15, null, "Mrs. Carter"],
      [first.name, "History check", 10, 15, "Mrs. Carter"],
      [first.name, "History check", null, 10, "Mrs. Carter"],
    ]);
    expect(await getScoreHistory(admin, classId)).toEqual(history);
    expect(await getScoreHistory(otherTeacher, classId)).toBeNull();
    expect(history!.changes[0].changedAt.getTime()).toBeGreaterThan(Date.now() - 60_000);

    const onlyFirst = await getScoreHistory(teacher, classId, { studentId: first.id });
    expect(onlyFirst!.changes).toHaveLength(3);
  });

  it("splits a long history into pages without gaps", async () => {
    const classId = (await getClasses(teacher))[2].id;
    const book = (await getGradebook(teacher, classId))!;
    await change.saveScores(
      teacher,
      classId,
      book.assignments.flatMap((a) =>
        book.students.map((s) => ({ assignmentId: a.id, studentId: s.id, value: "1" })),
      ),
    );
    const newest = (await getScoreHistory(teacher, classId))!;
    const older = (await getScoreHistory(teacher, classId, { before: newest.olderThan }))!;
    expect(newest.changes).toHaveLength(50);
    expect(older.olderThan).toBeNull();
    const ids = [...newest.changes, ...older.changes].map(({ id }) => id);
    expect(new Set(ids).size).toBe(60);
  });
});

describe("administration", () => {
  it("is refused for teachers", async () => {
    const student = { name: "X", homeroomTeacherId: null };
    const attempts = [
      change.createStaff(teacher, { name: "X", email: "x@x.test", role: "admin", password: "long-enough-1" }),
      change.resetPassword(teacher, admin.id, "long-enough-1"),
      change.setStaffActive(teacher, admin.id, false),
      change.createStudent(teacher, student),
      change.updateStudent(teacher, 1, student),
      change.createClass(teacher, { name: "X", subject: "math", teacherId: null }),
      change.updateClass(teacher, 1, { name: "X", teacherId: teacher.id }),
      change.enrollStudents(teacher, 1, [1]),
      change.unenrollStudent(teacher, 1, 1),
    ];
    for (const attempt of attempts) {
      await expect(attempt).rejects.toThrow("Only administrators");
    }
    await expect(getStaff(teacher)).rejects.toThrow();
    await expect(getEligibleStudents(teacher, 1)).rejects.toThrow();
  });

  it("moves a student between classes without losing scores", async () => {
    const [mathA, mathB] = await getClasses(admin);
    const book = (await getGradebook(admin, mathA.id))!;
    const studentId = book.students[0].id;

    await expect(change.enrollStudents(admin, mathB.id, [studentId])).rejects.toThrow("already has a class");
    await change.unenrollStudent(admin, mathA.id, studentId);
    expect((await getEligibleStudents(admin, mathB.id)).map(({ id }) => id)).toContain(studentId);
    await change.enrollStudents(admin, mathB.id, [studentId]);
    await change.unenrollStudent(admin, mathB.id, studentId);
    await change.enrollStudents(admin, mathA.id, [studentId]);

    const byKey = (b: typeof book) =>
      b.scores.map((s) => `${s.assignmentId}:${s.studentId}:${s.points}`).sort();
    expect(byKey((await getGradebook(admin, mathA.id))!)).toEqual(byKey(book));
  });
});

describe("accounts", () => {
  const email = "new@school.test";

  it("covers first sign-in, password change and deactivation", async () => {
    await change.createStaff(admin, { name: "New", email: "NEW@school.test", role: "teacher", password: "temporary-1" });
    await expect(
      change.createStaff(admin, { name: "New", email, role: "teacher", password: "temporary-1" }),
    ).rejects.toThrow("already has an account");

    expect(await signIn(email, "wrong-password")).toBeNull();
    const token = (await signIn(email, "temporary-1"))!;
    const user = (await findSessionUser(token))!;
    expect(user.mustChangePassword).toBe(true);

    await expect(changePassword(user, "nope", "my-own-pass-1")).rejects.toThrow("not correct");
    await changePassword(user, "temporary-1", "my-own-pass-1");
    expect(await findSessionUser(token)).toBeNull();

    const second = (await signIn(email, "my-own-pass-1"))!;
    expect((await findSessionUser(second))!.mustChangePassword).toBe(false);
    await change.setStaffActive(admin, user.id, false);
    expect(await findSessionUser(second)).toBeNull();
    expect(await signIn(email, "my-own-pass-1")).toBeNull();
  });

  it("ends the session on sign-out", async () => {
    const token = (await signIn("bennett@school.test", SAMPLE_PASSWORD))!;
    await signOut(token);
    expect(await findSessionUser(token)).toBeNull();
  });

  it("locks an account after repeated failures", async () => {
    for (let i = 0; i < 10; i++) await signIn("anderson@school.test", "wrong");
    expect(await signIn("anderson@school.test", SAMPLE_PASSWORD)).toBeNull();
  }, 20_000);

  it("stops administrators locking themselves out", async () => {
    await expect(change.setStaffActive(admin, admin.id, false)).rejects.toThrow("your own account");
  });
});

// Last, because it starts from everything the tests above have changed.
describe("demo reset", () => {
  const password = "fresh-teacher-1";
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("is refused for teachers and on sites that are not demos", async () => {
    const before = await getStudents(admin);
    await expect(resetDemo(teacher, password)).rejects.toThrow("Only administrators");
    await expect(resetDemo(admin, "short")).rejects.toThrow("10 characters");
    vi.stubEnv("DATABASE_URL", "postgres://real-school");
    await expect(resetDemo(admin, password)).rejects.toThrow("only available on demo");
    vi.stubEnv("DEMO_MODE", "false");
    await expect(resetDemo(admin, password)).rejects.toThrow("only available on demo");
    expect(await getStudents(admin)).toEqual(before);
  });

  it("restores the sample school and keeps administrators signed in", async () => {
    vi.stubEnv("DATABASE_URL", "postgres://demo");
    vi.stubEnv("DEMO_MODE", "true");
    const adminToken = (await signIn("admin@school.test", SAMPLE_PASSWORD))!;
    const teacherToken = (await signIn("carter@school.test", SAMPLE_PASSWORD))!;

    await resetDemo(admin, password);

    expect(
      (await getStudents(admin)).map(({ id, name, grades }) => ({ id, name, grades })),
    ).toEqual(sampleData.students.map(({ id, name, grades }) => ({ id, name, grades })));
    const classList = await getClasses(admin);
    expect(classList.map(({ id }) => id)).toEqual(Array.from({ length: 16 }, (_, i) => i + 1));
    for (const { id } of classList) {
      expect((await getScoreHistory(admin, id))!.changes).toEqual([]);
    }
    expect((await getStaff(admin)).map(({ name }) => name).sort()).toEqual(
      ["Mr. Bennett", "Mr. Thompson", "Mrs. Anderson", "Mrs. Carter", "Ms. Rodriguez", "Principal Morgan"],
    );

    expect((await findSessionUser(adminToken))?.id).toBe(admin.id);
    expect(await findSessionUser(teacherToken)).toBeNull();
    expect(await signIn("carter@school.test", SAMPLE_PASSWORD)).toBeNull();
    // Also clears the lock that an earlier test put on this account.
    expect(await signIn("anderson@school.test", password)).not.toBeNull();
  });
});
