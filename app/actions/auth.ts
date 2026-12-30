"use server";

import { redirect } from "next/navigation";
import { changePassword, signIn } from "@/lib/auth";
import { UserError } from "@/lib/errors";
import { endSession, getCurrentUser, startSession } from "@/lib/session";
import type { ActionResult } from "./result";

export async function loginAction(form: FormData): Promise<ActionResult> {
  const token = await signIn(
    String(form.get("email") ?? ""),
    String(form.get("password") ?? "").slice(0, 200),
  );
  if (!token) {
    return {
      ok: false,
      error:
        "That email and password don't match. After several failed tries, sign-in pauses for 15 minutes.",
    };
  }
  await startSession(token);
  redirect("/");
}

export async function logoutAction() {
  await endSession();
  redirect("/login");
}

export async function changePasswordAction(
  form: FormData,
): Promise<ActionResult> {
  // Not requireUser(): people with a temporary password must get through.
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const next = String(form.get("next") ?? "");
  if (next !== form.get("confirm")) {
    return { ok: false, error: "The new passwords don't match." };
  }
  try {
    await changePassword(user, String(form.get("current") ?? ""), next);
  } catch (error) {
    if (error instanceof UserError) return { ok: false, error: error.message };
    throw error;
  }
  await endSession();
  redirect("/login?changed=1");
}
