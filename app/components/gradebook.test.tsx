import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { saveScoresAction } from "@/app/actions/grades";
import type { Gradebook } from "@/types/students";
import GradebookTable from "./gradebook";

vi.mock("@/app/actions/grades", () => ({
  saveScoresAction: vi.fn(),
  saveAssignmentAction: vi.fn(),
  deleteAssignmentAction: vi.fn(),
}));

const book: Gradebook = {
  id: 5,
  name: "Math A",
  teacherId: 1,
  teacher: "Test Teacher",
  canGrade: true,
  students: [
    { id: 1, name: "Alice" },
    { id: 2, name: "Bob" },
  ],
  assignments: [
    { id: 10, title: "Quiz", pointsPossible: 50, dueDate: null },
    { id: 11, title: "Test", pointsPossible: 100, dueDate: null },
  ],
  scores: [{ assignmentId: 10, studentId: 1, points: 40 }],
};

describe("Gradebook", () => {
  beforeEach(() => {
    vi.mocked(saveScoresAction).mockReset().mockResolvedValue({ ok: true });
  });

  it("updates the class grade while typing and saves only what changed", async () => {
    render(<GradebookTable book={book} />);
    expect(screen.getByText("80%")).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Test score for Alice"), "50");
    expect(screen.getByText("60%")).toBeInTheDocument();
    expect(screen.getByLabelText("Needs intervention")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Save scores" }));
    expect(saveScoresAction).toHaveBeenCalledWith(5, [
      { assignmentId: 11, studentId: 1, value: "50" },
    ]);
    expect(await screen.findByText("Scores saved.")).toBeInTheDocument();
  });

  it("blocks saving a score above the points possible", async () => {
    render(<GradebookTable book={book} />);
    await userEvent.type(screen.getByLabelText("Quiz score for Bob"), "51");

    expect(screen.getByText("Must be 50 or less")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save scores" })).toBeDisabled();
  });

  it("keeps what was typed when saving fails", async () => {
    vi.mocked(saveScoresAction).mockResolvedValue({ ok: false, error: "Nope" });
    render(<GradebookTable book={book} />);
    const input = screen.getByLabelText("Quiz score for Bob");
    await userEvent.type(input, "30");
    await userEvent.click(screen.getByRole("button", { name: "Save scores" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Nope");
    await waitFor(() => expect(input).toHaveValue("30"));
  });

  it("moves down the column on Enter", async () => {
    render(<GradebookTable book={book} />);
    await userEvent.type(screen.getByLabelText("Quiz score for Alice"), "{Enter}");
    expect(screen.getByLabelText("Quiz score for Bob")).toHaveFocus();
  });

  it("is read-only for people who do not teach the class", () => {
    render(<GradebookTable book={{ ...book, canGrade: false }} />);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("40")).toBeInTheDocument();
  });
});
