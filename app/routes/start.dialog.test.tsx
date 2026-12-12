// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import { StartPage } from "./start";

afterEach(cleanup);

describe("start page sign-up button", () => {
  it("opens the dialog as 'Sign up to claim it' for the handle in the address", () => {
    const Stub = createRoutesStub([{ path: "/start", Component: () => <StartPage signedIn={false} handle="tina" error={null} /> }]);
    render(<Stub initialEntries={["/start"]} />);
    const dialog = document.querySelector<HTMLDialogElement>("dialog.auth");
    expect(dialog?.open).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Sign up to claim it" }));

    expect(dialog?.open).toBe(true);
    expect(dialog?.querySelector("#auth-h")?.textContent).toBe("Sign up to claim it");
    expect(dialog?.querySelector(".claimed")?.getAttribute("aria-label")).toBe("buymeagpu.com/tina");
    expect(dialog?.querySelector<HTMLAnchorElement>("a.gh")?.getAttribute("href")).toBe("https://buymeagpu.com/start?handle=tina");
  });
});
