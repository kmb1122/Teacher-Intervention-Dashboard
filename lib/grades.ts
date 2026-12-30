import type { StudentGrades, SubjectKey } from "@/types/students";

export const SUBJECTS: { key: SubjectKey; label: string }[] = [
  { key: "math", label: "Math" },
  { key: "reading", label: "Reading" },
  { key: "writing", label: "Writing" },
  { key: "social studies", label: "Social Studies" },
  { key: "science", label: "Science" },
  { key: "PE", label: "PE" },
  { key: "FACS", label: "FACS" },
  { key: "UA", label: "UA" },
];

export const INTERVENTION_THRESHOLD = 65;

/** Rounded to one decimal, so what is flagged always matches what is shown. */
export function percentage(earned: number, possible: number): number | null {
  if (possible <= 0) return null;
  return Math.round((earned / possible) * 1000) / 10;
}

export function average(values: (number | null | undefined)[]): number | null {
  const graded = values.filter((value) => typeof value === "number");
  if (graded.length === 0) return null;
  return graded.reduce((sum, value) => sum + value, 0) / graded.length;
}

export function needsIntervention(grade: number | null | undefined): boolean {
  return typeof grade === "number" && grade <= INTERVENTION_THRESHOLD;
}

/** 4.0 scale: the average class percentage divided by 25. */
export function calculateGPA(grades: StudentGrades): number | null {
  const mean = average(Object.values(grades));
  return mean === null ? null : mean / 25;
}

/**
 * Reads what was typed into a score box. Blank means "not graded".
 * Returns an error message when it is not a valid score.
 */
export function parseScore(
  input: string,
  pointsPossible: number,
): { points: number | null } | { error: string } {
  const text = input.trim();
  if (text === "") return { points: null };
  if (!/^\d+(\.\d{1,2})?$/.test(text)) {
    return { error: "Enter a number with up to 2 decimals" };
  }
  const points = Number(text);
  if (points > pointsPossible) {
    return { error: `Must be ${pointsPossible} or less` };
  }
  return { points };
}
