import Link from "next/link";
import { notFound } from "next/navigation";
import { inputClass, primaryButton } from "@/app/components/actionForm";
import Field from "@/app/components/field";
import LocalTime from "@/app/components/localTime";
import { parseId } from "@/lib/params";
import { getScoreHistory } from "@/lib/queries";
import { requireUser } from "@/lib/session";

const linkClass =
  "text-sm font-semibold text-teal-700 hover:text-teal-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-700";

export default async function HistoryPage({
  params,
  searchParams,
}: PageProps<"/classes/[id]/history">) {
  const user = await requireUser();
  const classId = parseId((await params).id);
  const query = await searchParams;
  const studentId = parseId(query.student);
  const before = parseId(query.before);
  const history =
    classId && (await getScoreHistory(user, classId, { studentId, before }));
  if (!history) notFound();

  const pageLink = (olderThan: number | null) => {
    const next = new URLSearchParams();
    if (studentId) next.set("student", String(studentId));
    if (olderThan) next.set("before", String(olderThan));
    return `/classes/${classId}/history?${next}`;
  };

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
          <Link href={`/classes/${classId}`} className={linkClass}>
            &larr; {history.className}
          </Link>
          <h1 className="mt-5 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
            Grade history
          </h1>
          <p className="mt-2 text-slate-500">
            Every score added, changed or removed, newest first.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {history.students.length > 0 && (
          <form
            key={studentId}
            className="mb-5 flex max-w-md items-end gap-3"
          >
            <div className="flex-1">
              <Field label="Student">
                <select
                  name="student"
                  defaultValue={studentId ?? ""}
                  className={inputClass}
                >
                  <option value="">All students</option>
                  {history.students.map((student) => (
                    <option key={student.id} value={student.id}>
                      {student.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <button type="submit" className={primaryButton}>
              Show
            </button>
          </form>
        )}

        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-900 text-xs text-slate-100">
              <tr>
                {["When", "Student", "Assignment", "Before", "After", "Changed by"].map(
                  (label) => (
                    <th key={label} scope="col" className="px-5 py-4 font-semibold">
                      {label}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {history.changes.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-slate-500">
                    No score changes to show.
                  </td>
                </tr>
              )}
              {history.changes.map((change) => (
                <tr key={change.id}>
                  <td className="whitespace-nowrap px-5 py-3 text-slate-600">
                    <LocalTime iso={change.changedAt.toISOString()} />
                  </td>
                  <th scope="row" className="whitespace-nowrap px-5 py-3 font-semibold">
                    {change.student}
                  </th>
                  <td className="px-5 py-3">{change.assignmentTitle}</td>
                  <td className="whitespace-nowrap px-5 py-3 text-slate-600">
                    <Score points={change.oldPoints} possible={change.pointsPossible} />
                  </td>
                  <td className="whitespace-nowrap px-5 py-3 font-semibold">
                    <Score points={change.newPoints} possible={change.pointsPossible} />
                  </td>
                  <td className="whitespace-nowrap px-5 py-3">{change.changedBy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex gap-5">
          {before && (
            <Link href={pageLink(null)} className={linkClass}>
              Newest
            </Link>
          )}
          {history.olderThan && (
            <Link href={pageLink(history.olderThan)} className={linkClass}>
              Older changes
            </Link>
          )}
        </div>
        <p className="mt-4 text-sm text-slate-500">
          Scores entered before this history was added are not listed.
        </p>
      </div>
    </main>
  );
}

function Score({
  points,
  possible,
}: {
  points: number | null;
  possible: number;
}) {
  return points === null ? "Not graded" : `${points} / ${possible}`;
}
