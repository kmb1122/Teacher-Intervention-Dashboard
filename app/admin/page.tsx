import {
  createClassAction,
  createStaffAction,
  resetDemoAction,
  resetPasswordAction,
  saveStudentAction,
  setStaffActiveAction,
} from "@/app/actions/admin";
import ActionForm, { inputClass } from "@/app/components/actionForm";
import Field from "@/app/components/field";
import TeacherSelect from "@/app/components/teacherSelect";
import { getStaff } from "@/lib/adminQueries";
import { isDemo } from "@/lib/demo";
import { SUBJECTS } from "@/lib/grades";
import { requireAdmin } from "@/lib/session";

export default async function AdminPage() {
  const user = await requireAdmin();
  const staff = await getStaff(user);
  const teachers = staff.filter((s) => s.role === "teacher" && s.active);
  const card = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
            Administration
          </h1>
          <p className="mt-3 max-w-2xl text-slate-500">
            Add staff, students and classes. To change a class roster or
            teacher, open the class. To change a homeroom, open the student.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid items-start gap-5 lg:grid-cols-3">
          <section className={card}>
            <h2 className="mb-3 text-lg font-bold">Add staff</h2>
            <ActionForm
              action={createStaffAction}
              submitLabel="Add staff member"
              success="Account created. Share the temporary password privately."
              resetOnSuccess
              className="space-y-4"
            >
              <Field label="Name">
                <input name="name" required maxLength={100} autoComplete="off" className={inputClass} />
              </Field>
              <Field label="Email">
                <input name="email" type="email" required maxLength={100} autoComplete="off" className={inputClass} />
              </Field>
              <Field label="Role">
                <select name="role" defaultValue="teacher" className={inputClass}>
                  <option value="teacher">Teacher</option>
                  <option value="admin">Administrator</option>
                </select>
              </Field>
              <Field label="Temporary password (10+ characters)">
                <input name="password" type="password" required minLength={10} maxLength={200} autoComplete="new-password" className={inputClass} />
              </Field>
            </ActionForm>
          </section>

          <section className={card}>
            <h2 className="mb-3 text-lg font-bold">Add a student</h2>
            <ActionForm
              action={saveStudentAction}
              submitLabel="Add student"
              success="Student added. Open a class to enroll them."
              resetOnSuccess
              className="space-y-4"
            >
              <Field label="Student name">
                <input name="name" required maxLength={100} autoComplete="off" className={inputClass} />
              </Field>
              <Field label="Homeroom teacher">
                <TeacherSelect name="homeroomTeacherId" teachers={teachers} />
              </Field>
            </ActionForm>
          </section>

          <section className={card}>
            <h2 className="mb-3 text-lg font-bold">Add a class</h2>
            <ActionForm
              action={createClassAction}
              submitLabel="Add class"
              success="Class added. Open it to add students."
              resetOnSuccess
              className="space-y-4"
            >
              <Field label="Class name">
                <input name="name" required maxLength={100} placeholder="Math C" autoComplete="off" className={inputClass} />
              </Field>
              <Field label="Subject">
                <select name="subject" className={inputClass}>
                  {SUBJECTS.map(({ key, label }) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Teacher">
                <TeacherSelect name="teacherId" teachers={teachers} />
              </Field>
            </ActionForm>
          </section>
        </div>

        <section aria-labelledby="staff-heading" className="mt-10">
          <h2 id="staff-heading" className="mb-4 text-xl font-bold text-slate-950">
            Staff accounts
          </h2>
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-900 text-xs text-slate-100">
                <tr>
                  {["Name", "Email", "Role", "Status", "Reset password", "Access"].map((label) => (
                    <th key={label} scope="col" className="px-5 py-4 font-semibold">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {staff.map((person) => (
                  <tr key={person.id}>
                    <th scope="row" className="whitespace-nowrap px-5 py-3 font-semibold">
                      {person.name}
                    </th>
                    <td className="px-5 py-3 text-slate-600">{person.email}</td>
                    <td className="px-5 py-3">
                      {person.role === "admin" ? "Administrator" : "Teacher"}
                    </td>
                    <td className="px-5 py-3">
                      {person.active ? "Active" : "Deactivated"}
                    </td>
                    {person.id === user.id ? (
                      <td colSpan={2} className="px-5 py-3 text-slate-500">
                        This is you
                      </td>
                    ) : (
                      <>
                        <td className="px-5 py-3">
                          <ActionForm
                            action={resetPasswordAction}
                            submitLabel="Reset"
                            success="Password reset."
                            resetOnSuccess
                            quiet
                            className="flex flex-wrap items-center gap-2"
                          >
                            <input type="hidden" name="staffId" value={person.id} />
                            <input
                              name="password"
                              type="password"
                              required
                              minLength={10}
                              maxLength={200}
                              autoComplete="new-password"
                              aria-label={`Temporary password for ${person.name}`}
                              placeholder="Temporary password"
                              className="h-9 w-44 rounded-lg border border-slate-300 px-2 outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
                            />
                          </ActionForm>
                        </td>
                        <td className="px-5 py-3">
                          <ActionForm
                            key={String(person.active)}
                            action={setStaffActiveAction}
                            submitLabel={person.active ? "Deactivate" : "Reactivate"}
                            confirm={
                              person.active
                                ? `Deactivate ${person.name}? They will be signed out and unable to sign in.`
                                : undefined
                            }
                            quiet
                          >
                            <input type="hidden" name="staffId" value={person.id} />
                            <input type="hidden" name="active" value={String(!person.active)} />
                          </ActionForm>
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {isDemo() && (
          <section
            aria-labelledby="reset-heading"
            className="mt-10 max-w-xl rounded-2xl border border-red-200 bg-white p-5 shadow-sm"
          >
            <h2 id="reset-heading" className="text-xl font-bold text-slate-950">
              Reset demo data
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Puts back the original sample teachers, students, classes and
              scores. Everything else is erased, including grade history and
              teacher accounts you added. Administrator accounts stay as they
              are.
            </p>
            <ActionForm
              action={resetDemoAction}
              submitLabel="Reset demo data"
              success="The sample data is back."
              confirm="Erase all students, classes, scores, grade history and teacher accounts, and put back the sample data? This cannot be undone."
              resetOnSuccess
              className="mt-4 space-y-4"
            >
              <Field label="Password for the sample teachers (10+ characters)">
                <input
                  name="password"
                  type="password"
                  required
                  minLength={10}
                  maxLength={200}
                  autoComplete="new-password"
                  className={inputClass}
                />
              </Field>
            </ActionForm>
          </section>
        )}
      </div>
    </main>
  );
}
