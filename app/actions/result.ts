import { refresh } from "next/cache";
import { UserError } from "@/lib/errors";

export type ActionResult = { ok: true } | { ok: false; error: string };

/** Runs a change, then refreshes the page. Shows UserErrors to the user. */
export async function runAction(
  change: () => Promise<void>,
): Promise<ActionResult> {
  try {
    await change();
  } catch (error) {
    if (error instanceof UserError) return { ok: false, error: error.message };
    throw error;
  }
  refresh();
  return { ok: true };
}
