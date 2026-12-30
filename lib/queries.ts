import { and, asc, eq, exists, or, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import {
  assignments,
  classes,
  enrollments,
  scores,
  students,
  users,
} from "@/db/schema";
import type {
  ClassSummary,
  Gradebook,
  Student,
  StudentDetail,
  StudentGrades,
  SubjectKey,
} from "@/types/students";
import type { CurrentUser } from "./auth";
import { average, calculateGPA, percentage } from "./grades";

/*
 * Who can see what. Every read goes through these rules:
 * - Administrators see everything.
 * - Homeroom teachers see all grades of their homeroom students.
 * - Class teachers see their students, but only the grades of their own classes.
 */

const UNASSIGNED = "Unassigned";

/** One row per enrollment with its points. Needs `classes` and `students`. */
async function enrollmentGrades(where: SQL | undefined) {
  const db = await getDb();
  const rows = await db
    .select({
      studentId: enrollments.studentId,
      classId: classes.id,
      className: classes.name,
      subject: classes.subject,
      teacherId: classes.teacherId,
      teacher: users.name,
      earned: sql<number>`coalesce(sum(${scores.points}), 0)`.mapWith(Number),
      possible:
        sql<number>`coalesce(sum(${assignments.pointsPossible}) filter (where ${scores.points} is not null), 0)`.mapWith(
          Number,
        ),
    })
    .from(enrollments)
    .innerJoin(classes, eq(classes.id, enrollments.classId))
    .innerJoin(students, eq(students.id, enrollments.studentId))
    .leftJoin(users, eq(users.id, classes.teacherId))
    .leftJoin(assignments, eq(assignments.classId, classes.id))
    .leftJoin(
      scores,
      and(
        eq(scores.assignmentId, assignments.id),
        eq(scores.studentId, enrollments.studentId),
      ),
    )
    .where(where)
    .groupBy(enrollments.studentId, classes.id, users.name)
    .orderBy(asc(classes.id));
  return rows.map(({ earned, possible, teacher, ...row }) => ({
    ...row,
    teacher: teacher ?? UNASSIGNED,
    grade: percentage(earned, possible),
  }));
}

function visibleGrades(user: CurrentUser) {
  if (user.role === "admin") return undefined;
  return or(
    eq(students.homeroomTeacherId, user.id),
    eq(classes.teacherId, user.id),
  );
}

async function loadStudents(user: CurrentUser, studentId?: number) {
  const db = await getDb();
  const teaches = exists(
    db
      .select({ one: sql`1` })
      .from(enrollments)
      .innerJoin(classes, eq(classes.id, enrollments.classId))
      .where(
        and(
          eq(enrollments.studentId, students.id),
          eq(classes.teacherId, user.id),
        ),
      ),
  );
  const onlyStudent =
    studentId === undefined ? undefined : eq(students.id, studentId);

  const [studentRows, gradeRows] = await Promise.all([
    db
      .select({
        id: students.id,
        name: students.name,
        homeroomTeacherId: students.homeroomTeacherId,
        homeroom: users.name,
      })
      .from(students)
      .leftJoin(users, eq(users.id, students.homeroomTeacherId))
      .where(
        and(
          onlyStudent,
          user.role === "admin"
            ? undefined
            : or(eq(students.homeroomTeacherId, user.id), teaches),
        ),
      )
      .orderBy(asc(students.id)),
    enrollmentGrades(and(onlyStudent, visibleGrades(user))),
  ]);

  const byStudent = groupByStudent(gradeRows);

  return studentRows.map((row) => {
    const classRows = byStudent.get(row.id) ?? [];
    const grades: StudentGrades = {};
    for (const { subject, grade } of classRows) {
      grades[subject as SubjectKey] = grade;
    }
    const seesAllGrades =
      user.role === "admin" || row.homeroomTeacherId === user.id;
    return {
      ...row,
      homeroom: row.homeroom ?? UNASSIGNED,
      grades,
      GPA: seesAllGrades ? calculateGPA(grades) : null,
      classRows,
    };
  });
}

function groupByStudent<T extends { studentId: number }>(rows: T[]) {
  const groups = new Map<number, T[]>();
  for (const row of rows) {
    const group = groups.get(row.studentId);
    if (group) group.push(row);
    else groups.set(row.studentId, [row]);
  }
  return groups;
}

const roundToTenth = (value: number | null) =>
  value === null ? null : Math.round(value * 10) / 10;

export async function getStudents(user: CurrentUser): Promise<Student[]> {
  return (await loadStudents(user)).map(
    ({ id, name, homeroom, grades, GPA }) => ({ id, name, homeroom, grades, GPA }),
  );
}

export async function getStudent(
  user: CurrentUser,
  studentId: number,
): Promise<StudentDetail | null> {
  const [student] = await loadStudents(user, studentId);
  if (!student) return null;

  const db = await getDb();
  const work = await db
    .select({
      id: assignments.id,
      classId: assignments.classId,
      title: assignments.title,
      pointsPossible: assignments.pointsPossible,
      dueDate: assignments.dueDate,
      points: scores.points,
    })
    .from(enrollments)
    .innerJoin(assignments, eq(assignments.classId, enrollments.classId))
    .leftJoin(
      scores,
      and(
        eq(scores.assignmentId, assignments.id),
        eq(scores.studentId, enrollments.studentId),
      ),
    )
    .where(eq(enrollments.studentId, studentId))
    .orderBy(asc(assignments.dueDate), asc(assignments.id));

  const { classRows, ...rest } = student;
  return {
    ...rest,
    // Built from classRows, which only holds the classes this user may see.
    classes: classRows.map((row) => ({
      id: row.classId,
      name: row.className,
      teacher: row.teacher,
      grade: row.grade,
      canOpen: user.role === "admin" || row.teacherId === user.id,
      assignments: work
        .filter(({ classId }) => classId === row.classId)
        .map(({ id, title, pointsPossible, dueDate, points }) => ({
          id,
          title,
          pointsPossible,
          dueDate,
          points,
        })),
    })),
  };
}

export async function getClasses(user: CurrentUser): Promise<ClassSummary[]> {
  const db = await getDb();
  const mine =
    user.role === "admin" ? undefined : eq(classes.teacherId, user.id);
  const [classRows, gradeRows] = await Promise.all([
    db
      .select({ id: classes.id, name: classes.name, teacher: users.name })
      .from(classes)
      .leftJoin(users, eq(users.id, classes.teacherId))
      .where(mine)
      .orderBy(asc(classes.id)),
    enrollmentGrades(mine),
  ]);
  return classRows.map((row) => {
    const roster = gradeRows.filter(({ classId }) => classId === row.id);
    return {
      ...row,
      teacher: row.teacher ?? UNASSIGNED,
      studentCount: roster.length,
      // Rounded like percentage(), so the flag matches the number shown.
      average: roundToTenth(average(roster.map(({ grade }) => grade))),
    };
  });
}

export async function getGradebook(
  user: CurrentUser,
  classId: number,
): Promise<Gradebook | null> {
  const db = await getDb();
  const [found] = await db
    .select({
      id: classes.id,
      name: classes.name,
      teacherId: classes.teacherId,
      teacher: users.name,
    })
    .from(classes)
    .leftJoin(users, eq(users.id, classes.teacherId))
    .where(eq(classes.id, classId));
  if (!found) return null;
  const teachesClass = found.teacherId === user.id;
  if (user.role !== "admin" && !teachesClass) return null;

  const [roster, work, scoreRows] = await Promise.all([
    db
      .select({ id: students.id, name: students.name })
      .from(enrollments)
      .innerJoin(students, eq(students.id, enrollments.studentId))
      .where(eq(enrollments.classId, classId))
      .orderBy(asc(students.name), asc(students.id)),
    db
      .select({
        id: assignments.id,
        title: assignments.title,
        pointsPossible: assignments.pointsPossible,
        dueDate: assignments.dueDate,
      })
      .from(assignments)
      .where(eq(assignments.classId, classId))
      .orderBy(asc(assignments.dueDate), asc(assignments.id)),
    db
      .select({
        assignmentId: scores.assignmentId,
        studentId: scores.studentId,
        points: scores.points,
      })
      .from(scores)
      .innerJoin(assignments, eq(assignments.id, scores.assignmentId))
      .where(eq(assignments.classId, classId)),
  ]);

  return {
    ...found,
    teacher: found.teacher ?? UNASSIGNED,
    canGrade: teachesClass,
    students: roster,
    assignments: work,
    scores: scoreRows,
  };
}
