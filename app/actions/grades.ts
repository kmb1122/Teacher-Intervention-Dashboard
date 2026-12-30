"use server";

import { UserError } from "@/lib/errors";
import {
  createAssignment,
  deleteAssignment,
  saveScores,
  updateAssignment,
  type AssignmentInput,
  type ScoreChange,
} from "@/lib/mutations";
import { parseId } from "@/lib/params";
import { requireUser } from "@/lib/session";
import { runAction } from "./result";

// Arguments come from the browser, so check them even though they are typed.
function id(value: unknown): number {
  const parsed = parseId(value);
  if (parsed === null) throw new UserError("Something is missing. Refresh and try again.");
  return parsed;
}

function readAssignment(form: FormData): AssignmentInput {
  return {
    title: String(form.get("title") ?? ""),
    pointsPossible: Number(form.get("pointsPossible")),
    dueDate: String(form.get("dueDate") ?? "") || null,
  };
}

export async function saveAssignmentAction(form: FormData) {
  const user = await requireUser();
  return runAction(async () => {
    const classId = id(form.get("classId"));
    const input = readAssignment(form);
    if (form.has("assignmentId")) {
      await updateAssignment(user, classId, id(form.get("assignmentId")), input);
    } else {
      await createAssignment(user, classId, input);
    }
  });
}

export async function deleteAssignmentAction(
  classId: number,
  assignmentId: number,
) {
  const user = await requireUser();
  return runAction(() => deleteAssignment(user, id(classId), id(assignmentId)));
}

export async function saveScoresAction(
  classId: number,
  changes: ScoreChange[],
) {
  const user = await requireUser();
  return runAction(async () => {
    if (!Array.isArray(changes)) throw new UserError("Nothing to save.");
    await saveScores(
      user,
      id(classId),
      changes.map((change) => ({
        assignmentId: id(change?.assignmentId),
        studentId: id(change?.studentId),
        value: String(change?.value ?? ""),
      })),
    );
  });
}
