import { needsIntervention } from "@/lib/grades";

/** A class grade, marked when the student or class needs intervention. */
export default function GradeBadge({
  grade,
  digits,
}: {
  grade: number | null | undefined;
  digits?: number;
}) {
  if (grade === null || grade === undefined) {
    return (
      <span className="text-slate-500">
        <span aria-hidden="true">—</span>
        <span className="sr-only">
          {grade === null ? "No grade yet" : "Not available"}
        </span>
      </span>
    );
  }
  const flagged = needsIntervention(grade);
  return (
    <span
      className={`relative inline-flex min-w-12 justify-center rounded-lg px-2.5 py-1.5 font-semibold ${flagged ? "bg-red-50 text-red-700" : "bg-slate-100 text-slate-700"}`}
    >
      {digits === undefined ? grade : grade.toFixed(digits)}%
      {flagged && (
        <span
          role="img"
          aria-label="Needs intervention"
          className="absolute -right-1 -top-1 h-3 w-3 rotate-45 bg-red-500"
        />
      )}
    </span>
  );
}
