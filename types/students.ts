export type SubjectKey =
  | "math"
  | "reading"
  | "writing"
  | "social studies"
  | "science"
  | "PE"
  | "FACS"
  | "UA";

/** Missing: not enrolled, or not visible to this user. Null: not graded yet. */
export type StudentGrades = Partial<Record<SubjectKey, number | null>>;

export interface Student {
  id: number;
  name: string;
  homeroom: string;
  grades: StudentGrades;
  /** Null when there are no grades, or this user cannot see every grade. */
  GPA: number | null;
}

export interface ClassSummary {
  id: number;
  name: string;
  teacher: string;
  studentCount: number;
  average: number | null;
}

export interface Assignment {
  id: number;
  title: string;
  pointsPossible: number;
  dueDate: string | null;
}

export interface StudentDetail extends Student {
  homeroomTeacherId: number | null;
  classes: {
    id: number;
    name: string;
    teacher: string;
    grade: number | null;
    canOpen: boolean;
    assignments: (Assignment & { points: number | null })[];
  }[];
}

export interface Gradebook {
  id: number;
  name: string;
  teacherId: number | null;
  teacher: string;
  canGrade: boolean;
  students: { id: number; name: string }[];
  assignments: Assignment[];
  scores: { assignmentId: number; studentId: number; points: number }[];
}
