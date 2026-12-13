// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import { ChipInForm } from "./chip-in-form";

afterEach(cleanup);

function renderForm(): void {
  const Stub = createRoutesStub([{ path: "/tina", Component: () => <ChipInForm handle="tina" targetCents={150_000} error={null} /> }]);
  render(<Stub initialEntries={["/tina"]} />);
}

function pressed(): string[] {
  return screen
    .getAllByRole("button", { pressed: true })
    .map((b) => b.textContent ?? "");
}

describe("chip-in amount buttons", () => {
  it("marks the preset that will be sent while the custom field holds only spaces", () => {
    renderForm();
    fireEvent.click(screen.getByRole("button", { name: "$100" }));
    fireEvent.change(screen.getByLabelText("Other $"), { target: { value: "   " } });

    expect(pressed()).toEqual(["$100"]);
    expect(document.querySelector<HTMLInputElement>('input[name="amount"]')?.value).toBe("100");
    expect(screen.getByRole("button", { name: "Chip in $100" })).toBeTruthy();
  });

  it("marks no preset once a valid custom amount takes over", () => {
    renderForm();
    fireEvent.change(screen.getByLabelText("Other $"), { target: { value: "12" } });

    expect(screen.queryAllByRole("button", { pressed: true })).toEqual([]);
    expect(document.querySelector<HTMLInputElement>('input[name="amount"]')?.value).toBe("12");
  });
});
