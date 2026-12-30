"use server";

import { resetDemo } from "@/lib/demo";
import { UserError } from "@/lib/errors";
import {
  createClass,
  createStaff,
  createStudent,
  enrollStudents,
  resetPassword,
  setStaffActive,
  unenrollStudent,
  updateClass,
  updateStudent,
} from "@/lib/mutations";
import { parseId } from "@/lib/params";
import { requireAdmin } from "@/lib/session";
import { runAction } from "./result";

const text = (form: FormData, key: string) => String(form.get(key) ?? "");

function id(form: FormData, key: string): number {
  const parsed = parseId(form.get(key));
  if (parsed === null) throw new UserError("Something is missing. Refresh and try again.");
  return parsed;
}

/** Blank means "unassigned". */
const optionalId = (form: FormData, key: string) =>
  text(form, key) === "" ? null : id(form, key);

export async function createStaffAction(form: FormData) {
  const user = await requireAdmin();
  return runAction(() =>
    createStaff(user, {
      name: text(form, "name"),
      email: text(form, "email"),
      role: text(form, "role"),
      password: text(form, "password"),
    }),
  );
}

export async function resetPasswordAction(form: FormData) {
  const user = await requireAdmin();
  return runAction(async () =>
    resetPassword(user, id(form, "staffId"), text(form, "password")),
  );
}

export async function setStaffActiveAction(form: FormData) {
  const user = await requireAdmin();
  return runAction(async () =>
    setStaffActive(user, id(form, "staffId"), text(form, "active") === "true"),
  );
}

export async function saveStudentAction(form: FormData) {
  const user = await requireAdmin();
  return runAction(async () => {
    const input = {
      name: text(form, "name"),
      homeroomTeacherId: optionalId(form, "homeroomTeacherId"),
    };
    if (form.has("studentId")) {
      await updateStudent(user, id(form, "studentId"), input);
    } else {
      await createStudent(user, input);
    }
  });
}

export async function createClassAction(form: FormData) {
  const user = await requireAdmin();
  return runAction(async () =>
    createClass(user, {
      name: text(form, "name"),
      subject: text(form, "subject"),
      teacherId: optionalId(form, "teacherId"),
    }),
  );
}

export async function updateClassAction(form: FormData) {
  const user = await requireAdmin();
  return runAction(async () =>
    updateClass(user, id(form, "classId"), {
      name: text(form, "name"),
      teacherId: optionalId(form, "teacherId"),
    }),
  );
}

export async function enrollStudentsAction(form: FormData) {
  const user = await requireAdmin();
  return runAction(async () => {
    const studentIds = form
      .getAll("studentIds")
      .map(parseId)
      .filter((value) => value !== null);
    await enrollStudents(user, id(form, "classId"), studentIds);
  });
}

export async function unenrollStudentAction(form: FormData) {
  const user = await requireAdmin();
  return runAction(async () =>
    unenrollStudent(user, id(form, "classId"), id(form, "studentId")),
  );
}

export async function resetDemoAction(form: FormData) {
  const user = await requireAdmin();
  return runAction(() => resetDemo(user, text(form, "password")));
}
