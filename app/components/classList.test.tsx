import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ClassSummary } from "@/types/students";
import ClassList from "./classList";

const row = (id: number, name: string, average: number | null): ClassSummary => ({
  id,
  name,
  average,
  teacher: "Test Teacher",
  studentCount: 2,
});

function mockClasses(classes: ClassSummary[]) {
  vi.spyOn(global, "fetch").mockResolvedValue({
    ok: true,
    json: async () => ({ classes }),
  } as Response);
}

describe("Class list", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("shows class averages and flags averages at or below 65", async () => {
    mockClasses([row(7, "Math A", 65), row(8, "Reading A", 65.5)]);
    render(<ClassList />);

    expect(await screen.findByRole("link", { name: "Math A" })).toHaveAttribute(
      "href",
      "/classes/7",
    );
    expect(screen.getByText("65.0%")).toBeInTheDocument();
    expect(screen.getByText("65.5%")).toBeInTheDocument();
    expect(screen.getAllByText("Flagged")).toHaveLength(1);
    expect(screen.getByText("1 class flagged")).toBeInTheDocument();
  });

  it("sorts by average in both directions, with ungraded classes last", async () => {
    mockClasses([row(1, "New", null), row(2, "High", 90), row(3, "Low", 60)]);
    render(<ClassList />);
    const sortButton = await screen.findByRole("button", {
      name: /grade average/i,
    });
    const order = () =>
      screen
        .getAllByRole("listitem")
        .map((item) => item.querySelector("a")?.textContent);
    const header = screen.getByRole("columnheader", { name: /grade average/i });

    fireEvent.click(sortButton);
    expect(order()).toEqual(["Low", "High", "New"]);
    expect(header).toHaveAttribute("aria-sort", "ascending");

    fireEvent.click(sortButton);
    expect(order()).toEqual(["High", "Low", "New"]);
    expect(header).toHaveAttribute("aria-sort", "descending");
  });
});
