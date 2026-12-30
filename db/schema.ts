import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  doublePrecision,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

const id = () => integer().primaryKey().generatedByDefaultAsIdentity();

export const users = pgTable(
  "users",
  {
    id: id(),
    name: text().notNull(),
    // Always stored in lower case, so sign-in is not case-sensitive.
    email: text().notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    role: text({ enum: ["admin", "teacher"] }).notNull(),
    active: boolean().notNull().default(true),
    mustChangePassword: boolean("must_change_password").notNull().default(true),
    failedLogins: integer("failed_logins").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
  },
  (t) => [check("users_role_check", sql`${t.role} in ('admin', 'teacher')`)],
);

export const sessions = pgTable(
  "sessions",
  {
    // A hash of the cookie value, so a leaked database cannot be used to sign in.
    tokenHash: text("token_hash").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const students = pgTable(
  "students",
  {
    id: id(),
    name: text().notNull(),
    homeroomTeacherId: integer("homeroom_teacher_id").references(
      () => users.id,
    ),
  },
  (t) => [index("students_homeroom_idx").on(t.homeroomTeacherId)],
);

export const classes = pgTable(
  "classes",
  {
    id: id(),
    name: text().notNull(),
    subject: text().notNull(),
    teacherId: integer("teacher_id").references(() => users.id),
  },
  (t) => [
    index("classes_teacher_idx").on(t.teacherId),
    unique("classes_id_subject_key").on(t.id, t.subject),
  ],
);

export const enrollments = pgTable(
  "enrollments",
  {
    classId: integer("class_id").notNull(),
    studentId: integer("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    // Copied from the class so the database can enforce one class per subject.
    subject: text().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.classId, t.studentId] }),
    unique("enrollments_student_subject_key").on(t.studentId, t.subject),
    foreignKey({
      columns: [t.classId, t.subject],
      foreignColumns: [classes.id, classes.subject],
    }).onDelete("cascade"),
  ],
);

export const assignments = pgTable(
  "assignments",
  {
    id: id(),
    classId: integer("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    title: text().notNull(),
    pointsPossible: doublePrecision("points_possible").notNull(),
    dueDate: date("due_date"),
  },
  (t) => [
    index("assignments_class_idx").on(t.classId),
    check("assignments_points_check", sql`${t.pointsPossible} > 0`),
  ],
);

// No row means "not graded yet", which does not count toward the class grade.
export const scores = pgTable(
  "scores",
  {
    assignmentId: integer("assignment_id")
      .notNull()
      .references(() => assignments.id, { onDelete: "cascade" }),
    studentId: integer("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    points: doublePrecision().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.assignmentId, t.studentId] }),
    index("scores_student_idx").on(t.studentId),
    check("scores_points_check", sql`${t.points} >= 0`),
  ],
);

// Only ever added to. Titles and points are copied, so the history still makes
// sense after an assignment is changed or deleted.
export const scoreChanges = pgTable(
  "score_changes",
  {
    id: id(),
    classId: integer("class_id")
      .notNull()
      .references(() => classes.id),
    studentId: integer("student_id")
      .notNull()
      .references(() => students.id),
    assignmentTitle: text("assignment_title").notNull(),
    pointsPossible: doublePrecision("points_possible").notNull(),
    // Null means "not graded".
    oldPoints: doublePrecision("old_points"),
    newPoints: doublePrecision("new_points"),
    changedBy: integer("changed_by")
      .notNull()
      .references(() => users.id),
    changedAt: timestamp("changed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("score_changes_class_idx").on(t.classId, t.id)],
);
