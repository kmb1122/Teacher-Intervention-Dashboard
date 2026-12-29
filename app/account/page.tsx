import { redirect } from "next/navigation";
import { changePasswordAction } from "@/app/actions/auth";
import ActionForm, { inputClass } from "@/app/components/actionForm";
import Field from "@/app/components/field";
import { getCurrentUser } from "@/lib/session";

export default async function AccountPage() {
  // Not requireUser(): that sends people with a temporary password here.
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-16 text-slate-900">
      <div className="mx-auto max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold tracking-tight">Change password</h1>
        <p className="mt-2 text-sm text-slate-500">
          {user.mustChangePassword
            ? "Your password is temporary. Choose your own to continue."
            : `Signed in as ${user.name}. You'll sign in again afterwards.`}
        </p>
        <ActionForm action={changePasswordAction} submitLabel="Change password" className="mt-6 space-y-4">
          <Field label="Current password">
            <input name="current" type="password" required maxLength={200} autoComplete="current-password" className={inputClass} />
          </Field>
          <Field label="New password (10+ characters)">
            <input name="next" type="password" required minLength={10} maxLength={200} autoComplete="new-password" className={inputClass} />
          </Field>
          <Field label="New password again">
            <input name="confirm" type="password" required minLength={10} maxLength={200} autoComplete="new-password" className={inputClass} />
          </Field>
        </ActionForm>
      </div>
    </main>
  );
}
