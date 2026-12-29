import { notFound } from "next/navigation";
import { saveStudentAction } from "@/app/actions/admin";
import ActionForm, { inputClass } from "@/app/components/actionForm";
import Field from "@/app/components/field";
import StudentDetailView from "@/app/components/studentDetail";
import TeacherSelect from "@/app/components/teacherSelect";
import { getActiveTeachers } from "@/lib/adminQueries";
import { parseId } from "@/lib/params";
import { getStudent } from "@/lib/queries";
import { requireUser } from "@/lib/session";

export default async function StudentPage({
  params,
}: PageProps<"/students/[id]">) {
  const user = await requireUser();
  const studentId = parseId((await params).id);
  const student = studentId && (await getStudent(user, studentId));
  if (!student) notFound();

  return (
    <StudentDetailView student={student}>
      {user.role === "admin" && (
        <section className="mt-8 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-lg font-bold text-slate-950">Edit student</h3>
          <ActionForm
            key={student.id}
            action={saveStudentAction}
            submitLabel="Save student"
            success="Student saved."
            className="mt-4 grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]"
          >
            <input type="hidden" name="studentId" value={student.id} />
            <Field label="Name">
              <input
                name="name"
                required
                maxLength={100}
                defaultValue={student.name}
                className={inputClass}
              />
            </Field>
            <Field label="Homeroom teacher">
              <TeacherSelect
                name="homeroomTeacherId"
                teachers={await getActiveTeachers(user)}
                defaultValue={student.homeroomTeacherId}
              />
            </Field>
          </ActionForm>
        </section>
      )}
    </StudentDetailView>
  );
}
