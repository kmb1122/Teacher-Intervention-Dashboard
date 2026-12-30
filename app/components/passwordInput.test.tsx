import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import PasswordInput from "./passwordInput";

describe("Password input", () => {
  it("shows and hides what was typed without submitting the form", async () => {
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <PasswordInput label="Password" name="password" />
      </form>,
    );
    const input = screen.getByLabelText("Password");
    await userEvent.type(input, "my secret");
    expect(input).toHaveAttribute("type", "password");

    await userEvent.click(screen.getByRole("button", { name: "Show Password" }));
    expect(input).toHaveAttribute("type", "text");
    expect(input).toHaveValue("my secret");

    await userEvent.click(screen.getByRole("button", { name: "Hide Password" }));
    expect(input).toHaveAttribute("type", "password");
    expect(input).toHaveValue("my secret");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("hides again when the form is cleared", async () => {
    render(
      <form aria-label="test">
        <PasswordInput label="Password" name="password" isNew />
      </form>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Show Password" }));
    act(() => screen.getByRole<HTMLFormElement>("form").reset());
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
  });
});
