// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseProfileDocument } from "~/lib/profile-document";
import { type EditorProps, ProfileEditor } from "./editor";

const PROTOTYPES = import.meta.glob("../../../profile_prototype/data/strange.json", { eager: true, import: "default" });
const raw = { ...(Object.values(PROTOTYPES)[0] as Record<string, unknown>) };
for (const key of ["handle", "title", "firstName", "lastName", "goal", "supporters"]) delete raw[key];
const parsed = parseProfileDocument(raw);
if (!parsed.ok) throw new Error("fixture does not parse");
const doc = parsed.data;

const base: EditorProps = {
  identity: { handle: "strange", title: "Dr", firstName: "Stephan", lastName: "Strange" },
  page: { draft: doc, published: doc, version: 4, unpublished: true },
  supporters: [{ id: "c1", name: "Christine Palmer", note: "For the ICU forecasts", noteHidden: true, amountCents: 10_000 }],
  api: "/dashboard/page/api",
};

type Sent = { body: Record<string, unknown>; answer: (status: number, json?: Record<string, unknown>) => void; fail: () => void };

/** A fetch that holds every request until the test answers it. */
let sent: Sent[];
beforeEach(() => {
  sent = [];
  vi.useFakeTimers();
  vi.stubGlobal("fetch", (_url: string, init: { body: string }) =>
    new Promise<Response>((resolve, reject) => {
      sent.push({
        body: JSON.parse(init.body) as Record<string, unknown>,
        answer: (status, json = {}) => resolve(new Response(JSON.stringify(json), { status, headers: { "content-type": "application/json" } })),
        fail: () => reject(new TypeError("Failed to fetch")),
      });
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function settle(ms = 0): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}
const intents = (): unknown[] => sent.map((s) => s.body.intent);
const status = (): string => screen.getAllByRole("status")[0]?.textContent ?? "";
const type = (label: string, value: string): void => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};

describe("draft autosave", () => {
  it("does not publish an older draft after an autosave was refused", async () => {
    render(<ProfileEditor {...base} />);
    type("Role", "Neurosurgeon turned ML researcher");
    await settle(1500);
    await act(async () => sent[0]?.answer(422, { errors: { role: "Use at most 40 characters." } }));

    fireEvent.click(screen.getByRole("button", { name: "Publish changes" }));
    await settle();

    // Publish tries to save the edited draft first, and stops there when the save is refused again.
    expect(intents()).toEqual(["save", "save"]);
    await act(async () => sent[1]?.answer(422, { errors: { role: "Use at most 40 characters." } }));
    expect(intents()).toEqual(["save", "save"]);
    expect(status()).toContain("Draft not saved yet");
  });

  it("says the connection failed when the request never gets an answer, and lets Publish retry", async () => {
    render(<ProfileEditor {...base} />);
    type("Role", "Surgeon");
    await settle(1500);
    await act(async () => sent[0]?.fail());

    expect(status()).toContain("the connection failed");
    const publish = screen.getByRole("button", { name: "Publish changes" });
    expect(publish.hasAttribute("disabled")).toBe(false);
    fireEvent.click(publish);
    await settle();
    expect(intents()).toEqual(["save", "save"]);
  });

  it("sends a newer edit only after the save before it returns, with the version it returned", async () => {
    render(<ProfileEditor {...base} />);
    type("Role", "Surgeon");
    await settle(1500);
    type("Role", "Sorcerer");
    await settle(1500);
    expect(sent).toHaveLength(1);

    await act(async () => sent[0]?.answer(200, { version: 5 }));
    await settle();
    expect(sent).toHaveLength(2);
    expect(sent[1]?.body).toMatchObject({ intent: "save", version: 5, document: { role: "Sorcerer" } });
  });
});

describe("names and page link", () => {
  it("says so when the session ended, instead of dropping the change", async () => {
    render(<ProfileEditor {...base} />);
    type("First name", "Stephen");
    await settle(1500);
    await act(async () => sent[0]?.answer(401, { title: "Sign in" }));
    expect(status()).toBe("You were signed out. Log in again to save.");
  });

  it("sends one identity save at a time, the newest names last", async () => {
    render(<ProfileEditor {...base} />);
    type("First name", "Steve");
    await settle(1500);
    type("First name", "Stephen");
    await settle(1500);
    expect(sent).toHaveLength(1);

    await act(async () => sent[0]?.answer(200, { handle: "strange" }));
    await settle();
    expect(sent.map((s) => s.body.firstName)).toEqual(["Steve", "Stephen"]);
  });
});

describe("hiding a supporter's note", () => {
  it("ends on the owner's last choice when the switch is flipped twice quickly", async () => {
    render(<ProfileEditor {...base} />);
    const toggle = screen.getByRole("checkbox", { name: "Hide note" });
    fireEvent.click(toggle); // show it: the request goes out
    await settle();
    fireEvent.click(toggle); // hide it again while that request is still open
    await settle();
    expect(sent.map((s) => s.body.hidden)).toEqual([false]);

    await act(async () => sent[0]?.answer(200));
    await settle();
    expect(sent.map((s) => s.body.hidden)).toEqual([false, true]);
    await act(async () => sent[1]?.answer(200));
    expect((screen.getByRole("checkbox", { name: "Hide note" }) as HTMLInputElement).checked).toBe(true);
  });

  it("sends nothing when two flips cancel out before any request goes out", async () => {
    render(<ProfileEditor {...base} />);
    const toggle = screen.getByRole("checkbox", { name: "Hide note" });
    fireEvent.click(toggle);
    fireEvent.click(toggle);
    await settle();
    expect(sent).toEqual([]);
  });
});

describe("comma-separated fields", () => {
  it("keeps the comma while the owner types the next entry", async () => {
    render(<ProfileEditor {...base} />);
    const tags = screen.getByLabelText("Tags");
    fireEvent.change(tags, { target: { value: "vision," } });
    expect((tags as HTMLInputElement).value).toBe("vision,");
    fireEvent.change(tags, { target: { value: "vision, mri" } });
    expect((tags as HTMLInputElement).value).toBe("vision, mri");
    await settle(1500);
    expect(sent[0]?.body).toMatchObject({ document: { projects: { featured: { tags: ["vision", "mri"] } } } });
  });
});

describe("number lists", () => {
  it("keeps Publish off while a number list holds a word, so the older draft can't go out", async () => {
    render(<ProfileEditor {...base} />);
    const publish = (): HTMLElement => screen.getByRole("button", { name: "Publish changes" });
    expect(publish().hasAttribute("disabled")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Edit Blend" }));
    const values = screen.getAllByLabelText("Values")[0];
    if (!(values instanceof HTMLInputElement)) throw new Error("no Values field");

    fireEvent.change(values, { target: { value: "1, 2, nope" } });
    await settle();
    expect(publish().hasAttribute("disabled")).toBe(true);
    expect(status()).toBe("Not saved: fix the field marked in red to save and publish.");
    fireEvent.click(publish());
    await settle(1500);
    expect(sent).toEqual([]);

    fireEvent.change(values, { target: { value: "1, 2, 3" } });
    await settle();
    expect(publish().hasAttribute("disabled")).toBe(false);
  });

  it("stops before publishing when a number list turns invalid while Publish's save is still pending", async () => {
    render(<ProfileEditor {...base} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit Blend" }));
    const values = screen.getAllByLabelText("Values")[0];
    if (!(values instanceof HTMLInputElement)) throw new Error("no Values field");

    // A valid edit, then Publish at once: Publish saves the draft first, and that save is left waiting.
    type("Role", "Sorcerer");
    fireEvent.click(screen.getByRole("button", { name: "Publish changes" }));
    await settle();
    expect(intents()).toEqual(["save"]);

    // While the save is out, the number list gets a word in it.
    fireEvent.change(values, { target: { value: "1, 2, nope" } });
    await settle();

    await act(async () => sent[0]?.answer(200, { version: 5 }));
    await settle(1500);

    expect(intents()).toEqual(["save"]);
    expect(status()).toBe("Not saved: fix the field marked in red to save and publish.");
  });

  it("saves a correction made while Publish's save was pending before it publishes", async () => {
    render(<ProfileEditor {...base} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit Blend" }));
    const values = screen.getAllByLabelText("Values")[0];
    if (!(values instanceof HTMLInputElement)) throw new Error("no Values field");

    type("Role", "Sorcerer");
    fireEvent.click(screen.getByRole("button", { name: "Publish changes" }));
    await settle();
    expect(intents()).toEqual(["save"]);

    // While that save is out, the list goes invalid and is corrected: valid again, but newer than the save.
    fireEvent.change(values, { target: { value: "1, 2, nope" } });
    await settle();
    fireEvent.change(values, { target: { value: "1, 2, 3" } });
    await settle();

    await act(async () => sent[0]?.answer(200, { version: 5 }));
    await settle();
    // Publish saves the correction first, with the version the first save returned, and only then publishes.
    expect(intents()).toEqual(["save", "save"]);
    expect(sent[1]?.body.version).toBe(5);
    expect(JSON.stringify(sent[1]?.body)).toContain('{"label":"Blend","values":[1,2,3]}');

    await act(async () => sent[1]?.answer(200, { version: 6 }));
    await settle();
    expect(intents()).toEqual(["save", "save", "publish"]);
    expect(sent[2]?.body).toEqual({ intent: "publish", version: 6 });
  });

  it("lets Publish back on when the field with the word goes away", async () => {
    render(<ProfileEditor {...base} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit Blend" }));
    const values = screen.getAllByLabelText("Values")[0];
    if (!(values instanceof HTMLInputElement)) throw new Error("no Values field");
    fireEvent.change(values, { target: { value: "1, nope" } });
    await settle();
    expect(screen.getByRole("button", { name: "Publish changes" }).hasAttribute("disabled")).toBe(true);

    fireEvent.click(screen.getByRole("checkbox", { name: "Show a chart" }));
    await settle();
    expect(screen.getByRole("button", { name: "Publish changes" }).hasAttribute("disabled")).toBe(false);
  });

  it("refuses a word among the numbers instead of saving the numbers around it", async () => {
    render(<ProfileEditor {...base} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit Blend" }));
    const values = screen.getAllByLabelText("Values")[0];
    if (!(values instanceof HTMLInputElement)) throw new Error("no Values field");
    const before = values.value;

    fireEvent.change(values, { target: { value: "1, 2, nope" } });
    await settle(1500);

    expect(values.value).toBe("1, 2, nope");
    expect(screen.getByText("“nope” isn't a number. Fix it to save these values.")).toBeTruthy();
    expect(sent).toEqual([]);

    fireEvent.change(values, { target: { value: "1, 2, 3" } });
    await settle(1500);
    expect(sent).toHaveLength(1);
    expect(JSON.stringify(sent[0]?.body)).toContain('{"label":"Blend","values":[1,2,3]}');
    expect(before).toContain("0.071");
  });
});
