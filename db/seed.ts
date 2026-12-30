import sampleData from "@/data/students.json";
import { SUBJECTS } from "@/lib/grades";
import { hashPassword } from "@/lib/password";
import type { Db, Transaction } from "./index";
import {
  assignments,
  classes,
  enrollments,
  scores,
  students,
  users,
} from "./schema";

/** For the sample accounts in local development only. */
export const SAMPLE_PASSWORD = "sample-password";

const TEACHERS = [
  "Mrs. Carter",
  "Mr. Thompson",
  "Ms. Rodriguez",
  "Mrs. Anderson",
  "Mr. Bennett",
];
// Sections A and B have different students. Each teacher only teaches one of
// them, so that no teacher sees the whole school.
const SECTION_TEACHERS = [
  ["Mrs. Carter", "Ms. Rodriguez", "Mr. Bennett"],
  ["Mr. Thompson", "Mrs. Anderson"],
];
const lastName = (name: string) => name.split(" ").at(-1)!;

/** Fills an empty database with sample data. Does nothing if any user exists. */
export async function seedSampleData(db: Db, password = SAMPLE_PASSWORD) {
  const passwordHash = await hashPassword(password);

  return db.transaction(async (tx) => {
    if ((await tx.select({ id: users.id }).from(users).limit(1)).length > 0) {
      return false;
    }

    await tx.insert(users).values({
      passwordHash,
      mustChangePassword: false,
      name: "Principal Morgan",
      email: "admin@school.test",
      role: "admin",
    });
    await insertSampleSchool(tx, passwordHash);
    return true;
  });
}

/** Adds the sample teachers, students, classes and scores. */
export async function insertSampleSchool(
  tx: Transaction,
  teacherPasswordHash: string,
) {
  const teachers = await tx
    .insert(users)
    .values(
      TEACHERS.map((name) => ({
        passwordHash: teacherPasswordHash,
        mustChangePassword: false,
        name,
        email: `${lastName(name).toLowerCase()}@school.test`,
        role: "teacher" as const,
      })),
    )
    .returning();
  // Matched on last name: a few sample rows vary the title ("Ms. Carter").
  const teacherIds = new Map(teachers.map((t) => [lastName(t.name), t.id]));

  const studentRows = await tx
    .insert(students)
    .values(
      sampleData.students.map((student) => ({
        name: student.name,
        homeroomTeacherId: teacherIds.get(lastName(student.homeroom)),
      })),
    )
    .returning();

  for (const [subjectIndex, subject] of SUBJECTS.entries()) {
    for (const section of [0, 1]) {
      const sectionTeachers = SECTION_TEACHERS[section];
      const teacher = sectionTeachers[subjectIndex % sectionTeachers.length];
      const [created] = await tx
        .insert(classes)
        .values({
          name: `${subject.label} ${section === 0 ? "A" : "B"}`,
          subject: subject.key,
          teacherId: teacherIds.get(lastName(teacher)),
        })
        .returning();
      const roster = sampleData.students
        .map((student, index) => ({
          studentId: studentRows[index].id,
          grade: student.grades[subject.key],
        }))
        .filter((_, index) => index % 2 === section);
      await tx.insert(enrollments).values(
        roster.map(({ studentId }) => ({
          classId: created.id,
          studentId,
          subject: subject.key,
        })),
      );

      const [quiz, project, test] = await tx
        .insert(assignments)
        .values([
          { classId: created.id, title: "Unit quiz", pointsPossible: 50, dueDate: "2026-10-09" },
          { classId: created.id, title: "Project", pointsPossible: 50, dueDate: "2026-11-06" },
          { classId: created.id, title: "Unit test", pointsPossible: 100, dueDate: "2026-12-11" },
        ])
        .returning();
      // The three scores add up to exactly the original percentage.
      await tx.insert(scores).values(
        roster.flatMap(({ studentId, grade }) => {
          const spread = Math.min(3, 50 - grade / 2);
          return [
            { assignmentId: quiz.id, studentId, points: grade / 2 - spread },
            { assignmentId: project.id, studentId, points: grade / 2 + spread },
            { assignmentId: test.id, studentId, points: grade },
          ];
        }),
      );
    }
  }
}
