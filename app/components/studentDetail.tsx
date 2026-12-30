import Link from "next/link";
import type { ReactNode } from "react";
import type { StudentDetail } from "@/types/students";
import GradeBadge from "./gradeBadge";

export default function StudentDetailView({
  student,
  children,
}: {
  student: StudentDetail;
  children?: ReactNode;
}) {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <Link
            href="/"
            className="inline-flex items-center text-sm font-semibold text-teal-700 hover:text-teal-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-700"
          >
            &larr; All students
          </Link>
          <h2 className="mt-5 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
            {student.name}
          </h2>
          <div className="mt-6 grid gap-4 border-t border-slate-200 pt-5 sm:grid-cols-2 sm:gap-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Homeroom teacher
              </p>
              <p className="mt-1 text-base font-semibold text-slate-900 sm:text-lg">
                {student.homeroom}
              </p>
            </div>
            {student.GPA !== null && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  GPA
                </p>
                <p className="mt-1 text-base font-semibold text-teal-800 sm:text-lg">
                  {student.GPA.toFixed(2)}
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <h3 className="text-xl font-bold text-slate-950">Grades</h3>
        <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-900 text-xs uppercase text-slate-100">
              <tr>
                {["Class", "Teacher", "Scores"].map((label) => (
                  <th
                    key={label}
                    scope="col"
                    className="px-4 py-3 font-semibold sm:px-5"
                  >
                    {label}
                  </th>
                ))}
                <th
                  scope="col"
                  className="px-4 py-3 text-right font-semibold sm:px-5"
                >
                  Grade
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {student.classes.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-5 py-12 text-center text-slate-500">
                    This student is not in any classes yet.
                  </td>
                </tr>
              )}
              {student.classes.map((row) => (
                <tr key={row.id} className="align-top">
                  <th
                    scope="row"
                    className="px-4 py-4 font-medium text-slate-800 sm:px-5"
                  >
                    {row.canOpen ? (
                      <Link
                        href={`/classes/${row.id}`}
                        className="rounded-sm hover:text-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                      >
                        {row.name}
                      </Link>
                    ) : (
                      row.name
                    )}
                  </th>
                  <td className="px-4 py-4 text-slate-500 sm:px-5">
                    {row.teacher}
                  </td>
                  <td className="px-4 py-4 text-slate-600 sm:px-5">
                    {row.assignments.length === 0 ? (
                      "No assignments yet"
                    ) : (
                      <ul className="space-y-1">
                        {row.assignments.map((work) => (
                          <li key={work.id}>
                            {work.title}:{" "}
                            {work.points === null
                              ? "not graded"
                              : `${work.points} / ${work.pointsPossible}`}
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                  <td className="px-4 py-4 text-right sm:px-5">
                    <GradeBadge grade={row.grade} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {children}
      </section>
    </main>
  );
}
