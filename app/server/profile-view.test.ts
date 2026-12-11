import { describe, expect, it } from "vitest";
import { buildProfileView, type ProfileViewRaw } from "./profile-view";

const raw: ProfileViewRaw = {
  handle: "strange",
  userName: "Stephan Strange",
  title: "Dr",
  firstName: "Stephan",
  lastName: "Strange",
  gpuName: "GeForce RTX 4090",
  maker: "NVIDIA",
  vramGb: 24,
  targetCents: 159_900,
  raisedCents: 101_600,
  supporters: 37,
  publishedJson: JSON.stringify({ role: "Data scientist", lead: "Forecasts bed demand.", pronoun: "his" }),
  latest: [
    { supporterName: "Christine Palmer", note: "For the ICU forecasts", noteHidden: false, amountCents: 10_000 },
    { supporterName: "Karl Mordo", note: "Rude note", noteHidden: true, amountCents: 5_000 },
    { supporterName: "  ", note: "", noteHidden: false, amountCents: 500 },
  ],
};

describe("buildProfileView", () => {
  it("builds the person, the goal and the published document", () => {
    const view = buildProfileView(raw);
    expect(view.person).toEqual({ handle: "strange", title: "Dr", firstName: "Stephan", lastName: "Strange" });
    expect(view.goal).toEqual({ gpuName: "GeForce RTX 4090", maker: "nvidia", vramGb: 24, targetCents: 159_900, raisedCents: 101_600, supporters: 37 });
    expect(view.doc?.role).toBe("Data scientist");
  });

  it("never shows a note the owner hid", () => {
    const latest = buildProfileView(raw).latest;
    expect(latest[1]).toEqual({ name: "Karl Mordo", note: null, amountCents: 5_000 });
    expect(JSON.stringify(latest)).not.toContain("Rude note");
  });

  it("turns empty names and notes into none", () => {
    expect(buildProfileView(raw).latest[2]).toEqual({ name: null, note: null, amountCents: 500 });
  });

  it("splits the account name when the owner has not set first and last name yet", () => {
    const view = buildProfileView({ ...raw, title: null, firstName: null, lastName: null, userName: "Tina Tensor Ray" });
    expect(view.person).toEqual({ handle: "strange", title: null, firstName: "Tina", lastName: "Tensor Ray" });
  });

  it("falls back to the handle when there is no name at all", () => {
    expect(buildProfileView({ ...raw, firstName: null, lastName: null, userName: "" }).person.firstName).toBe("strange");
  });

  it("has no document before the first publish, or when the stored one no longer parses", () => {
    expect(buildProfileView({ ...raw, publishedJson: null }).doc).toBeNull();
    expect(buildProfileView({ ...raw, publishedJson: '{"role":"x"}' }).doc).toBeNull();
  });

  it("knows the three makers and nothing else", () => {
    expect(buildProfileView({ ...raw, maker: "AMD" }).goal.maker).toBe("amd");
    expect(buildProfileView({ ...raw, maker: "Intel" }).goal.maker).toBe("intel");
  });
});
