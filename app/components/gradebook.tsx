"use client";

import Link from "next/link";
import {
  useEffect,
  useState,
  useTransition,
  type KeyboardEvent,
} from "react";
import {
  deleteAssignmentAction,
  saveAssignmentAction,
  saveScoresAction,
} from "@/app/actions/grades";
import { parseScore, percentage } from "@/lib/grades";
import type { Assignment, Gradebook } from "@/types/students";
import ActionForm, {
  inputClass,
  primaryButton,
  quietButton,
} from "./actionForm";
import Field from "./field";
import GradeBadge from "./gradeBadge";

const cellKey = (assignmentId: number, studentId: number) =>
  `${assignmentId}:${studentId}`;

export default function GradebookTable({ book }: { book: Gradebook }) {
  // Only what was typed since the last save, keyed by cell.
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<Assignment | "new" | null>(null);
  const [message, setMessage] = useState<{ error: boolean; text: string }>();
  const [isPending, startTransition] = useTransition();

  const saved = new Map(
    book.scores.map((score) => [
      cellKey(score.assignmentId, score.studentId),
      String(score.points),
    ]),
  );
  const valueOf = (key: string) => edits[key] ?? saved.get(key) ?? "";

  const changes = book.students.flatMap((student) =>
    book.assignments.flatMap((work) => {
      const key = cellKey(work.id, student.id);
      const value = edits[key];
      return value === undefined || value.trim() === (saved.get(key) ?? "")
        ? []
        : [
            {
              assignmentId: work.id,
              studentId: student.id,
              value,
              invalid: "error" in parseScore(value, work.pointsPossible),
            },
          ];
    }),
  );
  const invalidCount = changes.filter(({ invalid }) => invalid).length;
  const hasChanges = changes.length > 0;

  useEffect(() => {
    if (!hasChanges) return;
    const onUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    // Links inside the app do not trigger beforeunload.
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element).closest("a[href]");
      if (link && !window.confirm("Leave without saving your scores?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [hasChanges]);

  function classGrade(studentId: number) {
    let earned = 0;
    let possible = 0;
    for (const work of book.assignments) {
      const score = parseScore(
        valueOf(cellKey(work.id, studentId)),
        work.pointsPossible,
      );
      if ("error" in score || score.points === null) continue;
      earned += score.points;
      possible += work.pointsPossible;
    }
    return percentage(earned, possible);
  }

  function save() {
    setMessage(undefined);
    startTransition(async () => {
      const result = await saveScoresAction(
        book.id,
        changes.map(({ assignmentId, studentId, value }) => ({
          assignmentId,
          studentId,
          value,
        })),
      );
      startTransition(() => {
        if (result.ok) setEdits({});
        setMessage(
          result.ok
            ? { error: false, text: "Scores saved." }
            : { error: true, text: result.error },
        );
      });
    });
  }

  function remove(work: Assignment) {
    if (
      !window.confirm(
        `Delete "${work.title}" and every score in it? This cannot be undone.`,
      )
    ) {
      return;
    }
    startTransition(async () => {
      const result = await deleteAssignmentAction(book.id, work.id);
      if (result.ok) setEditing(null);
      else setMessage({ error: true, text: result.error });
    });
  }

  // Enter moves down the column, the way a spreadsheet does.
  function onKeyDown(event: KeyboardEvent<HTMLInputElement>, row: number) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const column = event.currentTarget.dataset.column;
    event.currentTarget
      .closest("table")
      ?.querySelector<HTMLInputElement>(
        `input[data-column="${column}"][data-row="${row + 1}"]`,
      )
      ?.focus();
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-slate-950">Gradebook</h2>
        {book.canGrade && (
          <button
            type="button"
            className={quietButton}
            onClick={() => setEditing(editing === "new" ? null : "new")}
          >
            {editing === "new" ? "Cancel" : "+ Add assignment"}
          </button>
        )}
      </div>

      {editing && (
        <div className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 font-bold text-slate-950">
            {editing === "new" ? "New assignment" : `Edit ${editing.title}`}
          </h3>
          <ActionForm
            key={editing === "new" ? "new" : editing.id}
            action={saveAssignmentAction}
            submitLabel="Save assignment"
            onSuccess={() => setEditing(null)}
            className="grid items-end gap-4 sm:grid-cols-[2fr_1fr_1fr_auto]"
          >
            <input type="hidden" name="classId" value={book.id} />
            {editing !== "new" && (
              <input type="hidden" name="assignmentId" value={editing.id} />
            )}
            <Field label="Title">
              <input
                name="title"
                required
                maxLength={100}
                defaultValue={editing === "new" ? "" : editing.title}
                className={inputClass}
              />
            </Field>
            <Field label="Points">
              <input
                name="pointsPossible"
                type="number"
                required
                min="0.01"
                max="1000"
                step="0.01"
                defaultValue={editing === "new" ? 100 : editing.pointsPossible}
                className={inputClass}
              />
            </Field>
            <Field label="Due date (optional)">
              <input
                name="dueDate"
                type="date"
                defaultValue={editing === "new" ? "" : (editing.dueDate ?? "")}
                className={inputClass}
              />
            </Field>
          </ActionForm>
          {editing !== "new" && (
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                className={quietButton}
                onClick={() => setEditing(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isPending}
                className="cursor-pointer rounded-lg px-2 py-1 text-sm font-semibold text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-red-700 disabled:opacity-50"
                onClick={() => remove(editing)}
              >
                Delete assignment
              </button>
            </div>
          )}
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="bg-slate-900 text-xs text-slate-100">
            <tr>
              <th
                scope="col"
                className="sticky left-0 z-10 bg-slate-900 px-5 py-4 font-semibold"
              >
                Student
              </th>
              {book.assignments.map((work) => (
                <th
                  key={work.id}
                  scope="col"
                  className="min-w-32 px-4 py-3 font-semibold"
                >
                  {book.canGrade ? (
                    <button
                      type="button"
                      aria-label={`Edit ${work.title}`}
                      className="cursor-pointer text-left underline decoration-slate-500 underline-offset-4 hover:text-teal-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-300"
                      onClick={() => setEditing(work)}
                    >
                      {work.title}
                    </button>
                  ) : (
                    work.title
                  )}
                  <span className="mt-1 block font-normal text-slate-300">
                    {work.pointsPossible} pts
                    {work.dueDate && ` · due ${work.dueDate}`}
                  </span>
                </th>
              ))}
              <th scope="col" className="px-5 py-4 text-right font-semibold">
                Class grade
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {book.students.length === 0 && (
              <tr>
                <td
                  colSpan={book.assignments.length + 2}
                  className="px-5 py-12 text-center text-slate-500"
                >
                  No students in this class yet. An administrator can add them.
                </td>
              </tr>
            )}
            {book.students.map((student, row) => (
              <tr key={student.id}>
                <th
                  scope="row"
                  className="sticky left-0 z-10 whitespace-nowrap bg-white px-5 py-3 font-semibold"
                >
                  <Link
                    href={`/students/${student.id}`}
                    className="rounded-sm hover:text-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                  >
                    {student.name}
                  </Link>
                </th>
                {book.assignments.map((work) => {
                  const key = cellKey(work.id, student.id);
                  const value = valueOf(key);
                  if (!book.canGrade) {
                    return (
                      <td key={work.id} className="px-4 py-3 text-slate-700">
                        {value || <span className="text-slate-500">—</span>}
                      </td>
                    );
                  }
                  const score = parseScore(value, work.pointsPossible);
                  const error = "error" in score ? score.error : undefined;
                  const changed =
                    key in edits && value.trim() !== (saved.get(key) ?? "");
                  return (
                    <td key={work.id} className="px-4 py-3">
                      <input
                        inputMode="decimal"
                        autoComplete="off"
                        aria-label={`${work.title} score for ${student.name}`}
                        aria-invalid={Boolean(error)}
                        aria-describedby={error ? `error-${key}` : undefined}
                        data-column={work.id}
                        data-row={row}
                        disabled={isPending}
                        value={value}
                        onChange={(event) => {
                          const next = event.target.value;
                          setMessage(undefined);
                          setEdits((current) => ({ ...current, [key]: next }));
                        }}
                        onFocus={(event) => event.target.select()}
                        onKeyDown={(event) => onKeyDown(event, row)}
                        className={`h-9 w-20 rounded-lg border px-2 text-right outline-none focus:ring-4 ${
                          error
                            ? "border-red-500 bg-red-50 focus:ring-red-100"
                            : changed
                              ? "border-teal-600 bg-teal-50 focus:ring-teal-100"
                              : "border-slate-300 focus:border-teal-600 focus:ring-teal-100"
                        }`}
                      />
                      {error && (
                        <span
                          id={`error-${key}`}
                          className="mt-1 block text-xs text-red-700"
                        >
                          {error}
                        </span>
                      )}
                    </td>
                  );
                })}
                <td className="px-5 py-3 text-right">
                  <GradeBadge grade={classGrade(student.id)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {book.canGrade ? (
        <div className="sticky bottom-0 z-20 mt-4 flex flex-wrap items-center gap-4 border-t border-slate-200 bg-slate-50 py-4">
          <button
            type="button"
            className={primaryButton}
            disabled={isPending || !hasChanges || invalidCount > 0}
            onClick={save}
          >
            {isPending ? "Saving..." : "Save scores"}
          </button>
          <p
            role={message?.error ? "alert" : "status"}
            className={`text-sm font-medium ${message?.error || invalidCount > 0 ? "text-red-700" : "text-slate-600"}`}
          >
            {message?.text ??
              (invalidCount > 0
                ? `Fix ${invalidCount} ${invalidCount === 1 ? "score" : "scores"} before saving.`
                : hasChanges
                  ? `${changes.length} unsaved ${changes.length === 1 ? "change" : "changes"}`
                  : "Blank scores are not graded and don't count. Enter 0 for missing work.")}
          </p>
        </div>
      ) : (
        <p className="mt-4 text-sm text-slate-500">
          Only the class teacher can change scores.
        </p>
      )}
    </div>
  );
}
