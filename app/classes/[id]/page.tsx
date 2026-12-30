import Link from "next/link";
import { notFound } from "next/navigation";
import {
  enrollStudentsAction,
  unenrollStudentAction,
  updateClassAction,
} from "@/app/actions/admin";
import ActionForm, { inputClass } from "@/app/components/actionForm";
import Field from "@/app/components/field";
import GradebookTable from "@/app/components/gradebook";
import TeacherSelect from "@/app/components/teacherSelect";
import { getActiveTeachers, getEligibleStudents } from "@/lib/adminQueries";
import type { CurrentUser } from "@/lib/auth";
import { parseId } from "@/lib/params";
import { getGradebook } from "@/lib/queries";
import { requireUser } from "@/lib/session";
import type { Gradebook } from "@/types/students";

export default async function ClassPage({ params }: PageProps<"/classes/[id]">) {
  const user = await requireUser();
  const classId = parseId((await params).id);
  const book = classId && (await getGradebook(user, classId));
  if (!book) notFound();

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
          <Link
            href="/classes"
            className="inline-flex items-center text-sm font-semibold text-teal-700 hover:text-teal-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-700"
          >
            &larr; All classes
          </Link>
          <h1 className="mt-5 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
            {book.name}
          </h1>
          <p className="mt-2 text-slate-500">
            {book.teacher} · {book.students.length}{" "}
            {book.students.length === 1 ? "student" : "students"}
          </p>
          <Link
            href={`/classes/${book.id}/history`}
            className="mt-4 inline-block text-sm font-semibold text-teal-700 underline underline-offset-4 hover:text-teal-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-700"
          >
            Grade history
          </Link>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <GradebookTable key={book.id} book={book} />
        {user.role === "admin" && <ManageClass user={user} book={book} />}
      </div>
    </main>
  );
}

async function ManageClass({
  user,
  book,
}: {
  user: CurrentUser;
  book: Gradebook;
}) {
  const [teachers, eligible] = await Promise.all([
    getActiveTeachers(user),
    getEligibleStudents(user, book.id),
  ]);
  const card = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";

  return (
    <section aria-labelledby="manage-heading" className="mt-10">
      <h2 id="manage-heading" className="mb-4 text-xl font-bold text-slate-950">
        Manage class
      </h2>
      <div className="grid items-start gap-5 lg:grid-cols-3">
        <div className={card}>
          <h3 className="mb-3 font-bold">Details</h3>
          <ActionForm
            action={updateClassAction}
            submitLabel="Save class"
            success="Class saved."
            className="space-y-4"
          >
            <input type="hidden" name="classId" value={book.id} />
            <Field label="Class name">
              <input
                name="name"
                required
                maxLength={100}
                defaultValue={book.name}
                className={inputClass}
              />
            </Field>
            <Field label="Teacher">
              <TeacherSelect
                name="teacherId"
                teachers={teachers}
                defaultValue={book.teacherId}
              />
            </Field>
          </ActionForm>
        </div>

        <div className={card}>
          <h3 className="mb-1 font-bold">Add students</h3>
          <p className="mb-3 text-sm text-slate-500">
            Only students without a class in this subject are listed.
          </p>
          {eligible.length === 0 ? (
            <p className="text-sm font-medium text-slate-600">
              Every student already has a class in this subject.
            </p>
          ) : (
            <ActionForm
              action={enrollStudentsAction}
              submitLabel="Add to class"
              success="Students added."
              resetOnSuccess
              className="space-y-4"
            >
              <input type="hidden" name="classId" value={book.id} />
              <fieldset className="max-h-64 overflow-y-auto rounded-xl border border-slate-200 p-3">
                <legend className="sr-only">Students to add</legend>
                {eligible.map((student) => (
                  <label
                    key={student.id}
                    className="flex cursor-pointer items-center gap-2 py-1 text-sm"
                  >
                    <input
                      type="checkbox"
                      name="studentIds"
                      value={student.id}
                      className="accent-teal-700"
                    />
                    {student.name}
                  </label>
                ))}
              </fieldset>
            </ActionForm>
          )}
        </div>

        <div className={card}>
          <h3 className="mb-1 font-bold">Remove a student</h3>
          <p className="mb-3 text-sm text-slate-500">
            Scores are kept and return if the student is added back.
          </p>
          <ActionForm
            action={unenrollStudentAction}
            submitLabel="Remove from class"
            success="Student removed."
            className="space-y-4"
          >
            <input type="hidden" name="classId" value={book.id} />
            <Field label="Student">
              <select
                name="studentId"
                required
                defaultValue=""
                className={inputClass}
              >
                <option value="" disabled>
                  Choose a student
                </option>
                {book.students.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.name}
                  </option>
                ))}
              </select>
            </Field>
          </ActionForm>
        </div>
      </div>
    </section>
  );
}
