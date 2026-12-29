import { redirect } from "next/navigation";
import { loginAction } from "@/app/actions/auth";
import ActionForm, { inputClass } from "@/app/components/actionForm";
import Field from "@/app/components/field";
import { getCurrentUser } from "@/lib/session";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getCurrentUser()) redirect("/");
  const { changed } = await searchParams;

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-16 text-slate-900">
      <div className="mx-auto max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold tracking-tight">Sign in</h1>
        <p className="mt-2 text-sm text-slate-500">
          {changed
            ? "Your password was changed. Sign in with the new one."
            : "Use the account your administrator gave you."}
        </p>
        <ActionForm action={loginAction} submitLabel="Sign in" className="mt-6 space-y-4">
          <Field label="Email">
            <input name="email" type="email" required autoComplete="username" className={inputClass} />
          </Field>
          <Field label="Password">
            <input name="password" type="password" required maxLength={200} autoComplete="current-password" className={inputClass} />
          </Field>
        </ActionForm>
      </div>
    </main>
  );
}
