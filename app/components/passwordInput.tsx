"use client";

import { useEffect, useId, useRef, useState } from "react";
import { inputClass } from "./actionForm";

/** A password box with a button to show what was typed. */
export default function PasswordInput({
  label,
  name,
  isNew = false,
  compact = false,
}: {
  label: string;
  name: string;
  /** For choosing a password, not entering an existing one. */
  isNew?: boolean;
  /** For table rows: smaller, and the label is only for screen readers. */
  compact?: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [visible, setVisible] = useState(false);

  // Forms clear after a success. Hide the next password typed into them.
  useEffect(() => {
    const form = input.current?.form;
    const hide = () => setVisible(false);
    form?.addEventListener("reset", hide);
    return () => form?.removeEventListener("reset", hide);
  }, []);

  return (
    <div className="min-w-0">
      {/* The button stays outside the label, so it is not read as part of it. */}
      <label
        htmlFor={id}
        className={
          compact
            ? "sr-only"
            : "mb-1 block text-sm font-medium text-slate-600"
        }
      >
        {label}
      </label>
      <div className={compact ? "relative w-52" : "relative"}>
        <input
          ref={input}
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          required
          minLength={isNew ? 10 : undefined}
          maxLength={200}
          autoComplete={isNew ? "new-password" : "current-password"}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder={compact ? "Temporary password" : undefined}
          className={
            compact
              ? "h-9 w-full rounded-lg border border-slate-300 pl-2 pr-14 outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
              : `${inputClass} pr-16`
          }
        />
        <button
          type="button"
          aria-label={`${visible ? "Hide" : "Show"} ${label}`}
          aria-controls={id}
          onClick={() => setVisible(!visible)}
          className="absolute inset-y-1 right-1 cursor-pointer rounded-lg px-2 text-sm font-semibold text-teal-700 transition hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-teal-700"
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
    </div>
  );
}
