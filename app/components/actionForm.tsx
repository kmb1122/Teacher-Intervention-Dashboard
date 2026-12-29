"use client";

import { useState, useTransition, type ReactNode } from "react";
import type { ActionResult } from "@/app/actions/result";

export const inputClass =
  "h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm outline-none transition focus:border-teal-600 focus:bg-white focus:ring-4 focus:ring-teal-100";
export const primaryButton =
  "h-11 cursor-pointer rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white transition hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-not-allowed disabled:opacity-50";
export const quietButton =
  "cursor-pointer rounded-lg px-2 py-1 text-sm font-semibold text-teal-700 transition hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-teal-700 disabled:opacity-50";

/**
 * A form that runs a server action. What was typed stays in place when there
 * is an error, and is cleared after a success if `resetOnSuccess` is set.
 */
export default function ActionForm({
  action,
  children,
  submitLabel,
  success,
  confirm,
  resetOnSuccess = false,
  quiet = false,
  className,
  onSuccess,
}: {
  action: (form: FormData) => Promise<ActionResult>;
  children?: ReactNode;
  submitLabel: string;
  success?: string;
  confirm?: string;
  resetOnSuccess?: boolean;
  quiet?: boolean;
  className?: string;
  onSuccess?: () => void;
}) {
  const [result, setResult] = useState<ActionResult | null>(null);
  const [isPending, startTransition] = useTransition();

  return (
    <form
      className={className}
      onSubmit={(event) => {
        event.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        const form = event.currentTarget;
        const data = new FormData(form);
        setResult(null);
        startTransition(async () => {
          const next = await action(data);
          setResult(next);
          if (next.ok) {
            if (resetOnSuccess) form.reset();
            onSuccess?.();
          }
        });
      }}
    >
      {children}
      <button
        type="submit"
        disabled={isPending}
        className={quiet ? quietButton : primaryButton}
      >
        {isPending ? "Saving..." : submitLabel}
      </button>
      {result && !result.ok && (
        <p role="alert" className="text-sm font-medium text-red-700">
          {result.error}
        </p>
      )}
      {result?.ok && success && (
        <p role="status" className="text-sm font-medium text-teal-800">
          {success}
        </p>
      )}
    </form>
  );
}
