import { redirect } from "next/navigation";
import { changePasswordAction } from "@/app/actions/auth";
import ActionForm from "@/app/components/actionForm";
import PasswordInput from "@/app/components/passwordInput";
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
          <PasswordInput label="Current password" name="current" />
          <PasswordInput label="New password (10+ characters)" name="next" isNew />
          <PasswordInput label="New password again" name="confirm" isNew />
        </ActionForm>
      </div>
    </main>
  );
}
